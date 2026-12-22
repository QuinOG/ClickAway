import { motion } from "motion/react"
import { useEffect, useMemo, useRef, useState } from "react"
import { Link } from "react-router-dom"

import { SHOP_ITEMS } from "../../../../constants/shopCatalog.js"
import { fetchLeaderboard } from "../../../../services/clickAwayHttpApiClient.js"
import { DailyGoals, DailyGoalSummary } from "./LobbyDailyGoals.jsx"
import { PracticePanel, RankedPanel, RecordPanel } from "./LobbyPanels.jsx"
import { usePrefersReducedMotion } from "./gameRoundOverlayMotionHooks.js"
import PageHeader from "../../../../components/PageHeader.jsx"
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

// hero: the full character. bx, by and r place the held button inside that art
// (in px of its 1448x1086 canvas). head: the smaller cut-out on an unselected card.
const MODE_ART = {
  normal: {
    hero: { src: "/art/lobby/raccoon.webp", bx: 1020, by: 480, r: 290 },
    head: "/skins/racoon.png",
    info: "Earn coins and XP. Rank stays put.",
  },
  hard: {
    hero: { src: "/art/lobby/knight.webp", bx: 993, by: 425, r: 300 },
    head: "/art/portraits/knight.png",
    info: "Play for rank, coins and XP.",
  },
  easy: {
    hero: { src: "/art/lobby/raven.webp", bx: 1030, by: 435, r: 270 },
    head: "/skins/hex.png",
    info: "Free Practice or a focused drill.",
  },
}
const HERO_ART_WIDTH = 1448
const HERO_ART_HEIGHT = 1086
const LETTER_TILTS = [-5, 4, -3, 6, -4, 5, -6, 3, -2, 6]

// Illustrated power pictures (generated art in public/art/powers).
const POWERUP_ART = {
  time_boost: { icon: "time", name: "Time", effect: "+2 sec" },
  size_boost: { icon: "grow", name: "Grow", effect: "+10 size" },
  freeze_movement: { icon: "freeze", name: "Freeze", effect: "1 sec" },
  magnet_center: { icon: "magnet", name: "Magnet", effect: "Pulls to center" },
  combo_surge: { icon: "combo", name: "Surge", effect: "+4 streak, 4 hits" },
  guard_charge: { icon: "guard", name: "Guard", effect: "Saves one miss" },
  second_wind: { icon: "second-wind", name: "Wind", effect: "Keeps your streak" },
  size_lock: { icon: "steady", name: "Steady", effect: "Holds size 3 sec" },
  overclock: { icon: "overclock", name: "Overclock", effect: "+50% score, 5 sec" },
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

// The player's Ladder position. It stays hidden until it loads, and if it can't.
function useLadderRank(isEnabled) {
  const [ladderRank, setLadderRank] = useState(null)
  useEffect(() => {
    if (!isEnabled) return undefined
    let isCurrent = true
    Promise.resolve(fetchLeaderboard({ limit: 1 }))
      .then((board) => {
        if (isCurrent) setLadderRank(Number(board?.selfRank) || null)
      })
      .catch(() => {})
    return () => { isCurrent = false }
  }, [isEnabled])
  return isEnabled ? ladderRank : null
}

function ModePick({ mode, slot, isSelected, disabled, onSelect }) {
  return (
    <button
      type="button"
      className={`a2Pick a2Pick-${mode.tone} ${isSelected ? "isOn" : `isSide${slot}`}`}
      data-mode={mode.id}
      aria-label={`Select ${mode.label}`}
      aria-pressed={isSelected}
      aria-describedby={`lobby-mode-summary-${mode.id}`}
      disabled={disabled}
      onClick={() => onSelect(mode.id)}
    >
      {mode.art && !isSelected ? <img className="a2PickHead" src={mode.art.head} alt="" decoding="async" /> : null}
      <span className="a2PickCopy">
        <span className="a2PickName">
          {isSelected ? (
            <>
              <span className="a2PickInk" aria-hidden="true">
                {[...mode.label, "!"].map((letter, index) => <i key={index} data-letter={letter} style={{ rotate: `${LETTER_TILTS[index % 10]}deg` }} />)}
              </span>
              <span className="a2PickFill">
                {[...mode.label].map((letter, index) => <i key={index} style={{ rotate: `${LETTER_TILTS[index % 10]}deg` }}>{letter}</i>)}
                <i className="a2PickBang" data-letter="!" style={{ rotate: `${LETTER_TILTS[mode.label.length % 10]}deg` }} />
              </span>
            </>
          ) : mode.label}
        </span>
        <small className="a2PickRule">{mode.cardRule}</small>
        <span className="a2PickInfo">{mode.art?.info ?? mode.rewardLabel}</span>
      </span>
      <span id={`lobby-mode-summary-${mode.id}`} className="uiVisuallyHidden">{getModeRules(mode)}</span>
    </button>
  )
}

function getHeldButtonStyle({ bx, by, r }) {
  const radius = r * 1.04
  return {
    left: `${((bx - radius) / HERO_ART_WIDTH) * 100}%`,
    top: `${((by - radius) / HERO_ART_HEIGHT) * 100}%`,
    width: `${((radius * 2) / HERO_ART_WIDTH) * 100}%`,
  }
}

// The selected mode's character, breaking out of its card and holding the
// equipped button. The button itself opens the Shop.
function HeroCard({ mode, targetPreview, skinName, recordingDuel }) {
  const hero = mode?.art?.hero ?? MODE_ART.normal.hero
  const heldStyle = getHeldButtonStyle(hero)

  return (
    <div className="a2Showcase">
      <div className="a2Hero">
        <div className="a2HeroCard" aria-hidden="true"><i className="a2HeroRays" /></div>
        <div className="a2HeroClip">
          <div className="a2HeroArt">
            <span className="a2Held" style={heldStyle} aria-hidden="true">
              {targetPreview?.imageSrc ? (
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
            </span>
            <img className="a2HeroCharacter" src={hero.src} alt="" width={HERO_ART_WIDTH} height={HERO_ART_HEIGHT} decoding="async" />
            {skinName ? (
              <Link
                className="a2HeldLink"
                style={heldStyle}
                to="/shop"
                state={{ categoryId: "button_skins", returnTo: "/game", recordingDuel }}
                aria-label={`Change skin in Shop. ${skinName} equipped`}
              />
            ) : null}
          </div>
        </div>
        <i className="a2HeroFade" aria-hidden="true" />
      </div>
    </div>
  )
}

// What the selected loadout brings into the round. Display only.
function PowerPreview({ powerSlots }) {
  return (
    <ul className="a2Powers" aria-label="Powers in this loadout">
      {powerSlots.map((slot, index) => {
        const power = POWERUP_ART[slot.id]
        return (
          <li key={slot.id ?? index} className="a2Power" data-power={power?.icon ?? "empty"}>
            {power ? <img src={`/art/powers/${power.icon}.png`} alt="" width="256" height="256" decoding="async" /> : null}
            <kbd aria-hidden="true">{slot.slotKey ?? index + 1}</kbd>
            <b>{power?.name ?? slot.label ?? "Empty"}</b>
            {power ? <span>{power.effect}</span> : null}
            {slot.awardEvery ? <small>Every {slot.awardEvery} streak</small> : null}
          </li>
        )
      })}
    </ul>
  )
}

function LoadoutPicker({ loadouts, activeLoadoutId, onSelectLoadout, showArmoryBadge, activeLoadoutName }) {
  return (
    <div className="a2Loadouts">
      <div className="a2LoadoutList" role="group" aria-label="Loadout">
        {loadouts.map((loadout) => (
          <button
            key={loadout.id}
            type="button"
            className={`a2Loadout ${loadout.id === activeLoadoutId ? "isOn" : ""}`}
            aria-pressed={loadout.id === activeLoadoutId}
            onClick={() => onSelectLoadout?.(loadout.id)}
          >
            <span>{loadout.name}</span>
            <span className="a2LoadoutIcons" aria-hidden="true">
              {(loadout.powerupIds ?? []).slice(0, 3).map((id, index) => (
                POWERUP_ART[id] ? <img key={index} src={`/art/powers/${POWERUP_ART[id].icon}.png`} alt="" decoding="async" /> : null
              ))}
            </span>
          </button>
        ))}
      </div>
      <Link className="a2Gear" to="/armory" aria-label={`${activeLoadoutName || "Loadout"}, view in Armory`}>
        Edit in Armory{showArmoryBadge ? <b className="a2NewBadge">New</b> : null}
      </Link>
    </div>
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
  loadouts = [],
  activeLoadoutId = null,
  onSelectLoadout,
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

  const isPlaced = Boolean(rankProgress) && !rankProgress.isUnranked && !rankProgress.isPlacement
  const ladderRank = useLadderRank(selectedMode?.id === "hard" && isPlaced)

  // Fetch the other characters once the lobby is up, so a mode change has no gap.
  useEffect(() => {
    for (const { hero } of Object.values(MODE_ART)) new Image().src = hero.src
  }, [])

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
      if (openDetails) {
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
    const isInsidePanel = event.target instanceof Element && event.target.closest(".a2IntelPanel, .a2GoalPanel, .a2DrillList, .a2Loadouts")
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
  const showsBoost = dailyBonusAvailable && !isPracticeSelected
  const powerSlots = (activeLoadoutPresentation?.powerSlots ?? []).slice(0, 3)
  const pickableLoadouts = loadouts.length
    ? loadouts.slice(0, 3)
    : [{ id: "active", name: activeLoadoutName || "Loadout", powerupIds: powerSlots.map((slot) => slot.id) }]
  const selectedLoadoutId = loadouts.length ? activeLoadoutId : "active"
  const modeIntel = selectedMode?.id === "normal"
    ? <RecordPanel mode={selectedMode} recentRounds={recentRounds} />
    : selectedMode?.id === "hard"
      ? (
        <RankedPanel
          preflight={rankedPreflight}
          rankProgress={rankProgress}
          ladderRank={ladderRank}
          loadoutName={activeLoadoutName}
          loadoutPresentation={activeLoadoutPresentation}
          warmupSuggestion={recordingDuel ? null : warmupSuggestion}
          onStartWarmup={recordingDuel ? null : onStartRankedWarmup}
        />
      )
      : showTrainingSuite
        ? (
          <PracticePanel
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
        <div className="a2Scene" aria-hidden="true" />
        {onboardingCoach ? null : <PageHeader title="Play" className="a2PageTitle" />}
        <div className="a2Stage">
          {onboardingCoach ? null : <h2 id="round-ready-title" className="uiVisuallyHidden">{readyTitle}</h2>}

          <div className="a2Rail" aria-label="Choose a game mode">
            {lobbyModes.map((mode, index) => {
              const isSelected = mode.id === selectedMode?.id
              return (
                <ModePick
                  key={mode.id}
                  mode={mode}
                  slot={index < selectedIndex ? index + 1 : index}
                  isSelected={isSelected}
                  disabled={!canChangeMode && !isSelected}
                  onSelect={selectMode}
                />
              )
            })}
          </div>

          <HeroCard
            key={selectedMode?.id}
            mode={selectedMode}
            targetPreview={targetPreview}
            skinName={skinName}
            recordingDuel={recordingDuel}
          />

          {recordingDuel ? (
            <Link className="a2DuelDraft" to="/challenges?resumeDuel=1">
              <small>Record Casual or Ranked for Duels</small>
              <b>Back to duel draft <span aria-hidden="true">›</span></b>
            </Link>
          ) : hasDailyGoals ? (
            <details className="a2Goal" key={`goal-${selectedMode?.id}`}>
              <summary>
                <img className="a2GoalCoin" src="/art/icons/coin.png" alt="" decoding="async" />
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
          ) : null}

          <div className="a2IntelStack" key={`panel-${selectedMode?.id}`}>
            {onboardingCoach ? (
              <div className="a2Intel a2Coach" aria-label="First session onboarding">
                {onboardingCoach.stepLabel ? <small className="a2Cap">{onboardingCoach.stepLabel}</small> : null}
                <h2 id="round-ready-title">{readyTitle}</h2>
                {onboardingCoach.instruction ? <p>{onboardingCoach.instruction}</p> : null}
                {onboardingCoach.note ? <p>{onboardingCoach.note}</p> : null}
              </div>
            ) : modeIntel}
          </div>

          <PowerPreview key={`powers-${selectedLoadoutId}`} powerSlots={powerSlots} />
          <LoadoutPicker
            loadouts={pickableLoadouts}
            activeLoadoutId={selectedLoadoutId}
            onSelectLoadout={onSelectLoadout}
            showArmoryBadge={showArmoryWalkthroughBadge}
            activeLoadoutName={activeLoadoutName}
          />

          <div className="a2Footer">
            {showsBoost ? <span className="a2Boost">2× XP first round</span> : null}
            <button
              type="button"
              className="a2Start"
              aria-label={startButtonLabel}
              onClick={() => selectedMode && onStart?.(selectedMode.id)}
              disabled={!selectedMode}
            >
              <span>{startButtonLabel}</span>
            </button>
          </div>
        </div>

        <p className="uiVisuallyHidden" aria-live="polite">
          {selectedMode ? `${selectedMode.label} selected. ${selectedModeRules}` : "No mode selected."}
        </p>
      </MotionSection>
    </MotionDiv>
  )
}
