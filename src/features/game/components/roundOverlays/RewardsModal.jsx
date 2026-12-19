import "./hotStreakProgression.css"
import { Play } from "@phosphor-icons/react"
import { motion } from "motion/react"
import { useEffect, useMemo, useRef, useState } from "react"
import { useFeedbackPreferences } from "../../../../app/useFeedbackPreferences.js"
import { FEEDBACK_EVENTS } from "../../../../constants/feedbackEvents.js"
import { DIFFICULTY_IDS } from "../../../../constants/gameModesConfig.js"
import TierBadge from "../../../../components/TierBadge.jsx"
import { getLevelProgress, getRequiredXpForLevel } from "../../../../utils/progressionUtils.js"
import {
  PLACEMENT_MATCH_COUNT,
  PLACEMENT_MATCH_SCORE_MAX,
} from "../../../../utils/rankUtils.js"
import {
  easeOutCubic,
  useCountUpNumber,
  usePrefersReducedMotion,
} from "./gameRoundOverlayMotionHooks.js"
import { HotStreakBackdrop, HotStreakModeTag } from "./hotStreakSceneParts.jsx"

const MotionSection = motion.section

const XP_BAR_SEGMENT_DURATION_MS = 1000
const LEVEL_UP_MESSAGE_DURATION_MS = 600
// The XP bar starts filling once the track has risen in (mockup timing).
const XP_BAR_START_DELAY_MS = 990

// The scene choreographs its own layers in CSS; the frame only fades.
function getFrameVariants(prefersReducedMotion) {
  if (prefersReducedMotion) {
    return { hidden: { opacity: 1 }, visible: { opacity: 1 }, exit: { opacity: 1 } }
  }

  return {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { duration: 0.18, ease: [0.22, 1, 0.36, 1] } },
    exit: { opacity: 0, transition: { duration: 0.2, ease: [0.4, 0, 1, 1] } },
  }
}

function clampNonNegativeInteger(value) {
  const normalized = Number(value)
  if (!Number.isFinite(normalized)) return 0
  return Math.max(0, Math.floor(normalized))
}

function formatNumber(value = 0) {
  return Number(value).toLocaleString()
}

function formatSignedValue(value = 0) {
  const normalized = Number(value) || 0
  return `${normalized > 0 ? "+" : ""}${normalized}`
}

function formatRankProgressMeta(rankProgress = {}) {
  if (!rankProgress || Object.keys(rankProgress).length === 0) {
    return "Rank data unavailable."
  }

  if (rankProgress?.isUnranked) {
    return `Complete ${PLACEMENT_MATCH_COUNT} placement matches to reveal your rank.`
  }

  if (rankProgress?.isPlacement) {
    return `${rankProgress.placementMatchesRemaining} placement matches remaining.`
  }

  if (rankProgress?.isTopRank) {
    return `${formatNumber(rankProgress.mmr)} rating.`
  }

  return `${formatNumber(rankProgress.rr)} / ${formatNumber(rankProgress.rrMax)} RR.`
}

function getTotalXpBeforeLevel(level = 1) {
  const normalizedLevel = Math.max(1, clampNonNegativeInteger(level) || 1)
  let totalXp = 0
  for (let currentLevel = 1; currentLevel < normalizedLevel; currentLevel += 1) {
    totalXp += getRequiredXpForLevel(currentLevel)
  }
  return totalXp
}

function buildXpAnimationPlan({
  level = 1,
  xpIntoLevel = 0,
  xpToNextLevel = 0,
  roundXpEarned = 0,
}) {
  const startingLevel = Math.max(1, clampNonNegativeInteger(level) || 1)
  const startingXpIntoLevel = clampNonNegativeInteger(xpIntoLevel)
  const startingXpToNextLevel = clampNonNegativeInteger(xpToNextLevel)
  const earnedXp = clampNonNegativeInteger(roundXpEarned)
  const startingLevelRequirement = Math.max(
    getRequiredXpForLevel(startingLevel),
    startingXpIntoLevel + startingXpToNextLevel
  )
  const startingTotalXp = getTotalXpBeforeLevel(startingLevel) + startingXpIntoLevel
  const finalProgress = getLevelProgress(startingTotalXp + earnedXp)
  const steps = []

  let currentLevel = startingLevel
  let currentXp = startingXpIntoLevel
  let remainingXp = earnedXp

  while (remainingXp > 0) {
    const xpForNextLevel = getRequiredXpForLevel(currentLevel)
    const xpRemainingInLevel = Math.max(0, xpForNextLevel - currentXp)

    if (xpRemainingInLevel <= 0) {
      currentLevel += 1
      currentXp = 0
      continue
    }

    const appliedXp = Math.min(remainingXp, xpRemainingInLevel)
    const endXp = currentXp + appliedXp

    steps.push({
      level: currentLevel,
      startXp: currentXp,
      endXp,
      xpForNextLevel,
      completesLevel: endXp >= xpForNextLevel,
      nextLevel: currentLevel + 1,
    })

    remainingXp -= appliedXp

    if (endXp >= xpForNextLevel) {
      currentLevel += 1
      currentXp = 0
    } else {
      currentXp = endXp
    }
  }

  return {
    initialState: {
      level: startingLevel,
      xpIntoLevel: startingXpIntoLevel,
      xpForNextLevel: startingLevelRequirement,
    },
    finalState: {
      level: finalProgress.level,
      xpIntoLevel: finalProgress.xpIntoLevel,
      xpForNextLevel: finalProgress.xpForNextLevel,
    },
    steps,
  }
}

function XpTrack({
  displayedLevel = 1,
  displayedXpInLevel = 0,
  displayedXpForNextLevel = 0,
  levelUpMessage = "",
  isAnimationComplete = true,
  animationStepIndex = -1,
}) {
  const normalizedLevel = Math.max(1, clampNonNegativeInteger(displayedLevel) || 1)
  const normalizedXpForNextLevel = Math.max(1, clampNonNegativeInteger(displayedXpForNextLevel))
  const normalizedDisplayedXp = Math.max(
    0,
    Math.min(normalizedXpForNextLevel, Math.round(displayedXpInLevel))
  )
  const progressPercent = Math.max(
    0,
    Math.min(100, (displayedXpInLevel / normalizedXpForNextLevel) * 100)
  )

  return (
    <div
      className={`hsTrack ${isAnimationComplete ? "isComplete" : "isAnimating"}`}
      aria-busy={!isAnimationComplete}
      data-step={animationStepIndex}
    >
      <div className="hsTrackLine">
        <span>Level {normalizedLevel}</span>
        <strong>
          {formatNumber(normalizedDisplayedXp)} / {formatNumber(normalizedXpForNextLevel)} XP
        </strong>
      </div>
      <div
        className="hsBar"
        role="progressbar"
        aria-label={`Level ${normalizedLevel} progress`}
        aria-valuemin={0}
        aria-valuemax={normalizedXpForNextLevel}
        aria-valuenow={normalizedDisplayedXp}
      >
        <i style={{ "--hs-pct": `${progressPercent}%` }} />
      </div>
      <span
        className={`hsLevelUp ${levelUpMessage ? "isVisible" : ""}`}
        role="status"
        aria-live="polite"
      >
        {levelUpMessage}
      </span>
    </div>
  )
}

function getRankPathData(previousRankProgress = {}, projectedRankProgress = {}) {
  if (projectedRankProgress?.isPlacement) {
    const previous = Math.max(0, Number(previousRankProgress?.placementMatchesPlayed) || 0)
    const next = Math.max(previous, Number(projectedRankProgress?.placementMatchesPlayed) || 0)
    return {
      startPercent: (previous / PLACEMENT_MATCH_COUNT) * 100,
      endPercent: (next / PLACEMENT_MATCH_COUNT) * 100,
      startLabel: previousRankProgress?.tierLabel || "Unranked",
      endLabel: projectedRankProgress?.tierLabel || "Placement",
      detail: `${next} of ${PLACEMENT_MATCH_COUNT} placements complete`,
      deltaUnit: "placement points",
    }
  }

  const previousRr = Math.max(0, Number(previousRankProgress?.rr) || 0)
  const projectedRr = Math.max(0, Number(projectedRankProgress?.rr) || 0)
  const rrMax = Math.max(1, Number(projectedRankProgress?.rrMax) || 100)
  const changedDivision = previousRankProgress?.tierLabel !== projectedRankProgress?.tierLabel
  const isClimb = (Number(projectedRankProgress?.rankOrder) || 0) >= (
    Number(previousRankProgress?.rankOrder) || 0
  )

  return {
    startPercent: changedDivision ? (isClimb ? 8 : 92) : (previousRr / rrMax) * 100,
    endPercent: changedDivision
      ? (isClimb ? 92 : 8)
      : projectedRankProgress?.isTopRank ? 100 : (projectedRr / rrMax) * 100,
    startLabel: previousRankProgress?.tierLabel || "Unranked",
    endLabel: projectedRankProgress?.tierLabel || "Unranked",
    detail: projectedRankProgress?.isTopRank
      ? `${formatNumber(projectedRankProgress?.mmr)} rating`
      : `${projectedRr} / ${rrMax} RR`,
    deltaUnit: previousRankProgress?.isPlacement ? "placement points" : "RR",
  }
}

function RankMovementStrip({
  previousRankProgress,
  projectedRankProgress,
  roundRankDelta,
  animatedRankDelta,
  projectedRankLabel,
  isPlacementReveal,
  isPlacementMatch,
}) {
  const path = getRankPathData(previousRankProgress, projectedRankProgress)
  const movementTone = roundRankDelta > 0 ? "positive" : roundRankDelta < 0 ? "negative" : "neutral"

  return (
    <section
      className={`hsStats is-${movementTone}`}
      aria-label={`Rank movement: ${path.startLabel} to ${path.endLabel}, ${formatSignedValue(roundRankDelta)} ${path.deltaUnit}, ${path.detail}`}
    >
      {isPlacementMatch ? (
        <div>
          <small>Placement Score</small>
          <b>{`${animatedRankDelta} / ${PLACEMENT_MATCH_SCORE_MAX}`}</b>
        </div>
      ) : (
        <div>
          <small>Rank movement</small>
          <b className={roundRankDelta > 0 ? "isGain" : undefined}>{formatSignedValue(roundRankDelta)} {path.deltaUnit}</b>
        </div>
      )}
      {projectedRankProgress?.isPlacement ? (
        <>
          <div>
            <small>Placement Status</small>
            <b>{projectedRankProgress.tierLabel}</b>
          </div>
          <div>
            <small>Placement Track</small>
            <b>{formatRankProgressMeta(projectedRankProgress)}</b>
          </div>
        </>
      ) : (
        <>
          <div>
            <small>{isPlacementReveal ? "Placed Rank" : "Current Rank"}</small>
            <TierBadge tierLabel={projectedRankLabel} className="gameOverTierBadge" />
          </div>
          <div>
            <small>{projectedRankProgress?.isTopRank ? "Top Rank Rating" : "Division Progress"}</small>
            <b>{formatRankProgressMeta(projectedRankProgress).replace(/\.$/, "")}</b>
          </div>
        </>
      )}
    </section>
  )
}

export default function RewardsModal({
  allowsLevelProgression = false,
  allowsCoinRewards = false,
  allowsRankProgression = false,
  playerLevel = 1,
  playerCoins = 0,
  playerXpIntoLevel = 0,
  playerXpToNextLevel = 0,
  roundXpEarned = 0,
  roundCoinsEarned = 0,
  preview = false,
  roundRankDelta = 0,
  previousRankProgress = {},
  projectedRankProgress = {},
  projectedRankLabel = "Unranked",
  isPlacementReveal = false,
  onContinue,
  onChooseMode,
}) {
  const { effectivePreferences, emitFeedback } = useFeedbackPreferences()
  const prefersReducedMotion = usePrefersReducedMotion()
  const buttonRef = useRef(null)
  const frameVariants = useMemo(() => getFrameVariants(prefersReducedMotion), [prefersReducedMotion])

  useEffect(() => {
    emitFeedback(FEEDBACK_EVENTS.REWARD, {
      eventId: `reward-${roundXpEarned}-${roundCoinsEarned}-${roundRankDelta}-${projectedRankLabel}`,
      scope: "round-result",
    })
  }, [
    emitFeedback,
    projectedRankLabel,
    roundCoinsEarned,
    roundRankDelta,
    roundXpEarned,
  ])

  const isPlacementMatch = allowsRankProgression && (
    previousRankProgress?.isPlacement || isPlacementReveal
  )

  // XP animation plan — computed once on mount from the snapshot.
  const [initialXpSnapshot] = useState(() => ({
    level: playerLevel,
    xpIntoLevel: playerXpIntoLevel,
    xpToNextLevel: playerXpToNextLevel,
    roundXpEarned,
  }))
  const [xpAnimationPlan] = useState(() => buildXpAnimationPlan(initialXpSnapshot))
  const [xpAnimationSteps] = useState(() => xpAnimationPlan.steps)

  const shouldBypassXpAnimation = (
    !allowsLevelProgression ||
    prefersReducedMotion ||
    xpAnimationSteps.length === 0
  )
  const initialDisplayedXpState = shouldBypassXpAnimation
    ? xpAnimationPlan.finalState
    : xpAnimationPlan.initialState

  const [displayedLevel, setDisplayedLevel] = useState(() => initialDisplayedXpState.level)
  const [displayedXpInLevel, setDisplayedXpInLevel] = useState(() => initialDisplayedXpState.xpIntoLevel)
  const [displayedXpForNextLevel, setDisplayedXpForNextLevel] = useState(() => initialDisplayedXpState.xpForNextLevel)
  const [currentXpStepIndex, setCurrentXpStepIndex] = useState(() => (
    shouldBypassXpAnimation
      ? (xpAnimationSteps.length ? xpAnimationSteps.length - 1 : -1)
      : 0
  ))
  const [levelUpMessage, setLevelUpMessage] = useState("")
  const [isXpAnimationComplete, setIsXpAnimationComplete] = useState(() => shouldBypassXpAnimation)

  const animatedXp = useCountUpNumber(roundXpEarned, {
    durationMs: 500,
    delayMs: 520,
    disabled: prefersReducedMotion,
  })
  const animatedCoins = useCountUpNumber(roundCoinsEarned, {
    durationMs: 500,
    delayMs: 600,
    disabled: prefersReducedMotion,
  })
  const animatedRankDelta = useCountUpNumber(roundRankDelta, {
    durationMs: 500,
    delayMs: 1000,
    disabled: prefersReducedMotion,
  })
  const settledCoinBalance = Math.max(0, Number(playerCoins) || 0) + Math.max(0, Number(roundCoinsEarned) || 0)

  useEffect(() => {
    buttonRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!allowsLevelProgression) return undefined

    let timeoutId = 0
    let animationFrameId = 0
    let isCancelled = false
    const finalStepIndex = xpAnimationSteps.length ? xpAnimationSteps.length - 1 : -1

    if (prefersReducedMotion || xpAnimationSteps.length === 0) {
      animationFrameId = window.requestAnimationFrame(() => {
        if (isCancelled) return
        setDisplayedLevel(xpAnimationPlan.finalState.level)
        setDisplayedXpInLevel(xpAnimationPlan.finalState.xpIntoLevel)
        setDisplayedXpForNextLevel(xpAnimationPlan.finalState.xpForNextLevel)
        setCurrentXpStepIndex(finalStepIndex)
        setLevelUpMessage("")
        setIsXpAnimationComplete(true)
      })
      return () => {
        isCancelled = true
        window.cancelAnimationFrame(animationFrameId)
      }
    }

    function finishAnimation() {
      if (isCancelled) return
      setDisplayedLevel(xpAnimationPlan.finalState.level)
      setDisplayedXpInLevel(xpAnimationPlan.finalState.xpIntoLevel)
      setDisplayedXpForNextLevel(xpAnimationPlan.finalState.xpForNextLevel)
      setCurrentXpStepIndex(finalStepIndex)
      setLevelUpMessage("")
      setIsXpAnimationComplete(true)
    }

    function animateStep(stepIndex) {
      const step = xpAnimationSteps[stepIndex]
      if (!step) { finishAnimation(); return }

      setCurrentXpStepIndex(stepIndex)
      setDisplayedLevel(step.level)
      setDisplayedXpForNextLevel(step.xpForNextLevel)
      setDisplayedXpInLevel(step.startXp)
      setLevelUpMessage("")

      const startTimestamp = performance.now()

      function animateFrame(now) {
        if (isCancelled) return
        const progress = Math.min(1, (now - startTimestamp) / XP_BAR_SEGMENT_DURATION_MS)
        const easedProgress = easeOutCubic(progress)
        const nextXp = step.startXp + ((step.endXp - step.startXp) * easedProgress)
        setDisplayedXpInLevel(nextXp)

        if (progress < 1) {
          animationFrameId = window.requestAnimationFrame(animateFrame)
          return
        }

        setDisplayedXpInLevel(step.endXp)

        if (step.completesLevel) {
          setLevelUpMessage(`Level ${step.nextLevel}!`)
          timeoutId = window.setTimeout(() => {
            if (isCancelled) return
            setDisplayedLevel(step.nextLevel)
            setDisplayedXpInLevel(0)
            setDisplayedXpForNextLevel(getRequiredXpForLevel(step.nextLevel))
            setLevelUpMessage("")
            animateStep(stepIndex + 1)
          }, LEVEL_UP_MESSAGE_DURATION_MS)
          return
        }

        animateStep(stepIndex + 1)
      }

      animationFrameId = window.requestAnimationFrame(animateFrame)
    }

    animationFrameId = window.requestAnimationFrame(() => {
      if (isCancelled) return
      setDisplayedLevel(xpAnimationPlan.initialState.level)
      setDisplayedXpInLevel(xpAnimationPlan.initialState.xpIntoLevel)
      setDisplayedXpForNextLevel(xpAnimationPlan.initialState.xpForNextLevel)
      setCurrentXpStepIndex(0)
      setLevelUpMessage("")
      setIsXpAnimationComplete(false)
      timeoutId = window.setTimeout(() => {
        if (!isCancelled) animateStep(0)
      }, XP_BAR_START_DELAY_MS)
    })

    return () => {
      isCancelled = true
      window.clearTimeout(timeoutId)
      window.cancelAnimationFrame(animationFrameId)
    }
  }, [allowsLevelProgression, prefersReducedMotion, xpAnimationPlan, xpAnimationSteps])

  const heroKind = allowsLevelProgression ? "xp" : allowsCoinRewards ? "coins" : "rank"
  const summaryParts = []
  if (allowsCoinRewards) summaryParts.push(`${formatNumber(settledCoinBalance)} coins`)
  if (allowsLevelProgression) {
    const finalXpToNext = Math.max(0, xpAnimationPlan.finalState.xpForNextLevel - xpAnimationPlan.finalState.xpIntoLevel)
    summaryParts.push(`${formatNumber(finalXpToNext)} XP to level ${xpAnimationPlan.finalState.level + 1}`)
  }

  return (
    <MotionSection
      className={`hsSceneFrame${prefersReducedMotion ? " isReducedMotion" : ""}`}
      aria-labelledby="rewards-modal-title"
      variants={frameVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
    >
      <div className="hsScene isRewards">
        <HotStreakBackdrop
          posterSrc="/art/shop/coin-poster.webp"
          showFlash={effectivePreferences.flashes !== false}
          portrait={<img src="/art/icons/coin.png" alt="" width="180" height="180" decoding="async" />}
        />

        <div className="hsPanel">
          <HotStreakModeTag modeId={allowsRankProgression ? DIFFICULTY_IDS.HARD : DIFFICULTY_IDS.NORMAL} />

          <h2 id="rewards-modal-title" className="hsTitle">Rewards</h2>

          <div className="hsScore">
            {heroKind === "xp" ? (
              <p className="hsHero"><span className="hsSrOnly">XP Earned </span>+{formatNumber(animatedXp)} XP</p>
            ) : heroKind === "coins" ? (
              <p className="hsHero"><span className="hsSrOnly">Coins Earned </span>+{formatNumber(animatedCoins)}</p>
            ) : (
              <p className="hsHero"><span className="hsSrOnly">Rank change </span>{formatSignedValue(animatedRankDelta)}</p>
            )}
            {heroKind === "xp" && allowsCoinRewards ? (
              <b>
                <img src="/art/icons/coin.png" alt="Coins Earned" width="40" height="40" />
                +{formatNumber(animatedCoins)}
              </b>
            ) : null}
          </div>

          {allowsLevelProgression ? (
            <XpTrack
              displayedLevel={displayedLevel}
              displayedXpInLevel={displayedXpInLevel}
              displayedXpForNextLevel={displayedXpForNextLevel}
              levelUpMessage={levelUpMessage}
              isAnimationComplete={isXpAnimationComplete}
              animationStepIndex={currentXpStepIndex}
            />
          ) : null}

          {allowsRankProgression ? (
            <RankMovementStrip
              previousRankProgress={previousRankProgress}
              projectedRankProgress={projectedRankProgress}
              roundRankDelta={roundRankDelta}
              animatedRankDelta={animatedRankDelta}
              projectedRankLabel={projectedRankLabel}
              isPlacementReveal={isPlacementReveal}
              isPlacementMatch={isPlacementMatch}
            />
          ) : null}

          {summaryParts.length ? (
            <p className="hsSummary" aria-live="polite">
              {summaryParts.map((part) => <span key={part}>{part}</span>)}
            </p>
          ) : null}

          <div className="hsActions">
            {onChooseMode ? (
              <button type="button" className="hsButton isSecondary" onClick={onChooseMode}>
                Change mode
              </button>
            ) : null}
            <button
              ref={preview ? undefined : buttonRef}
              type="button"
              className="hsButton isPrimary"
              onClick={onContinue}
            >
              <Play weight="fill" aria-hidden="true" />
              Play Again
            </button>
          </div>
        </div>
      </div>
    </MotionSection>
  )
}
