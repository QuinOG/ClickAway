import PageHeader from "../components/PageHeader.jsx"
import { formatRoundTime } from "../utils/roundTime.js"
import { RECENT_HISTORY_LIMIT } from "../utils/lifetimeStatsUtils.js"
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import {
  ArrowRight,
  CaretLeft,
  CaretRight,
  ClockCounterClockwise,
} from "@phosphor-icons/react"

import { CoinIcon, CrestIcon, ModeEmblem, PartEmblem } from "../components/art/GameIcons.jsx"
import PlayerPortrait from "../components/art/PlayerPortrait.jsx"
import { getPassiveModuleById } from "../constants/buildcraft.js"
import { HISTORY_PREVIEW_FIELDS } from "../features/history/historyPageTableFieldsAndInsights.js"
import { buildHistorySnapshot } from "../features/history/historyRoundsSnapshotBuilder.js"
import { fetchHistoryPage } from "../services/clickAwayHttpApiClient.js"
import { formatPercent } from "../utils/gameMath.js"
import { normalizeHistoryEntry, formatPlayedAtLabel } from "../utils/historyUtils.js"
import { getModeLabelFromHistoryEntry, isRankedModeEntry } from "../utils/gameModeLabelsAndRankedFilters.js"
import "../styles/supporting/supporting-pages.css"

function formatRankDelta(rankDelta = 0) {
  const normalizedDelta = Number.isFinite(Number(rankDelta)) ? Number(rankDelta) : 0
  return `${normalizedDelta > 0 ? "+" : ""}${normalizedDelta}`
}

function formatNumber(value = 0) {
  return Number(value || 0).toLocaleString()
}

function getPlayedAtLabel(round = {}) {
  if (!round?.playedAtIso) return "\u2014"
  const playedAtDate = new Date(round.playedAtIso)
  return Number.isNaN(playedAtDate.getTime())
    ? "\u2014"
    : formatPlayedAtLabel(playedAtDate)
}

function formatReactionTime(value) {
  const normalizedValue = Number(value)
  if (value === null || value === undefined || value === "" || !Number.isFinite(normalizedValue) || normalizedValue < 0) return "\u2014"
  return `${Math.round(normalizedValue)} ms`
}

function getRankResultText(round = {}) {
  if (!isRankedModeEntry(round)) return "No change"

  const normalizedDelta = Number(round.rankDelta) || 0
  if (round.rankResultKind === "placement") return `${formatRankDelta(normalizedDelta)} placement points`
  if (normalizedDelta === 0) return "Even"

  return `${formatRankDelta(normalizedDelta)} RR`
}

function getRankResultToneClassName(round = {}) {
  if (!isRankedModeEntry(round)) return "isNeutral"

  const normalizedDelta = Number(round.rankDelta) || 0
  if (normalizedDelta > 0) return "isPositive"
  if (normalizedDelta < 0) return "isNegative"
  return "isNeutral"
}

function getRoundMarkers(round = {}, historySnapshot = {}) {
  const markers = []

  if (historySnapshot.bestScoreRound?.id === round.id && Number(round.score) > 0) {
    markers.push("Peak score")
  }

  if (
    historySnapshot.cleanestRound?.id === round.id
    && Number(round.hits) + Number(round.misses) > 0
  ) {
    markers.push("Sharpest")
  }

  if (
    historySnapshot.bestRankGainRound?.id === round.id
    && Number(historySnapshot.bestRankGain) > 0
  ) {
    markers.push("Best climb")
  }

  // One stamp per ticket: the strongest achievement. The newest ticket is already first in the log.
  return markers.slice(0, 1)
}

function HistoryTrajectory({ rounds, selectedRound, onSelect }) {
  // Keep the selected run in the eight-round window, even deep in the archive.
  const index = rounds.indexOf(selectedRound)
  const start = Math.floor(Math.max(0, index) / 8) * 8
  const plottedRounds = rounds.slice(start, start + 8).reverse()
  if (!plottedRounds.length) return null
  const scores = plottedRounds.map(round => Number(round.score) || 0)
  const min = Math.min(...scores)
  const max = Math.max(...scores)
  const change = scores.at(-1) - scores[0]
  const points = scores.map((score, i) => ({
    x: (i + 0.5) * 100 / scores.length,
    y: max === min ? 50 : 83 - (score - min) * 60 / (max - min),
  }))
  const line = points.map(({ x, y }) => [x, y].join(",")).join(" ")
  return (
    <section className="historyHub-chart" aria-label="Score trend">
      <header>
        <h2>Score trend</h2>
        <span className={change < 0 ? "isNegative" : "isPositive"}>
          {scores.length > 1 ? (change > 0 ? "+" : "") + formatNumber(change) + " pts in " + scores.length + " rounds" : "1 round"}
        </span>
      </header>
      <div className="historyHub-plot">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="historyArea" x2="0" y2="1">
              <stop stopColor="#00dcff" stopOpacity=".38" />
              <stop offset="1" stopColor="#00dcff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon points={[points[0].x + ",100", line, points.at(-1).x + ",100"].join(" ")} fill="url(#historyArea)" />
          <polyline points={line} stroke="#00dcff" strokeWidth="3" fill="none" vectorEffect="non-scaling-stroke" />
        </svg>
        {plottedRounds.map((round, i) => (
          <button key={round.id} type="button" className="historyHub-point"
            aria-label={[getModeLabelFromHistoryEntry(round), getPlayedAtLabel(round), formatNumber(round.score) + " points"].join(", ")}
            aria-pressed={round.id === selectedRound?.id}
            style={{ "--level": points[i].y + "%" }}
            onClick={() => onSelect(round.id)}
          >
            <span>{formatNumber(round.score)}</span>
            <i />
            <small>{start === 0 && i === plottedRounds.length - 1 ? "Latest" : "#" + (rounds.length - start - plottedRounds.length + i + 1)}</small>
          </button>
        ))}
      </div>
    </section>
  )
}

function getModeTone(round) {
  const label = getModeLabelFromHistoryEntry(round).toLowerCase()
  return label === "ranked" ? "ranked" : label === "practice" ? "practice" : "casual"
}

// Practice never pays coins or XP, so its record says so instead of showing
// reward numbers that contradict the rules.
function isPracticeRound(round) {
  return round.progressionMode === "practice" || (!round.progressionMode && round.modeId === "easy")
}

const ROUNDS_PAGE_SIZE = 6
const TRENDS_PAGE_SIZE = 3
const HISTORY_VIEWS = [
  { id: "rounds", label: "Rounds" },
  { id: "trends", label: "Trends" },
]
const MODE_FILTERS = [
  { id: "all", label: "All modes" },
  { id: "ranked", label: "Ranked" },
  { id: "casual", label: "Casual" },
  { id: "practice", label: "Practice" },
]
const REPLAY_MODE_IDS = { practice: "easy", casual: "normal", ranked: "hard" }

function getReplayModeId(round = {}) {
  if (["easy", "normal", "hard"].includes(round.modeId)) return round.modeId
  return REPLAY_MODE_IDS[getModeTone(round)] ?? null
}

export default function HistoryPage({
  roundHistory = [],
  totalRoundCount = 0,
  careerBestScore = null,
  onModeChange,
  pilotPortrait,
  currentRank,
  playerName = "Player",
}) {
  const navigate = useNavigate()
  const { state } = useLocation()
  const historyGeneration = useRef(0)
  const pendingPage = useRef(null)
  const selectedCardRef = useRef(null)
  const [extraHistoryRows, setExtraHistoryRows] = useState([])
  const [historyPage, setHistoryPage] = useState(1)
  const [hasMoreHistory, setHasMoreHistory] = useState(false)
  const [isLoadingMoreHistory, setIsLoadingMoreHistory] = useState(false)
  const [historyLoadError, setHistoryLoadError] = useState("")

  // Older pages were fetched relative to the first 50 rounds. When those change
  // (a new round, or fresh progress from another tab), start paging again;
  // otherwise a round that slid off the first page could vanish from the log.
  const baseHistoryKey = (Array.isArray(roundHistory) ? roundHistory : []).map((round) => round.id).join(",")
  const [view, setView] = useState("rounds")
  const [modeFilter, setModeFilter] = useState(() => MODE_FILTERS.find(({ id }) => REPLAY_MODE_IDS[id] === state?.modeId)?.id ?? "all")
  const [selectedRoundId, setSelectedRoundId] = useState(null)
  const [pagedForBaseKey, setPagedForBaseKey] = useState(baseHistoryKey)
  if (pagedForBaseKey !== baseHistoryKey) {
    setPagedForBaseKey(baseHistoryKey)
    setExtraHistoryRows([])
    setHistoryPage(1)
    setHasMoreHistory(false)
    setHistoryLoadError("")
    setIsLoadingMoreHistory(false)
    setSelectedRoundId(null)
  }

  useLayoutEffect(() => {
    historyGeneration.current += 1
    pendingPage.current = null
    return () => {
      historyGeneration.current += 1
      pendingPage.current = null
    }
  }, [baseHistoryKey])

  const historyRows = useMemo(() => {
    const baseRows = Array.isArray(roundHistory) ? roundHistory : []
    const mergedRows = [...baseRows]

    extraHistoryRows.forEach((entry) => {
      if (!mergedRows.some((row) => row.id === entry.id)) {
        mergedRows.push(entry)
      }
    })

    return mergedRows
  }, [extraHistoryRows, roundHistory])

  const resolvedTotalRoundCount = Math.max(
    totalRoundCount,
    historyRows.length
  )
  const canLoadMoreHistory = hasMoreHistory
    || (resolvedTotalRoundCount > historyRows.length && historyPage === 1)

  const handleLoadMoreHistory = useCallback(async () => {
    if (pendingPage.current !== null) return false
    const generation = historyGeneration.current
    pendingPage.current = generation
    const nextPage = historyPage + 1
    setIsLoadingMoreHistory(true)
    setHistoryLoadError("")

    try {
      // Same page size as the 50 rounds that arrive with your progress, so page 2
      // starts at round 51 instead of re-fetching rounds already shown.
      const historyResponse = await fetchHistoryPage({ page: nextPage, limit: RECENT_HISTORY_LIMIT })
      if (generation !== historyGeneration.current) return false
      const nextEntries = (Array.isArray(historyResponse?.entries) ? historyResponse.entries : [])
        .map(normalizeHistoryEntry)

      setExtraHistoryRows((currentRows) => {
        const mergedRows = [...currentRows]
        nextEntries.forEach((entry) => {
          if (!mergedRows.some((row) => row.id === entry.id)) {
            mergedRows.push(entry)
          }
        })
        return mergedRows
      })
      setHistoryPage(nextPage)
      setHasMoreHistory(Boolean(historyResponse?.hasMore))
      return nextEntries
    } catch (error) {
      if (generation !== historyGeneration.current) return false
      setHistoryLoadError(error?.message || "Unable to load older rounds.")
      return false
    } finally {
      if (generation === historyGeneration.current) {
        pendingPage.current = null
        setIsLoadingMoreHistory(false)
      }
    }
  }, [historyPage])
  const hasHistory = historyRows.length > 0
  const historySnapshot = useMemo(
    () => buildHistorySnapshot(historyRows),
    [historyRows]
  )

  const filteredRows = useMemo(
    () => (modeFilter === "all" ? historyRows : historyRows.filter((round) => getModeTone(round) === modeFilter)),
    [historyRows, modeFilter]
  )
  const trend = useMemo(
    () => filteredRows === historyRows ? historySnapshot : buildHistorySnapshot(filteredRows),
    [filteredRows, historyRows, historySnapshot]
  )
  const pageSize = view === "trends" ? TRENDS_PAGE_SIZE : ROUNDS_PAGE_SIZE
  const selectedRound = filteredRows.find((round) => round.id === selectedRoundId) ?? filteredRows[0] ?? null
  const selectedIndex = selectedRound ? filteredRows.indexOf(selectedRound) : 0
  const visibleStart = Math.floor(selectedIndex / pageSize) * pageSize
  const visibleRows = filteredRows.slice(visibleStart, visibleStart + pageSize)
  const visibleEnd = visibleStart + visibleRows.length
  const hasOlderLoaded = visibleEnd < filteredRows.length
  const canFetchOlder = !hasOlderLoaded && canLoadMoreHistory
  const topScore = Math.max(1, ...filteredRows.map((round) => Number(round.score) || 0))

  function goToPage(start) {
    if (filteredRows[start]) setSelectedRoundId(filteredRows[start].id)
  }

  function handleModeFilter(nextFilter) {
    setModeFilter(nextFilter)
    const keepSelection = nextFilter === "all" || getModeTone(selectedRound ?? {}) === nextFilter
    setSelectedRoundId(keepSelection ? selectedRound?.id ?? null : null)
  }

  async function handleOlder() {
    if (hasOlderLoaded) {
      goToPage(visibleStart + pageSize)
      return
    }
    if (!canFetchOlder) return
    const loaded = await handleLoadMoreHistory()
    if (!loaded) return
    const next = loaded.find(row => !historyRows.some(item => item.id === row.id) && (modeFilter === "all" || getModeTone(row) === modeFilter))
    if (next) setSelectedRoundId(next.id)
  }

  function handleSelectRound(roundId, { revealCard = false } = {}) {
    setSelectedRoundId(roundId)
    if (!revealCard) return
    const cardElement = selectedCardRef.current
    if (!cardElement || typeof cardElement.scrollIntoView !== "function") return
    const rect = cardElement.getBoundingClientRect?.()
    if (rect && rect.top >= 0 && rect.bottom <= window.innerHeight) return
    const prefersReducedMotion = typeof window !== "undefined"
      && typeof window.matchMedia === "function"
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches
    cardElement.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "nearest",
    })
  }

  function handleReplay(round) {
    const modeId = getReplayModeId(round)
    if (modeId) onModeChange?.(modeId)
    navigate("/game")
  }

  function getBestStamp(round) {
    if (!round) return null
    const isPersonalBest = historySnapshot.bestScoreRound?.id === round.id
      && Number(round.score) > 0
      // Only a real career best is a personal best: the loaded rounds may not
      // include the player's best, and an unverified higher score never counts.
      && (careerBestScore === null || Number(round.score) === Number(careerBestScore))
    if (isPersonalBest) return "Personal best"
    return getRoundMarkers(round, historySnapshot)[0] ?? null
  }

  const selectedTone = selectedRound ? getModeTone(selectedRound) : "casual"
  const selectedModeLabel = selectedRound ? getModeLabelFromHistoryEntry(selectedRound) : ""
  const selectedStamp = getBestStamp(selectedRound)
  const selectedLoadout = selectedRound?.loadoutSnapshot ?? null
  const selectedLoadoutModules = Object.values(selectedLoadout?.moduleIds ?? {})
    .map((moduleId) => getPassiveModuleById(moduleId))
    .filter(Boolean)

  const selectedCard = selectedRound ? (
    <div className="historyHub-selectedWrap" ref={selectedCardRef}>
      <section
        className={`historyHub-card ${view === "trends" ? "isReceipt" : ""}`.trim()}
        data-mode={selectedTone}
        aria-label="Selected round"
        aria-live="polite"
      >
        <div className="historyHub-poster" aria-hidden="true" />
        <PlayerPortrait className="historyHub-pilot" name={playerName} portrait={pilotPortrait} size={320} />
        <p className="historyHub-mode">
          <ModeEmblem tone={selectedTone} size={40} />
          <span className="historyHub-modeName">{selectedModeLabel}</span>
          <small className="historyHub-time">{getPlayedAtLabel(selectedRound)}</small>
        </p>
        {selectedStamp ? <span className="historyHub-best">{selectedStamp}</span> : null}
        <p className="historyHub-scoreLine">
          <strong className="historyHub-score">{formatNumber(selectedRound.score)}</strong>
          <span className="historyHub-srOnly"> score</span>
        </p>
        <dl className="historyHub-stats">
          <div><dt>Accuracy</dt><dd>{formatPercent(selectedRound.accuracyPercent)}</dd></div>
          <div><dt>Hits</dt><dd>{formatNumber(selectedRound.hits)}/{formatNumber(Number(selectedRound.hits || 0) + Number(selectedRound.misses || 0))}</dd></div>
          <div><dt>Best streak</dt><dd>{formatNumber(selectedRound.bestStreak)}×</dd></div>
          <div><dt>Best reaction</dt><dd>{formatReactionTime(selectedRound.bestReactionMs)}</dd></div>
        </dl>
        <div className="historyHub-rewards">
          {selectedTone === "ranked" && currentRank ? (
            <CrestIcon tone={currentRank} size={72} className="historyHub-rewardEmblem" />
          ) : (
            <ModeEmblem tone={selectedTone} size={72} className="historyHub-rewardEmblem" />
          )}
          <strong className={`historyHub-result ${getRankResultToneClassName(selectedRound)}`}>
            {isRankedModeEntry(selectedRound) ? getRankResultText(selectedRound) : selectedModeLabel}
          </strong>
          {isPracticeRound(selectedRound) ? (
            <span className="historyHub-noRewards">No rewards</span>
          ) : (
            <span className="historyHub-loot">
              <span className="historyHub-coins"><CoinIcon size={18} /> +{formatNumber(selectedRound.coinsEarned)}<span className="historyHub-srOnly"> coins</span></span>
              <span className="historyHub-xp">+{formatNumber(selectedRound.xpEarned ?? 0)} XP</span>
            </span>
          )}
          {view === "trends" ? (
            <button type="button" className="historyHub-cta" onClick={() => setView("rounds")}>
              View round <ArrowRight weight="bold" aria-hidden="true" />
            </button>
          ) : (
            <button type="button" className="historyHub-cta" onClick={() => handleReplay(selectedRound)}>
              Play {selectedModeLabel} <ArrowRight weight="bold" aria-hidden="true" />
            </button>
          )}
        </div>
      </section>
      {view !== "trends" ? (
        <div className="historyHub-details" aria-label="Round details">
          <div className="historyHub-detailItem">
            <span className="historyHub-detailLabel">Avg reaction</span>
            <strong className="historyHub-detailValue">{formatReactionTime(selectedRound.avgReactionMs)}</strong>
            {selectedRound.durationMs != null && <small>Time played {formatRoundTime(selectedRound)}</small>}
          </div>
          <div className="historyHub-detailItem historyHub-detailLoadout">
            <span className="historyHub-detailLabel">Loadout</span>
            <strong className="historyHub-detailValue">{selectedLoadout?.loadoutName || "Standard"}</strong>
            {selectedLoadoutModules.length > 0 ? (
              <ul className="historyHub-detailModules" aria-label="Round loadout parts">
                {selectedLoadoutModules.map((module) => (
                  <li key={module.id} title={module.label}>
                    <Link to={`/armory?part=${encodeURIComponent(module.id)}`} aria-label={`Inspect ${module.label} in Armory`}>
                      <PartEmblem partId={module.id} slotId={module.slotId} size={32} />
                      <span className="historyHub-srOnly">{module.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <div className="historyHub-detailLinks">
            <Link className="historyHub-detailLink" to="/armory">
              Armory <span aria-hidden="true">{"›"}</span>
            </Link>
            <Link className="historyHub-detailLink" to="/profile">
              Profile <span aria-hidden="true">{"›"}</span>
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  ) : null

  const roundLog = (
    <section className="historyHub-log" aria-label="Round log">
      <div className="historyHub-loghead">
        <h2>Round log</h2>
        <span className="historyHub-range">
          {filteredRows.length > 0 ? `${visibleStart + 1} – ${visibleEnd} of ${formatNumber(modeFilter === "all" ? resolvedTotalRoundCount : filteredRows.length)}` : "0 rounds"}
        </span>
        <button
          type="button"
          className="historyHub-prev"
          aria-label="Newer page"
          disabled={visibleStart === 0}
          onClick={() => goToPage(visibleStart - pageSize)}
        >
          <CaretLeft weight="bold" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="historyHub-next"
          aria-label={canFetchOlder ? (isLoadingMoreHistory ? "Loading older rounds..." : "Load older rounds") : "Older page"}
          disabled={(!hasOlderLoaded && !canFetchOlder) || isLoadingMoreHistory}
          onClick={handleOlder}
        >
          <CaretRight weight="bold" aria-hidden="true" />
        </button>
      </div>
      {historyLoadError ? (
        <p className="historyPaginationError" role="alert">{historyLoadError}</p>
      ) : null}
      <div className="historyHub-columns" aria-hidden="true">
        <span>Mode</span><span>Played</span><span>Score</span><span>Rank</span>
      </div>
      {filteredRows.length === 0 ? (
        <p className="historyHub-filterEmpty" role="status">
          No {modeFilter} rounds loaded yet.
        </p>
      ) : (
        <ol className="historyHub-rows">
          {visibleRows.map((round) => {
            const tone = getModeTone(round)
            const modeLabel = getModeLabelFromHistoryEntry(round)
            const playedAt = getPlayedAtLabel(round)
            const rankText = isRankedModeEntry(round) ? getRankResultText(round) : "—"
            const isSelected = selectedRound?.id === round.id
            return (
              <li key={round.id}>
                <button
                  type="button"
                  className={`historyHub-row ${isSelected ? "isSelected" : ""}`.trim()}
                  data-mode={tone}
                  aria-pressed={isSelected}
                  aria-describedby={`historyHub-row-mode-${round.id}`}
                  aria-label={`${playedAt}, ${formatNumber(round.score)} score, ${formatPercent(round.accuracyPercent)} accuracy, ${formatNumber(round.hits)} hits, ${formatNumber(round.misses)} misses, ${isRankedModeEntry(round) ? getRankResultText(round) : "no rank change"}`}
                  onClick={() => handleSelectRound(round.id, { revealCard: true })}
                >
                  <span className="historyHub-rowMode" id={`historyHub-row-mode-${round.id}`}>
                    <ModeEmblem tone={tone} size={32} />
                    <span>{modeLabel}</span>
                    {isSelected ? <em className="historyHub-selectedTag">Viewing</em> : null}
                  </span>
                  <time className="historyHub-rowTime" dateTime={round.playedAtIso || undefined}>{playedAt}</time>
                  <span className="historyHub-rowScoreCell">
                    <strong className="historyHub-rowScore">{formatNumber(round.score)}</strong>
                    <span className="historyHub-bar" aria-hidden="true">
                      <i style={{ width: `${Math.max(0, Math.min(100, ((Number(round.score) || 0) / topScore) * 100))}%` }} />
                    </span>
                  </span>
                  <b className={`historyHub-rowRank ${getRankResultToneClassName(round)}`}>{rankText}</b>
                </button>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )

  return (
    <div className="pageCenter historyPageScene">
      <div className="historyHub" data-view={view}>
        <PageHeader title="History" className="historyHub-head">
          {hasHistory ? (
            <>
              <div className="historyHub-tabs" role="group" aria-label="History view">
                {HISTORY_VIEWS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={view === option.id}
                    onClick={() => setView(option.id)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <div className="historyHub-modes" role="group" aria-label="Filter by mode">
                {MODE_FILTERS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    data-mode={option.id}
                    aria-pressed={modeFilter === option.id}
                    onClick={() => handleModeFilter(option.id)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </>
          ) : null}
          <span className="historyHub-count">
            <ClockCounterClockwise weight="bold" aria-hidden="true" />
            <strong>{formatNumber(resolvedTotalRoundCount)}</strong>
            <small>saved rounds</small>
          </span>
        </PageHeader>

        {!hasHistory ? (
          <section className="historyEmptyState" role="status" aria-live="polite">
            <h2 className="historyEmptyTitle">No rounds yet</h2>
            <div className="historyEmptyActions">
              <Link className="primaryButton" to="/game">
                Play a Round
              </Link>
            </div>
            <div className="historyPreviewWrap" aria-label="History fields preview">
              <p className="historyPreviewTitle">What gets tracked</p>
              <div className="historyPreviewGrid">
                {HISTORY_PREVIEW_FIELDS.map((field) => (
                  <span key={field} className="historyPreviewChip">
                    {field}
                  </span>
                ))}
              </div>
            </div>
          </section>
        ) : (
          <div className="historyHub-body">
            {view === "trends" ? (
              <section className="historyHub-trend" aria-label="Trends">
                <HistoryTrajectory rounds={filteredRows} selectedRound={selectedRound} onSelect={setSelectedRoundId} />
                {trend.recentSampleSize >= 3 ? (
                  <div className="historyHub-trendStrip" aria-label="Recent performance trend">
                    <p className="historyHub-trendLabel">
                      Last {trend.recentSampleSize} rounds
                    </p>
                    <div className="historyHub-trendStats">
                      <span className="historyHub-trendStat">
                        <span className="historyHub-trendStatLabel">Avg score</span>
                        <strong className="historyHub-trendStatValue">
                          {formatNumber(trend.recentAverageScore)}
                        </strong>
                      </span>
                      <span className="historyHub-trendStat">
                        <span className="historyHub-trendStatLabel">Avg accuracy</span>
                        <strong className="historyHub-trendStatValue">
                          {formatPercent(trend.recentAccuracyPercent)}
                        </strong>
                      </span>
                      {trend.recentRankedSampleSize > 0 ? (
                        <span className="historyHub-trendStat">
                          <span className="historyHub-trendStatLabel">Net RR</span>
                          <strong className={`historyHub-trendStatValue ${trend.recentRankDelta > 0 ? "isTrendPositive" : trend.recentRankDelta < 0 ? "isTrendNegative" : ""}`}>
                            {trend.recentRankDelta > 0 ? "+" : ""}{trend.recentRankDelta} RR
                          </strong>
                        </span>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </section>
            ) : null}
            {selectedCard}
            {roundLog}
          </div>
        )}
      </div>
    </div>
  )
}
