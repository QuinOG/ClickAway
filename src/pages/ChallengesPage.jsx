import { DUEL_MESSAGES } from "../constants/duelMessages.js"
import PageHeader from "../components/PageHeader.jsx"
import { ArrowRight, Check, Play, Plus } from "@phosphor-icons/react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"

import { OverlayDialog } from "../components/ui/overlays/OverlayDialog.jsx"
import { getDefaultPilotPortraitKey, getPilotPortraitSrc } from "../constants/pilotPortraits.js"
import { FEEDBACK_EVENTS } from "../constants/feedbackEvents.js"
import { useActionFeedback } from "../hooks/useActionFeedback.js"
import { getModeLabel } from "../utils/gameModeLabelsAndRankedFilters.js"
import {
  fetchChallenges,
  fetchUserReplays,
  respondToChallenge,
  sendChallenge,
} from "../services/clickAwayHttpApiClient.js"

const FILTERS = [
  { id: "all", label: "All" },
  { id: "incoming", label: "Incoming" },
  { id: "outgoing", label: "Sent" },
]
const DUEL_DRAFT_STORAGE_KEY = "clickaway.duel-composer-draft"

// Challenges only include a username. Keep demo pilots consistent with the
// Ladder and give other rivals stable illustrations across filters and reloads.
const PILOT_ART = { helmet: "earth", goggles: "melon", hood: "neon", headset: "cd", knight: "button" }
const RIVAL_ART = ["disco", "bubble", "melon", "neon", "donut", "cd", "earth", "coin", "poolball"]

function getRivalArt(name) {
  if (/rook|rac+oon/i.test(name)) return { portraitSrc: "/skins/racoon.png", posterSrc: "/art/duels/rook.webp" }
  const key = getDefaultPilotPortraitKey(name)
  const hash = Array.from(name.toLowerCase()).reduce((value, char) => (value * 31 + char.codePointAt(0)) >>> 0, 0)
  const hero = key === "knight" && name.toLowerCase() !== "prism" ? RIVAL_ART[hash % RIVAL_ART.length] : PILOT_ART[key]
  return { hero, portraitSrc: getPilotPortraitSrc(key), posterSrc: `/art/shop/${hero}-poster.webp` }
}

function Rooftop() {
  return (
    <div className="duelSky" aria-hidden="true">
      {[0, 1].map(layer => (
        <div className="duelSkyline" key={layer}>
          {Array.from({ length: 19 }, (_, index) => (
            <i key={index} style={{ height: `${25 + ((index + 3) * (layer ? 83 : 123)) % 27}%` }} />
          ))}
        </div>
      ))}
    </div>
  )
}

function DuelActor({ hero }) {
  return (
    <div className="duelActor" aria-hidden="true">
      <img src={`/art/shop/hero/${hero}.webp`} alt="" draggable="false" />
      <img src={`/skins/${hero === "neon" ? "neoncircle" : hero}.png`} alt="" draggable="false" />
    </div>
  )
}

function isSameUserId(a, b) {
  const first = String(a ?? "").trim()
  const second = String(b ?? "").trim()
  return Boolean(first && second && first === second)
}

function formatTimestamp(value) {
  if (!value) return "Unknown"
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return "Unknown"
  const elapsedMs = Date.now() - parsed.getTime()
  const minutes = Math.round(elapsedMs / 60_000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days < 14) return `${days}d ago`
  return parsed.toLocaleDateString()
}

const formatScore = (value) => Number(value || 0).toLocaleString()

// How one duel reads from the viewer's side: the rival, its state, the score
// line and the sentence under it.
function describeDuel(challenge, currentUserId) {
  const isIncoming = isSameUserId(challenge.opponentUserId, currentUserId)
  const rival = (isIncoming ? challenge.challengerUsername : challenge.opponentUsername) || "Rival"
  const base = {
    isIncoming,
    rival,
    mode: getModeLabel({ modeId: challenge.modeId, fallback: challenge.modeId }),
    score: formatScore(challenge.replayScore),
    scoreLabel: isIncoming ? "Score to beat" : "Your run",
    isLive: false,
  }
  const { status } = challenge

  if (status === "completed") {
    const won = isIncoming ? !challenge.challengerWon : Boolean(challenge.challengerWon)
    const mine = Number((isIncoming ? challenge.opponentReplayScore : challenge.replayScore) || 0)
    const theirs = Number((isIncoming ? challenge.replayScore : challenge.opponentReplayScore) || 0)
    const margin = Math.abs(mine - theirs)
    const abandoned = challenge.opponentReplayScore == null && challenge.challengerWon === true
    return {
      ...base,
      state: won ? "Won" : "Lost",
      score: `${formatScore(mine)} : ${formatScore(theirs)}`,
      scoreLabel: "Final",
      note: abandoned ? "The responding player did not finish." : margin === 0
        ? "Tie. The responding player wins."
        : `You ${won ? "won" : "lost"} by ${margin.toLocaleString()} point${margin === 1 ? "" : "s"}.`,
    }
  }
  if (status === "pending") {
    return isIncoming
      ? { ...base, state: "Incoming", isLive: true, note: [challenge.message ? "" : `${rival} wants you to beat this run.`, challenge.modeId === "hard" ? "Racing affects placements or RR. You win ties." : ""].filter(Boolean).join(" ") }
      : { ...base, state: "Sent", note: `Waiting for ${rival} to race your run.` }
  }
  if (status === "accepted") {
    return isIncoming
      ? { ...base, state: "Ready", isLive: true, note: `${challenge.modeId === "hard" ? "Ranked affects placements or RR. " : ""}You get one race. Leaving counts as a loss. You win ties.` }
      : { ...base, state: "Accepted", note: `${rival} accepted. Waiting for their race.` }
  }
  if (status === "racing") return { ...base, state: "Racing", note: "Race in progress." }
  if (status === "declined") return { ...base, state: "Declined", note: isIncoming ? "You declined this duel." : `${rival} declined.` }
  if (status === "expired") return { ...base, state: "Expired", note: "This duel expired." }
  return { ...base, state: status ? status[0].toUpperCase() + status.slice(1) : "Unknown", note: "" }
}

function DuelHero({ challenge, duel, hasDuplicateRival = false, isResponding, respondError, onRespond, onRaceGhost, onChallengeAgain, heroState }) {
  const art = duel ? getRivalArt(duel.rival) : null
  const canRespond = duel?.isIncoming && challenge.status === "pending"
  const canRace = duel?.isIncoming && challenge.status === "accepted"

  return (
    <section className="duelHero" id="duel-hero" aria-labelledby="duel-hero-title" aria-live="polite">
      <div className="duelPair" key={challenge?.id} data-result={duel?.state}>
        <div className="duelPrint">
          {art ? (
            <div className="duelHeroPaint" style={{ "--art": `url("${art.posterSrc}")` }} aria-hidden="true">
              {art.hero ? <DuelActor hero={art.hero} /> : null}
            </div>
          ) : <DuelActor hero="disco" />}
          <h2 id="duel-hero-title" title={duel?.rival}>{duel?.rival ?? heroState.title}</h2>
        </div>
        <div className="duelPrint duelMine">
          <DuelActor hero="button" />
          <b>You</b>
          {duel && <span className="duelStamp" key={duel.state}>{duel.state === "Ready" ? "Accepted" : duel.state}</span>}
        </div>
        <span className="duelVs" aria-hidden="true">VS</span>
        {challenge?.message && <span className="duelBubble">{challenge.message}</span>}
      </div>
      <div className="duelHeroInfo">
        {duel ? (
          <>
            <div className="duelDetails">
              {duel.rival.length > 11 && <p>{duel.rival}</p>}
              <span className="duelHeroFlag">
                {duel.state} / {duel.mode}{hasDuplicateRival ? ` / #${challenge.id}` : ""}
              </span>
              {hasDuplicateRival ? (
                <p className="duelHeroMeta">
                  {duel.isIncoming ? "Incoming" : "Sent"} duel #{challenge.id} · {formatTimestamp(challenge.createdAt)}
                </p>
              ) : null}
              <p className="duelHeroScore">
                <strong>{duel.score}</strong> {duel.scoreLabel}
              </p>
              {duel.note ? <p className="duelHeroNote">{duel.note}</p> : null}
            </div>
            <div className="duelActions">
              {canRespond ? (
                <>
                  <button
                    type="button"
                    className="duelCta"
                    disabled={isResponding}
                    onClick={(event) => onRespond(challenge.id, "accept", event.currentTarget)}
                  >
                    <Check weight="bold" aria-hidden="true" /> Accept
                  </button>
                  <button
                    type="button"
                    className="duelAlt"
                    disabled={isResponding}
                    onClick={(event) => onRespond(challenge.id, "decline", event.currentTarget)}
                  >
                    Decline
                  </button>
                </>
              ) : canRace ? (
                <button type="button" className="duelCta" onClick={() => onRaceGhost(challenge)}>
                  <Play weight="fill" aria-hidden="true" /> Race Ghost
                </button>
              ) : challenge.status !== "racing" ? (
                <button type="button" className="duelAlt" onClick={() => onChallengeAgain(duel.rival)}>
                  Challenge again
                </button>
              ) : null}
            </div>
            {respondError ? <p className="duelError" role="alert">{respondError}</p> : null}
          </>
        ) : (
          <p className="duelHeroNote">{heroState.note}</p>
        )}
      </div>
    </section>
  )
}

function sanitizeRivalUsername(value, currentUsername) {
  const rival = String(value ?? "").trim()
  if (rival.length < 3 || rival.length > 32) return ""
  if (rival.toLowerCase() === String(currentUsername ?? "").trim().toLowerCase()) return ""
  return rival
}

// A rival handed over from the Ladder (?rival=name). Names outside the server's
// 3-32 character rule, or your own name, are ignored rather than pre-filled.
function getLadderRival(searchParams, currentUsername) {
  return sanitizeRivalUsername(searchParams.get("rival"), currentUsername)
}

function saveDuelDraft({ currentUserId, opponentUsername, message }) {
  try {
    if (typeof sessionStorage === "undefined") return
    sessionStorage.setItem(DUEL_DRAFT_STORAGE_KEY, JSON.stringify({
      opponentUsername: String(opponentUsername ?? "").trim().slice(0, 32),
      message: String(message ?? "").slice(0, 280),
      owner: String(currentUserId),
    }))
  } catch {
    // Ignore storage errors in restricted browsing contexts.
  }
}

function clearDuelDraft() {
  try {
    if (typeof sessionStorage === "undefined") return
    sessionStorage.removeItem(DUEL_DRAFT_STORAGE_KEY)
  } catch {
    // Ignore storage cleanup errors.
  }
}

function consumeDuelDraft(currentUserId, currentUsername) {
  try {
    if (typeof sessionStorage === "undefined") return null
    const raw = sessionStorage.getItem(DUEL_DRAFT_STORAGE_KEY)
    sessionStorage.removeItem(DUEL_DRAFT_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed?.owner !== String(currentUserId)) return null
    const rawRival = String(parsed.opponentUsername ?? "").trim().slice(0, 32)
    const isSelf = rawRival.toLowerCase() === String(currentUsername ?? "").trim().toLowerCase()
    return {
      opponentUsername: isSelf ? "" : rawRival,
      message: DUEL_MESSAGES.includes(parsed.message) ? parsed.message : "",
    }
  } catch {
    clearDuelDraft()
    return null
  }
}

export default function ChallengesPage({ currentUserId = "", currentUsername = "Player" }) {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [ladderRival] = useState(() => getLadderRival(searchParams, currentUsername))
  const ladderRivalNoteRef = useRef(null)
  const rivalInputRef = useRef(null)
  const { signalAction } = useActionFeedback()
  const [challenges, setChallenges] = useState([])
  const [replays, setReplays] = useState([])
  const [filter, setFilter] = useState("all")
  const [selectedId, setSelectedId] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [replayLoadError, setReplayLoadError] = useState("")
  const [respondingChallengeIds, setRespondingChallengeIds] = useState(() => new Set())
  const [respondError, setRespondError] = useState(null)
  // A Ladder handoff opens the composer straight away.
  const [isComposerOpen, setIsComposerOpen] = useState(Boolean(ladderRival))
  const [resumedFromRecord, setResumedFromRecord] = useState(false)
  const resumedDraftRef = useRef(undefined)
  const [sendForm, setSendForm] = useState({ opponentUsername: ladderRival, replayId: "", message: "" })
  const [sendError, setSendError] = useState("")
  const [sendSuccess, setSendSuccess] = useState("")
  const [isSending, setIsSending] = useState(false)

  // Returning from /game?recordDuel=1 via /challenges?resumeDuel=1 restores the
  // saved rival/message draft once and clears both storage and the URL param.
  useEffect(() => {
    if (searchParams.get("resumeDuel") !== "1") return
    if (resumedDraftRef.current === undefined) {
      resumedDraftRef.current = consumeDuelDraft(currentUserId, currentUsername)
    }
    const draft = resumedDraftRef.current
    if (draft) {
      setSendForm((current) => ({
        ...current,
        opponentUsername: draft.opponentUsername || current.opponentUsername,
        message: draft.message || current.message,
      }))
    }
    setResumedFromRecord(Boolean(draft))
    setSendError("")
    setIsComposerOpen(true)
    const nextParams = new URLSearchParams(searchParams)
    nextParams.delete("resumeDuel")
    setSearchParams(nextParams, { replace: true })
  }, [currentUserId, currentUsername, searchParams, setSearchParams])

  // Only the newest request may update the list (switching filters quickly).
  const requestGenerationRef = useRef(0)
  const loadChallenges = useCallback(async () => {
    const generation = requestGenerationRef.current + 1
    requestGenerationRef.current = generation
    const isCurrent = () => requestGenerationRef.current === generation

    setIsLoading(true)
    setLoadError("")
    setRespondError(null)
    setReplayLoadError("")
    try {
      const [challengeResponse, replayResponse] = await Promise.allSettled([
        // Always fetch every role, so the incoming count stays right on any tab.
        fetchChallenges({ role: "all" }),
        fetchUserReplays({ limit: 10 }),
      ])
      if (!isCurrent()) return false
      setChallenges(challengeResponse.status === "fulfilled" && Array.isArray(challengeResponse.value?.challenges)
        ? challengeResponse.value.challenges : [])
      setReplays(replayResponse.status === "fulfilled" && Array.isArray(replayResponse.value?.replays)
        ? replayResponse.value.replays.filter((replay) => replay.visibility !== "private" && ["normal", "hard"].includes(replay.modeId)) : [])
      if (challengeResponse.status === "rejected") {
        setLoadError(challengeResponse.reason?.message || "Unable to load challenges.")
      }
      if (replayResponse.status === "rejected") {
        setReplayLoadError(replayResponse.reason?.message || "Unable to load your runs.")
      }
      return challengeResponse.status === "fulfilled"
    } catch (error) {
      if (!isCurrent()) return false
      setChallenges([])
      setReplays([])
      setLoadError(error?.message || "Unable to load challenges.")
      return false
    } finally {
      if (isCurrent()) setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadChallenges()
  }, [loadChallenges])

  const pendingIncomingCount = useMemo(
    () => challenges.filter(
      (challenge) => isSameUserId(challenge.opponentUserId, currentUserId) && challenge.status === "pending"
    ).length,
    [challenges, currentUserId]
  )
  const visibleChallenges = useMemo(() => {
    if (filter === "incoming") return challenges.filter((challenge) => isSameUserId(challenge.opponentUserId, currentUserId))
    if (filter === "outgoing") return challenges.filter((challenge) => isSameUserId(challenge.challengerUserId, currentUserId))
    return challenges
  }, [challenges, currentUserId, filter])
  const rivalCounts = useMemo(() => {
    const counts = new Map()
    for (const challenge of visibleChallenges) {
      const key = describeDuel(challenge, currentUserId).rival.toLowerCase()
      counts.set(key, (counts.get(key) || 0) + 1)
    }
    return counts
  }, [visibleChallenges, currentUserId])
  // The poster shows the picked duel, or the first one on the current tab.
  const selectedChallenge = visibleChallenges.find((challenge) => challenge.id === selectedId) ?? visibleChallenges[0] ?? null
  const selectedCard = useRef(null)
  const activeId = selectedChallenge?.id
  useEffect(() => {
    const card = selectedCard.current
    const line = card?.closest(".duelRows")
    if (line && line.scrollWidth > line.clientWidth) {
      const { left, width } = card.getBoundingClientRect()
      line.scrollLeft += left + width / 2 - line.getBoundingClientRect().left - line.clientWidth / 2
    }
  }, [activeId, filter])

  const selectedDuel = selectedChallenge ? describeDuel(selectedChallenge, currentUserId) : null
  const selectedHasDuplicateRival = Boolean(
    selectedDuel && (rivalCounts.get(selectedDuel.rival.toLowerCase()) || 0) > 1
  )
  const activeRespondError = respondError && selectedChallenge && respondError.challengeId === selectedChallenge.id
    ? respondError.message
    : ""

  const selectedReplay = useMemo(
    () => replays.find((replay) => String(replay.id) === String(sendForm.replayId)) ?? null,
    [replays, sendForm.replayId]
  )
  const launchReady = Boolean(sendForm.opponentUsername.trim() && selectedReplay)

  async function handleRespond(challengeId, action, source) {
    setRespondingChallengeIds((current) => new Set(current).add(challengeId))
    setRespondError(null)
    signalAction(source, { state: "pending", silent: true })
    try {
      await respondToChallenge(challengeId, action)
      await loadChallenges()
      signalAction(source, {
        eventName: FEEDBACK_EVENTS.ACTION_CONFIRM,
        eventId: `duel-${action}-${challengeId}`,
      })
    } catch (error) {
      setRespondError({
        challengeId,
        message: error?.message || "Unable to update challenge.",
      })
      signalAction(source, { state: "denied", eventName: FEEDBACK_EVENTS.ACTION_DENY })
    } finally {
      setRespondingChallengeIds((current) => {
        const next = new Set(current)
        next.delete(challengeId)
        return next
      })
    }
  }

  function handleRaceGhost(challenge) {
    if (!challenge?.id || !challenge?.replayId) {
      setRespondError({
        challengeId: challenge?.id ?? null,
        message: "This duel is missing its ghost replay and cannot be raced.",
      })
      return
    }
    navigate(`/game?challengeId=${challenge.id}&replayId=${challenge.replayId}`)
  }

  function handleRecordRun() {
    resumedDraftRef.current = undefined
    saveDuelDraft({
      opponentUsername: sendForm.opponentUsername,
      message: sendForm.message,
      currentUserId,
    })
    navigate("/game?recordDuel=1")
  }

  function openComposer(rival = "") {
    setSendError("")
    setSendSuccess("")
    setResumedFromRecord(false)
    setSendForm((current) => ({ ...current, opponentUsername: rival }))
    setIsComposerOpen(true)
  }

  async function handleSendChallenge(event) {
    event.preventDefault()
    const source = event.nativeEvent?.submitter ?? event.currentTarget
    setSendError("")
    setSendSuccess("")
    const opponentUsername = sendForm.opponentUsername.trim()
    if (opponentUsername.length < 3) {
      setSendError("Enter a rival username (at least 3 characters).")
      signalAction(source, { state: "denied", eventName: FEEDBACK_EVENTS.ACTION_DENY })
      return
    }
    if (opponentUsername.toLowerCase() === String(currentUsername ?? "").trim().toLowerCase()) {
      setSendError("You cannot challenge yourself.")
      signalAction(source, { state: "denied", eventName: FEEDBACK_EVENTS.ACTION_DENY })
      return
    }
    setIsSending(true)
    signalAction(source, { state: "pending", silent: true })

    try {
      const sent = await sendChallenge({
        opponentUsername,
        replayId: Number(sendForm.replayId),
        message: sendForm.message.trim(),
      })
      clearDuelDraft()
      setResumedFromRecord(false)
      setSendSuccess(opponentUsername)
      setSendForm({ opponentUsername: "", replayId: "", message: "" })
      if (searchParams.has("rival") || searchParams.has("resumeDuel")) {
        const nextParams = new URLSearchParams(searchParams)
        nextParams.delete("rival")
        nextParams.delete("resumeDuel")
        setSearchParams(nextParams, { replace: true })
      }
      signalAction(source, {
        eventName: FEEDBACK_EVENTS.DUEL_LAUNCH,
        eventId: `duel-launch-${opponentUsername}`,
      })
      setIsComposerOpen(false)
      setFilter("outgoing")
      setSelectedId(sent?.challenge?.id ?? null)
      await loadChallenges()
    } catch (error) {
      setSendError(error?.message || "Unable to send challenge.")
      signalAction(source, { state: "denied", eventName: FEEDBACK_EVENTS.ACTION_DENY })
    } finally {
      setIsSending(false)
    }
  }

  const rivalName = sendForm.opponentUsername.trim()
  const emptyCopy = filter === "incoming"
    ? ["No incoming duels.", "Nobody has challenged you yet."]
    : filter === "outgoing"
      ? ["No sent duels.", "Start one with New duel."]
      : ["No duels yet.", "Start one with New duel."]
  const heroState = isLoading
    ? { title: "Scanning", note: "Looking for rivals on the line." }
    : loadError
      ? { title: "Offline", note: "Duels will show here once the rival network is back." }
      : { title: "Ghost race", note: "Send a replay. Your rival gets one run to beat it." }

  return (
    <div className="duelPoster">
      <PageHeader title="Duels" id="duel-title">
        <button type="button" className="duelCta" onClick={() => openComposer("")}>
          <Plus weight="bold" aria-hidden="true" /> New duel
        </button>
        <div className="duelTabs" role="tablist" aria-label="Challenge filters">
          {FILTERS.map((option) => (
            <button
              key={option.id}
              type="button"
              role="tab"
              id={`duel-filter-${option.id}`}
              aria-controls="duel-inbox-panel"
              aria-selected={filter === option.id}
              tabIndex={filter === option.id ? 0 : -1}
              className={filter === option.id ? "isActive" : ""}
              onKeyDown={(event) => {
                const index = FILTERS.findIndex((item) => item.id === option.id)
                const nextIndex = event.key === "ArrowRight" ? (index + 1) % FILTERS.length
                  : event.key === "ArrowLeft" ? (index - 1 + FILTERS.length) % FILTERS.length
                    : event.key === "Home" ? 0
                      : event.key === "End" ? FILTERS.length - 1 : null
                if (nextIndex === null) return
                event.preventDefault()
                const nextTab = document.getElementById(`duel-filter-${FILTERS[nextIndex].id}`)
                nextTab?.focus()
                nextTab?.click()
              }}
              onClick={(event) => {
                setFilter(option.id)
                signalAction(event.currentTarget, {
                  eventName: FEEDBACK_EVENTS.FILTER,
                  eventId: `duel-filter-${option.id}`,
                })
              }}
            >
              {option.id === "incoming" && pendingIncomingCount > 0 ? `Incoming · ${pendingIncomingCount}` : option.label}
            </button>
          ))}
        </div>
      </PageHeader>
      <div className="duelPosterMain">
        <Rooftop />
        <section className="duelRoster" aria-labelledby="duel-title">
          <div id="duel-inbox-panel" role="tabpanel" aria-labelledby={`duel-filter-${filter}`}>
            {sendSuccess ? (
              <p className="duelSuccess" role="status">
                <Check weight="bold" aria-hidden="true" /> Duel transmitted to {sendSuccess}
              </p>
            ) : null}

            {isLoading ? (
              <p className="duelNotice" role="status" aria-live="polite"><strong>Scanning rival channels</strong></p>
            ) : null}

            {!isLoading && loadError ? (
              <div className="duelNotice" role="alert">
                <strong>Rival network unavailable</strong>
                <p>{loadError}</p>
                <button
                  type="button"
                  className="duelAlt"
                  onClick={async (event) => {
                    const source = event.currentTarget
                    signalAction(source, { state: "pending", eventName: FEEDBACK_EVENTS.RETRY })
                    const succeeded = await loadChallenges()
                    signalAction(source, {
                      state: succeeded ? "confirmed" : "denied",
                      eventName: succeeded ? FEEDBACK_EVENTS.ACTION_CONFIRM : FEEDBACK_EVENTS.ACTION_DENY,
                    })
                  }}
                >Reload duels</button>
              </div>
            ) : null}

            {!isLoading && !loadError && visibleChallenges.length === 0 ? (
              <div className="duelNotice" role="status">
                <strong>{emptyCopy[0]}</strong>
                {filter !== "all" || replayLoadError || isComposerOpen ? <p>{emptyCopy[1]}</p> : replays.length ? (
                  <Link className="duelAlt" to="/leaderboard">Find a rival <ArrowRight aria-hidden="true" /></Link>
                ) : (
                  <button type="button" className="duelAlt" onClick={handleRecordRun}>Record a run <Play weight="fill" aria-hidden="true" /></button>
                )}
              </div>
            ) : null}

            {visibleChallenges.length > 0 ? (
              <ul key={filter} className="duelRows" aria-label="Duels">
                {visibleChallenges.map((challenge) => {
                  const duel = describeDuel(challenge, currentUserId)
                  const art = getRivalArt(duel.rival)
                  const isSelected = challenge.id === selectedChallenge?.id
                  const hasDuplicateRival = (rivalCounts.get(duel.rival.toLowerCase()) || 0) > 1
                  const rowMetaParts = [duel.mode]
                  if (hasDuplicateRival) {
                    const direction = duel.isIncoming ? "Incoming" : "Sent"
                    if (duel.state !== direction) rowMetaParts.push(direction)
                    rowMetaParts.push(`#${challenge.id}`)
                  }
                  rowMetaParts.push(formatTimestamp(challenge.createdAt))
                  return (
                    <li key={challenge.id}>
                      <button
                        type="button"
                        className={`duelRow${isSelected ? " isSelected" : ""}`}
                        data-status={challenge.status}
                        ref={isSelected ? selectedCard : null}
                        aria-pressed={isSelected}
                        aria-controls="duel-hero"
                        title={`${duel.rival} · ${rowMetaParts.join(" · ")} · ${duel.score}`}
                        onClick={() => setSelectedId(challenge.id)}
                      >
                        <span className="duelThumbnail">
                          <img src={art.portraitSrc} alt="" width="96" height="96" decoding="async" draggable="false" />
                          <img src={art.posterSrc} alt="" draggable="false" />
                          {hasDuplicateRival && <span aria-hidden="true" className="duelNumber">{challenge.id}</span>}
                        </span>
                        <span className="duelRowName">
                          <b>{duel.rival}</b>
                          <small>{rowMetaParts.join(" · ")}</small>
                        </span>
                        <span className="duelRowScore">
                          <b>{duel.score}</b>
                          <small className={duel.isLive ? "isLive" : ""}>{duel.state}</small>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            ) : null}
          </div>
        </section>
        <DuelHero
          challenge={selectedChallenge}
          duel={selectedDuel}
          hasDuplicateRival={selectedHasDuplicateRival}
          heroState={heroState}
          isResponding={selectedChallenge ? respondingChallengeIds.has(selectedChallenge.id) : false}
          respondError={activeRespondError}
          onRespond={handleRespond}
          onRaceGhost={handleRaceGhost}
          onChallengeAgain={openComposer}
        />
      </div>

      <Link className="duelAlt" to="/support">Report or mute duels</Link>
      <OverlayDialog
        open={isComposerOpen}
        onOpenChange={(open) => {
          if (!open) {
            setIsComposerOpen(false)
            setResumedFromRecord(false)
          }
        }}
        title="New duel"
        closeLabel="Close new duel"
        initialFocusRef={ladderRival && rivalName === ladderRival ? ladderRivalNoteRef : rivalInputRef}
        className="duelModalLayer"
        surfaceClassName="duelModal"
        size="sm"
      >
        <form className="duelForm" onSubmit={handleSendChallenge}>
          {ladderRival && rivalName === ladderRival ? (
            <p className="duelLadderRivalNote" ref={ladderRivalNoteRef} tabIndex={-1}>
              Rival set to {ladderRival}. Choose a replay or change the rival.
            </p>
          ) : resumedFromRecord ? (
            <p className="duelLadderRivalNote" ref={ladderRivalNoteRef} tabIndex={-1}>
              {rivalName
                ? `Draft restored for ${rivalName}. Choose a public replay to send.`
                : "Choose a rival and a public replay."}
            </p>
          ) : null}

          <label className="duelField">
            Rival
            <input
              ref={rivalInputRef}
              type="text"
              value={sendForm.opponentUsername}
              onChange={(event) => {
                setSendError("")
                setSendSuccess("")
                setSendForm((current) => ({ ...current, opponentUsername: event.target.value }))
              }}
              placeholder="Username"
              maxLength={32}
              autoComplete="off"
              required
            />
          </label>

          <fieldset className="duelRuns">
            <legend>Choose a public replay</legend>
            {replayLoadError ? (
              <div role="alert" className="duelRunsNote">
                <p>{replayLoadError}</p>
                <button type="button" className="duelAlt" onClick={loadChallenges}>Retry runs</button>
              </div>
            ) : isLoading ? (
              <p role="status" className="duelRunsNote">Loading your runs…</p>
            ) : replays.length > 0 ? (
              <div className="duelRunList" role="radiogroup" aria-label="Choose a replay">
                {replays.map((replay) => {
                  const isSelected = String(replay.id) === String(sendForm.replayId)
                  return (
                    <button
                      key={replay.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      className={isSelected ? "isSelected" : ""}
                      data-mode={String(replay.modeId || "").toLowerCase()}
                      onClick={(event) => {
                        setSendError("")
                        setSendSuccess("")
                        setSendForm((current) => ({ ...current, replayId: String(replay.id) }))
                        signalAction(event.currentTarget, {
                          eventName: FEEDBACK_EVENTS.SELECTION,
                          eventId: `duel-replay-${replay.id}`,
                        })
                      }}
                    >
                      <span>{getModeLabel({ modeId: replay.modeId, fallback: replay.modeId })}</span>
                      <strong>{formatScore(replay.score)}</strong>
                      <span className="uiVisuallyHidden"> Score</span>
                    </button>
                  )
                })}
              </div>
            ) : (
              <button type="button" className="duelNoReplay" onClick={handleRecordRun}>
                <Play weight="fill" aria-hidden="true" />
                <span><strong>Record a run</strong><small>Finish Casual or Ranked to create a challenge replay.</small></span>
                <ArrowRight weight="bold" aria-hidden="true" />
              </button>
            )}
          </fieldset>

          <label className="duelField">
            Message
            <select
              value={sendForm.message}
              onChange={(event) => {
                setSendError("")
                setSendForm((current) => ({ ...current, message: event.target.value }))
              }}
            >
              <option value="">No message</option>
              {DUEL_MESSAGES.map((text) => <option key={text}>{text}</option>)}
            </select>
          </label>

          {!launchReady ? (
            <p className="duelHint">
              {rivalName ? "Choose a run to send the duel." : selectedReplay ? "Enter your rival’s username." : "Pick a rival and a run to send the duel."}
            </p>
          ) : null}
          {sendError ? <p className="duelError" role="alert">{sendError}</p> : null}

          <div className="duelActions">
            <button type="submit" className="duelCta" disabled={isSending || !launchReady}>
              {isSending ? "Transmitting" : "Send duel"}
            </button>
            <button type="button" className="duelAlt" onClick={() => setIsComposerOpen(false)}>Cancel</button>
          </div>
        </form>
      </OverlayDialog>
    </div>
  )
}
