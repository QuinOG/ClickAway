import RankCrest, { RankEndpoints } from "../../../../components/art/RankCrest.jsx"
import { motion } from "motion/react"
import { useEffect, useMemo, useRef, useState } from "react"
import { Link } from "react-router-dom"

import { CoinIcon, GemIcon } from "../../../../components/art/GameIcons.jsx"
import { SHOP_ITEMS } from "../../../../constants/shopCatalog.js"
import { formatDrillBestMetric } from "../../../../utils/drillStatsUtils.js"
import { getRankImageSrc, getRankToneClassName } from "../../../../utils/rankUtils.js"
import { usePrefersReducedMotion } from "./gameRoundOverlayMotionHooks.js"
import "./playLobbyA2.css"

const MotionSection = motion.section
const MotionDiv = motion.div
const OVERLAY_EASE = [0.22, 1, 0.36, 1]

const lobbyVariants = {
  hidden: { opacity: 0, y: 12, scale: 0.994 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.24, ease: OVERLAY_EASE },
  },
  exit: { opacity: 0, y: -8, transition: { duration: 0.16 } },
}

// A2 showcase order (docs/mockups/play-A2-showcase.html): Casual, Ranked, Practice.
const MODE_DISPLAY_ORDER = ["normal", "hard", "easy"]

const MODE_ART = {
  normal: {
    poster: "/art/shop/fireball-poster.webp",
    symbol: "/art/icons/casual.png",
    info: "Earn coins and XP. Rank stays put.",
  },
  hard: {
    poster: "/art/shop/button-poster.webp",
    symbol: "/art/icons/ranked.png",
    info: "Play for rank, coins and XP.",
  },
  easy: {
    poster: "/art/shop/tennis-poster.webp",
    symbol: "/art/icons/practice.png",
    info: "Free Practice or a focused drill.",
  },
}

// Illustrated power pictures (generated art in public/art/powers).
const POWERUP_ART = {
  time_boost: "time",
  size_boost: "grow",
  freeze_movement: "freeze",
  magnet_center: "magnet",
  combo_surge: "combo",
  guard_charge: "guard",
  guard: "guard",
  second_wind: "second-wind",
  size_lock: "steady",
  overclock: "overclock",
}

const BUTTON_SKINS = SHOP_ITEMS.filter((item) => String(item.id).startsWith("skin_"))

function getEquippedSkinName(targetPreview) {
  if (!targetPreview) return ""
  const skin = (targetPreview.imageSrc && BUTTON_SKINS.find((item) => item.imageSrc === targetPreview.imageSrc))
    || (targetPreview.skinClass && BUTTON_SKINS.find((item) => item.effectClass === targetPreview.skinClass))
  return skin?.name ?? ""
}

function getShrinkPaceLabel(shrinkFactor) {
  if (shrinkFactor >= 0.98) return "Relaxed"
  if (shrinkFactor >= 0.96) return "Balanced"
  return "Aggressive"
}

function getModeTone(mode = {}) {
  return String(mode.label || mode.id || "mode").toLowerCase()
}

function getRewardLabel(mode = {}) {
  if (mode.readyRewardLabel) return mode.readyRewardLabel
  if (mode.allowsRankProgression) return "XP + coins + rank"
  if (mode.allowsCoinRewards || mode.allowsLevelProgression) return "XP + coins"
  return "Training only"
}

function getGoalLabel(mode = {}) {
  if (mode.readyGoalLabel) return mode.readyGoalLabel
  if (mode.allowsRankProgression) return "Climb your division"
  if (mode.allowsCoinRewards) return "Set a new score best"
  return "Build clean aim"
}

function getCardRule(mode) {
  if (mode.isTimedRound === false) return "Untimed · Drills"
  const allowance = mode.maxBonusSeconds ? " (+" + mode.maxBonusSeconds + "s max)" : ""
  const penalty = mode.missPenalty > 0 ? `−${mode.missPenalty} pt / miss` : "No miss cost"
  return `${mode.durationSeconds} sec${allowance} · ${penalty}`
}

function toLobbyMode(mode) {
  if (!mode) return null

  return {
    ...mode,
    tone: getModeTone(mode),
    roundLabel: mode.maxBonusSeconds ? mode.durationSeconds + "s base, up to " + mode.maxBonusSeconds + "s extra" : mode.isTimedRound === false ? "No limit" : `${mode.durationSeconds}s`,
    missLabel: mode.missPenalty > 0 ? `-${mode.missPenalty} score` : "No penalty",
    shrinkLabel: getShrinkPaceLabel(mode.shrinkFactor),
    rewardLabel: getRewardLabel(mode),
    goalLabel: getGoalLabel(mode),
    cardRule: getCardRule(mode),
    art: MODE_ART[mode.id] ?? null,
  }
}

function orderModes(modes) {
  const rank = (mode) => {
    const index = MODE_DISPLAY_ORDER.indexOf(mode.id)
    return index === -1 ? MODE_DISPLAY_ORDER.length : index
  }
  return [...modes].sort((a, b) => rank(a) - rank(b))
}

function getModeRules(mode) {
  return `${mode.roundLabel}. ${mode.missLabel}. ${mode.shrinkLabel} target pressure. ${mode.rewardLabel}.`
}

function RankedPreflight({
  preflight,
  rankProgress,
  loadoutName,
  loadoutPresentation,
  warmupSuggestion,
  onStartWarmup,
}) {
  if (!preflight) return null

  const rankLabel = rankProgress?.tierLabel ?? "Rank unavailable"
  const rankImageSrc = getRankImageSrc(rankProgress)
  const showsPlacementPips = ["unranked", "placement", "reveal-pending"].includes(preflight.state)
  const progressPercent = preflight.progressMax > 0
    ? Math.min(100, Math.max(0, (preflight.progressValue / preflight.progressMax) * 100))
    : 0

  return (
    <section
      className={`a2Intel a2Ranked ${getRankToneClassName(rankProgress)}`}
      data-state={preflight.state}
      aria-label="Ranked preflight"
    >
      <details className="a2IntelDetails">
        <summary className="a2IntelChip">
          <span className="a2RankCrest" aria-hidden="true">
            {rankImageSrc ? <RankCrest rank={rankProgress} /> : <span>R</span>}
          </span>
          <span className="a2IntelChipText">
            <small>{rankLabel}</small>
            <b>{preflight.headline}</b>
          </span>
          <i className="a2IntelCaret" aria-hidden="true">›</i>
        </summary>
        <div className="a2IntelPanel">
          <div className="a2RankProgress">
            {showsPlacementPips ? (
              <div className="a2PlacementPips" aria-hidden="true">
                {Array.from({ length: preflight.progressMax }, (_, index) => (
                  <span key={index} className={index < preflight.progressValue ? "isComplete" : ""} />
                ))}
              </div>
            ) : (
              <RankEndpoints rank={rankProgress}>
                <span className="a2Track" aria-hidden="true">
                  <span style={{ width: `${progressPercent}%` }} />
                </span>
              </RankEndpoints>
            )}
            <span
              className="a2RankProgressText"
              role="progressbar"
              aria-valuemin="0"
              aria-valuemax={preflight.progressMax}
              aria-valuenow={preflight.progressValue}
              aria-valuetext={preflight.progressText}
            >
              {preflight.progressText}
            </span>
            <p>{preflight.detail}</p>
          </div>

          <dl className="a2RankReadouts">
            <div>
              <dt>Recent trend</dt>
              <dd className={`is-${preflight.recentTrend.tone}`}>{preflight.recentTrend.label}</dd>
            </div>
            <div>
              <dt>Active loadout</dt>
              <dd>{loadoutName}{loadoutPresentation?.titleLine ? <small>{loadoutPresentation.titleLine}</small> : null}</dd>
            </div>
          </dl>

          <p className="a2IntelNote">
            Your score, accuracy, streak, and misses determine the RR result. No fixed change is guaranteed.
          </p>

          <Link className="a2HistoryLink" to="/history" state={{ modeId: "hard" }}>
            View Ranked history <span aria-hidden="true">›</span>
          </Link>

          {warmupSuggestion ? (
            <div className="a2WarmupAction">
              <p><strong>{warmupSuggestion.label}</strong> is recommended. {warmupSuggestion.description}</p>
              <button type="button" className="a2GhostButton" onClick={onStartWarmup}>
                Warm up in Practice
              </button>
            </div>
          ) : null}
        </div>
      </details>
    </section>
  )
}

function ModePick({ mode, isSelected, disabled, onSelect }) {
  return (
    <button
      type="button"
      className={`a2Pick a2Pick-${mode.tone} ${isSelected ? "isOn" : ""}`}
      data-mode={mode.id}
      aria-label={`Select ${mode.label}`}
      aria-pressed={isSelected}
      aria-describedby={`lobby-mode-summary-${mode.id}`}
      disabled={disabled}
      onClick={() => onSelect(mode.id)}
    >
      {mode.art ? <img className="a2PickArt" src={mode.art.poster} alt="" decoding="async" /> : null}
      {mode.art ? <img className="a2PickSymbol" src={mode.art.symbol} alt="" decoding="async" /> : null}
      <span className="a2PickCopy">
        <span className="a2PickName">{mode.label}</span>
        <small className="a2PickRule">{mode.cardRule}</small>
        <span className="a2PickInfo">{mode.art?.info ?? mode.rewardLabel}</span>
      </span>
      <span id={`lobby-mode-summary-${mode.id}`} className="uiVisuallyHidden">{getModeRules(mode)}</span>
    </button>
  )
}

function ShowcasePodium({ targetPreview, skinName, recordingDuel }) {
  const hasImage = Boolean(targetPreview?.imageSrc)

  return (
    <>
      <div className="a2Rig" aria-hidden="true">
        <span className="a2RigShadow" />
        <img className="a2Dish" src="/art/shop/cradle-dish.png" alt="" decoding="async" />
        <i className="a2Spark" />
        {hasImage ? (
          <img
            className="a2Ball"
            src={targetPreview.imageSrc}
            alt=""
            decoding="async"
            style={targetPreview.imageScale && targetPreview.imageScale !== 100 ? { scale: `${targetPreview.imageScale / 100}` } : undefined}
          />
        ) : (
          <span className={`a2Ball a2BallFace bigCircleButton ${targetPreview?.skinClass ?? "skin-default"}`} />
        )}
      </div>
      {skinName ? (
        <Link
          className="a2SkinName"
          to="/shop"
          state={{ categoryId: "button_skins", returnTo: "/game", recordingDuel }}
          aria-label={`Change skin in Shop. ${skinName} equipped`}
        >
          {skinName} <i>Change skin <span aria-hidden="true">›</span></i>
        </Link>
      ) : null}
    </>
  )
}

function PracticeDrawer({
  isOpen,
  onToggle,
  drills,
  selectedDrillId,
  onSelectDrill,
  drillStats,
  warmupSuggestion,
}) {
  const selectedDrill = drills.find((drill) => drill.id === selectedDrillId)

  return (
    <section className={`a2Intel a2Practice ${isOpen ? "isOpen" : ""}`} aria-label="Practice training">
      <button
        type="button"
        className="a2IntelChip"
        aria-expanded={isOpen}
        aria-controls="practice-drawer-content"
        onClick={onToggle}
      >
        <span className="a2IntelChipText">
          <small>Practice lab</small>
          <b>{selectedDrillId ? "Focused drill selected" : "Free Practice selected"}</b>
          {selectedDrill ? <span className="a2IntelChipSub">{selectedDrill.label}</span> : null}
        </span>
        <i className="a2IntelCaret" aria-hidden="true">{isOpen ? "×" : "›"}</i>
      </button>

      {isOpen ? (
        <div id="practice-drawer-content" className="a2IntelPanel">
          {warmupSuggestion ? (
            <p className="a2IntelNote">
              Recommended: <strong>{warmupSuggestion.label}</strong>. {warmupSuggestion.description}
            </p>
          ) : null}
          <div className="a2DrillList">
            <button
              type="button"
              className={`a2Drill ${selectedDrillId ? "" : "isOn"}`}
              aria-pressed={!selectedDrillId}
              onClick={() => onSelectDrill?.(null)}
            >
              <strong>Free Practice</strong>
              <span>No timer pressure or drill goal.</span>
            </button>
            {drills.map((drill) => (
              <button
                key={drill.id}
                type="button"
                className={`a2Drill ${selectedDrillId === drill.id ? "isOn" : ""}`}
                aria-pressed={selectedDrillId === drill.id}
                onClick={() => onSelectDrill?.(drill.id)}
              >
                <strong>{drill.label}</strong>
                <span>{drill.description}</span>
                <small>Best: {formatDrillBestMetric(drill, drillStats[drill.id])}</small>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  )
}

// The current time, refreshed every minute while the lobby is open, so the
// reset countdown moves and goals from a day that has ended are replaced.
function useMinuteClock() {
  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    const intervalId = window.setInterval(() => setNowMs(Date.now()), 60000)
    return () => window.clearInterval(intervalId)
  }, [])
  return nowMs
}

function areDailyGoalsExpired(dailyGoals, nowMs) {
  const resetsAtMs = Date.parse(dailyGoals?.resetsAt)
  return Number.isFinite(resetsAtMs) && nowMs >= resetsAtMs
}

function formatResetsIn(resetsAt, nowMs) {
  const remainingMs = Date.parse(resetsAt) - nowMs
  // Outside one day the clock disagrees with the server's; say nothing rather than something wrong.
  if (!(remainingMs > 0) || remainingMs > 86400000) return ""
  const hours = Math.floor(remainingMs / 3600000)
  return hours >= 1 ? `New goals in ${hours}h` : `New goals in ${Math.max(1, Math.ceil(remainingMs / 60000))}m`
}

// Today's three goals with their progress, as of the last progress read (every
// round save brings a fresh copy). Once their day has ended they're replaced by
// a note until the next save brings the new day's goals.
function DailyGoals({ dailyGoals, nowMs, isPracticeSelected, dailyBonusAvailable }) {
  if (!dailyGoals?.goals?.length) return null
  if (areDailyGoalsExpired(dailyGoals, nowMs)) {
    return (
      <section className="lobbyDailyGoals" aria-label="Daily goals">
        <header className="lobbyDailyGoalsHeader"><span>Daily goals</span></header>
        <p className="lobbyDailyGoalsNote">New goals are ready. They'll show after your next round.</p>
        {dailyBonusAvailable ? <p className="lobbyDailyGoalsNote isBonus">Your first Casual or Ranked round today earns 2× XP.</p> : null}
      </section>
    )
  }
  const resetsIn = dailyGoals.resetsAt ? formatResetsIn(dailyGoals.resetsAt, nowMs) : ""
  const doneCount = dailyGoals.goals.filter((goal) => goal.isComplete).length
  const note = isPracticeSelected
    ? "Practice rounds don't count toward goals."
    : dailyBonusAvailable ? "Your first Casual or Ranked round today earns 2× XP." : ""

  return (
    <section className="lobbyDailyGoals" aria-label="Daily goals">
      <header className="lobbyDailyGoalsHeader">
        <span>Daily goals · {doneCount}/{dailyGoals.goals.length}</span>
        <small>{resetsIn}</small>
      </header>
      <ul>
        {dailyGoals.goals.map((goal) => (
          <li key={goal.id} className={goal.isComplete ? "isComplete" : ""}>
            <span className="lobbyDailyGoalMark" aria-hidden="true">{goal.isComplete ? "✓" : ""}</span>
            <span className="lobbyDailyGoalLabel">
              {goal.label}
              <span className="uiVisuallyHidden">{goal.isComplete ? ", done" : `, ${goal.progress} of ${goal.target}`}</span>
            </span>
            <span className="lobbyDailyGoalProgress" aria-hidden="true">
              {goal.isComplete ? "Done" : `${goal.progress}/${goal.target}`}
            </span>
            <span className="lobbyDailyGoalReward">
              <span className="uiVisuallyHidden">Reward: {goal.reward.coins} coins and {goal.reward.xp} XP</span>
              <span aria-hidden="true"><CoinIcon size={14} />{goal.reward.coins}</span>
              <span aria-hidden="true"><GemIcon size={14} />{goal.reward.xp}</span>
            </span>
          </li>
        ))}
      </ul>
      {note ? <p className={`lobbyDailyGoalsNote ${isPracticeSelected ? "" : "isBonus"}`}>{note}</p> : null}
    </section>
  )
}

// The footer's one-line goal readout (A2 "DAILY GOAL"); it opens the full board.
function DailyGoalSummary({ dailyGoals, nowMs }) {
  if (areDailyGoalsExpired(dailyGoals, nowMs)) {
    return (
      <span className="a2GoalSummary">
        <span className="a2GoalText"><small>Daily goals</small><b>New goals after your next round</b></span>
      </span>
    )
  }
  const doneCount = dailyGoals.goals.filter((goal) => goal.isComplete).length
  const nextGoal = dailyGoals.goals.find((goal) => !goal.isComplete)
  const percent = nextGoal ? Math.min(100, Math.max(0, (nextGoal.progress / Math.max(1, nextGoal.target)) * 100)) : 100

  return (
    <span className="a2GoalSummary">
      <span className="a2GoalText">
        <small>Daily goals {doneCount}/{dailyGoals.goals.length}</small>
        <b>{nextGoal ? nextGoal.label : "All done today"}</b>
      </span>
      <span className="a2Track" aria-hidden="true"><span style={{ width: `${percent}%` }} /></span>
      {nextGoal ? <span className="a2GoalCount">{nextGoal.progress} / {nextGoal.target}</span> : null}
    </span>
  )
}

function ModeRecord({ mode, recentRounds = [] }) {
  const rounds = recentRounds.filter((round) => round.modeId === mode.id && !round.drillId).slice(0, 10)
  if (!rounds.length) return null
  const scores = rounds.map((round) => Number(round.score) || 0).reverse()
  const best = Math.max(...scores)
  const chartCeiling = Math.max(1, best)
  const average = Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length)
  const latest = scores[scores.length - 1]
  const trend = scores.length > 1 ? latest - scores[scores.length - 2] : 0

  return (
    <section className="a2Intel a2Record" aria-label={`${mode.label} record`}>
      <details className="a2IntelDetails">
        <summary className="a2IntelChip">
          <span className="a2IntelChipText">
            <small>{mode.label} · Last {rounds.length} {rounds.length === 1 ? "round" : "rounds"}</small>
            <b>Best {best.toLocaleString()} · Last {latest.toLocaleString()} {scores.length > 1 ? <em className={trend >= 0 ? "isUp" : "isDown"}>{trend >= 0 ? "▲" : "▼"} {Math.abs(trend).toLocaleString()}</em> : null}</b>
          </span>
          <i className="a2IntelCaret" aria-hidden="true">›</i>
        </summary>
        <div className="a2IntelPanel">
          <div className="lobbyModeRecordTiles">
            <span className="isBest"><small>Best</small><b>{best.toLocaleString()}</b></span>
            <span><small>Average</small><b>{average.toLocaleString()}</b></span>
            <span><small>Rounds</small><b>{rounds.length}</b></span>
          </div>
          <div className="lobbyModeRecordChart" aria-hidden="true">
            <i className="lobbyModeRecordAvg" style={{ bottom: `${(average / chartCeiling) * 100}%` }} />
            {Array.from({ length: 10 - scores.length }, (_, index) => <b key={`empty-${index}`} className="isEmpty" />)}
            {scores.map((value, index) => (
              <b
                key={index}
                className={`${value === best ? "isBest" : ""} ${index === scores.length - 1 ? "isLatest" : ""}`}
                style={{ height: `${Math.max(6, (value / chartCeiling) * 100)}%` }}
              />
            ))}
          </div>
          <Link className="a2HistoryLink" to="/history" state={{ modeId: mode.id }}>
            View {mode.label} history <span aria-hidden="true">›</span>
          </Link>
        </div>
      </details>
    </section>
  )
}

export function ReadyOverlay({
  recordingDuel = false,
  onStart,
  modes = [],
  selectedModeId,
  onSelectMode,
  canChangeMode = true,
  activeLoadoutName = "Loadout",
  activeLoadoutPresentation = null,
  showArmoryWalkthroughBadge = false,
  onboardingCoach = null,
  showTrainingSuite = false,
  dailyBonusAvailable = false,
  dailyGoals = null,
  trainingDrills = [],
  selectedDrillId = null,
  onSelectDrill,
  drillStats = {},
  warmupSuggestion = null,
  rankedPreflight = null,
  rankProgress = null,
  onStartRankedWarmup,
  onClose,
  targetPreview = null,
  recentRounds = [],
}) {
  const prefersReducedMotion = usePrefersReducedMotion()
  const dailyGoalsNowMs = useMinuteClock()
  const lobbyRef = useRef(null)
  const previousFocusRef = useRef(null)
  const restoreFocusOnCloseRef = useRef(false)
  const [localSelectedModeId, setLocalSelectedModeId] = useState(selectedModeId)
  const [isPracticeDrawerOpen, setIsPracticeDrawerOpen] = useState(false)

  useEffect(() => {
    setLocalSelectedModeId(selectedModeId)
  }, [selectedModeId])

  useEffect(() => {
    // The player may have opened a dialog while the game route was loading.
    if (document.activeElement?.closest('[role="dialog"], [aria-haspopup="dialog"][aria-expanded="true"]')) return
    previousFocusRef.current = document.activeElement
    lobbyRef.current?.focus()
    return () => {
      if (restoreFocusOnCloseRef.current) previousFocusRef.current?.focus?.()
    }
  }, [])

  const lobbyModes = useMemo(() => {
    const ordered = orderModes(modes.map(toLobbyMode).filter(Boolean))
    return recordingDuel ? ordered.filter((mode) => mode.id !== "easy") : ordered
  }, [modes, recordingDuel])
  const selectedIndex = Math.max(0, lobbyModes.findIndex((mode) => mode.id === localSelectedModeId))
  const selectedMode = lobbyModes[selectedIndex] ?? lobbyModes[0] ?? null
  const selectedModeRules = selectedMode ? getModeRules(selectedMode) : ""
  const isPracticeSelected = selectedMode?.id === "easy"
  const skinName = getEquippedSkinName(targetPreview)
  const hasDailyGoals = Boolean(dailyGoals?.goals?.length)

  useEffect(() => {
    if (!showTrainingSuite) setIsPracticeDrawerOpen(false)
  }, [showTrainingSuite])

  function selectMode(modeId) {
    if (!canChangeMode) return
    setLocalSelectedModeId(modeId)
    onSelectMode?.(modeId)
  }

  function moveMode(direction) {
    if (!canChangeMode || !lobbyModes.length) return
    const nextIndex = (selectedIndex + direction + lobbyModes.length) % lobbyModes.length
    selectMode(lobbyModes[nextIndex].id)
  }

  function handleKeyDown(event) {
    if (event.key === "Escape") {
      const openDetails = lobbyRef.current?.querySelector("details[open]")
      if (isPracticeDrawerOpen) {
        event.preventDefault()
        setIsPracticeDrawerOpen(false)
      } else if (openDetails) {
        event.preventDefault()
        openDetails.open = false
        openDetails.querySelector("summary")?.focus()
      } else if (onClose) {
        event.preventDefault()
        restoreFocusOnCloseRef.current = true
        onClose()
      }
      return
    }

    if (event.key === "Tab") {
      const focusable = [...lobbyRef.current.querySelectorAll(
        'button:not(:disabled), a[href], summary, [tabindex]:not([tabindex="-1"])'
      )].filter((element) => {
        if (element.getAttribute("tabindex") === "-1") return false
        for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
          if (ancestor.matches('details:not([open])')) {
            const summary = [...ancestor.children].find((child) => child.tagName === 'SUMMARY')
            if (!summary?.contains(element)) return false
          }
        }
        return true
      }).sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && (document.activeElement === first || document.activeElement === lobbyRef.current)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
      return
    }

    const isModeKey = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
    const isInsidePanel = event.target instanceof Element && event.target.closest(".a2IntelPanel, .a2GoalPanel")
    if (isModeKey && !isInsidePanel) {
      event.preventDefault()
      moveMode(event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1)
      return
    }

    if (event.key === "Enter" && event.target === lobbyRef.current) {
      event.preventDefault()
      if (selectedMode) onStart?.(selectedMode.id)
    }
  }

  const startButtonLabel = (recordingDuel ? null : onboardingCoach?.startLabel)
    ?? (selectedMode ? `Start ${selectedMode.label}` : "Start Round")
  const readyTitle = onboardingCoach?.title ?? "Enter the arena"
  const boostLine = isPracticeSelected
    ? "No coins, XP or rank changes"
    : dailyBonusAvailable ? "2× XP on your first Casual or Ranked round" : (selectedMode?.rewardLabel ?? "")
  const powerSlots = (activeLoadoutPresentation?.powerSlots ?? []).slice(0, 3)
  const modeIntel = selectedMode?.id === "normal"
    ? <ModeRecord mode={selectedMode} recentRounds={recentRounds} />
    : selectedMode?.id === "hard"
      ? (
        <RankedPreflight
          preflight={rankedPreflight}
          rankProgress={rankProgress}
          loadoutName={activeLoadoutName}
          loadoutPresentation={activeLoadoutPresentation}
          warmupSuggestion={recordingDuel ? null : warmupSuggestion}
          onStartWarmup={recordingDuel ? null : onStartRankedWarmup}
        />
      )
      : showTrainingSuite
        ? (
          <PracticeDrawer
            isOpen={isPracticeDrawerOpen}
            onToggle={() => setIsPracticeDrawerOpen((isOpen) => !isOpen)}
            drills={trainingDrills}
            selectedDrillId={selectedDrillId}
            onSelectDrill={onSelectDrill}
            drillStats={drillStats}
            warmupSuggestion={warmupSuggestion}
          />
        )
        : null

  return (
    <MotionDiv
      className={`gameOverlay a2Backdrop a2Mood-${selectedMode?.tone ?? "casual"}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="round-ready-title"
      initial={prefersReducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={prefersReducedMotion ? undefined : { opacity: 0 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.18, ease: OVERLAY_EASE }}
    >
      <MotionSection
        className="a2Lobby"
        data-mode={selectedMode?.id ?? "normal"}
        ref={lobbyRef}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        variants={prefersReducedMotion ? undefined : lobbyVariants}
        initial={prefersReducedMotion ? false : "hidden"}
        animate="visible"
        exit={prefersReducedMotion ? undefined : "exit"}
      >
        <div className="a2Field">
          {onboardingCoach ? null : <h2 id="round-ready-title" className="a2LobbyTitle">{readyTitle}</h2>}

          <div className="a2Rail" aria-label="Choose a game mode">
            {lobbyModes.map((mode) => (
              <ModePick
                key={mode.id}
                mode={mode}
                isSelected={mode.id === selectedMode?.id}
                disabled={!canChangeMode && mode.id !== selectedMode?.id}
                onSelect={selectMode}
              />
            ))}
          </div>

          <div className="a2Showcase">
            <ShowcasePodium targetPreview={targetPreview} skinName={skinName} recordingDuel={recordingDuel} />
            {boostLine ? <span className="a2Boost">{boostLine}</span> : null}
          </div>

          {onboardingCoach || modeIntel || recordingDuel ? (
            <div className="a2IntelStack">
              {onboardingCoach ? (
                <div className="a2Intel a2Coach" aria-label="First session onboarding">
                  {onboardingCoach.stepLabel ? <small>{onboardingCoach.stepLabel}</small> : null}
                  <h2 id="round-ready-title">{readyTitle}</h2>
                  {onboardingCoach.instruction ? <p>{onboardingCoach.instruction}</p> : null}
                  {onboardingCoach.note ? <p>{onboardingCoach.note}</p> : null}
                </div>
              ) : null}
              {recordingDuel ? (
                <Link className="a2IntelChip a2DuelDraft" to="/challenges?resumeDuel=1">
                  <span className="a2IntelChipText">
                    <small>Record Casual or Ranked for Duels</small>
                    <b>Back to duel draft</b>
                  </span>
                  <i aria-hidden="true">›</i>
                </Link>
              ) : null}
              {modeIntel}
            </div>
          ) : null}
        </div>

        <p className="uiVisuallyHidden" aria-live="polite">
          {selectedMode ? `${selectedMode.label} selected. ${selectedModeRules}` : "No mode selected."}
        </p>

        <footer className="a2Footer">
          <Link className="a2Gear" to="/armory" aria-label={`${activeLoadoutName || "Loadout"}, view in Armory`}>
            <span className="a2GearName">
              <small>Armory{showArmoryWalkthroughBadge ? <b className="a2NewBadge">New</b> : null}</small>
              <span>{activeLoadoutName || "Loadout"}</span>
              <i aria-hidden="true">›</i>
            </span>
            {powerSlots.length ? (
              <span className="a2GearIcons" aria-hidden="true">
                {powerSlots.map((slot, index) => (
                  POWERUP_ART[slot.id]
                    ? <img key={`${slot.id ?? index}`} src={`/art/powers/${POWERUP_ART[slot.id]}.png`} alt="" width="256" height="256" decoding="async" />
                    : <span key={`${slot.id ?? index}`} className="a2GearBlank" />
                ))}
              </span>
            ) : null}
          </Link>

          {hasDailyGoals ? (
            <details className="a2Goal" key={selectedMode?.id}>
              <summary>
                <DailyGoalSummary dailyGoals={dailyGoals} nowMs={dailyGoalsNowMs} />
              </summary>
              <div className="a2GoalPanel">
                <DailyGoals
                  dailyGoals={dailyGoals}
                  nowMs={dailyGoalsNowMs}
                  isPracticeSelected={isPracticeSelected}
                  dailyBonusAvailable={dailyBonusAvailable}
                />
              </div>
            </details>
          ) : <span className="a2GoalSpacer" />}

          <button
            type="button"
            className="a2Start"
            aria-label={startButtonLabel}
            onClick={() => selectedMode && onStart?.(selectedMode.id)}
            disabled={!selectedMode}
          >
            <span>{startButtonLabel}</span>
          </button>
        </footer>
      </MotionSection>
    </MotionDiv>
  )
}
