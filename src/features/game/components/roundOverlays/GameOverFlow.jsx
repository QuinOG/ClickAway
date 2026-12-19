import { AnimatePresence, motion } from "motion/react"
import { useMemo, useState } from "react"
import { usePrefersReducedMotion } from "./gameRoundOverlayMotionHooks.js"
import { GameOverOverlay } from "./GameOverOverlay.jsx"
import PromotionModal from "./PromotionModal.jsx"
import RewardsModal from "./RewardsModal.jsx"

const MotionDiv = motion.div

const OVERLAY_EASE = [0.22, 1, 0.36, 1]

// The flow overlay fades as a backdrop. Each phase's card handles its own spring.
function getFlowVariants(prefersReducedMotion) {
  if (prefersReducedMotion) {
    return {
      hidden: { opacity: 1 },
      visible: { opacity: 1 },
      exit: { opacity: 1 },
    }
  }

  return {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { duration: 0.22, ease: OVERLAY_EASE } },
    exit: { opacity: 0, transition: { duration: 0.16, ease: [0.4, 0, 1, 1] } },
  }
}

export function GameOverFlow({
  roundTiming,
  newAchievementIds,
  suggestedDrill,
  recordingDuel = false,
  isDuel = false,
  verified,
  completedChallenge,
  onBackToDuels,
  drillGoal,
  guidedPractice,
  rankedWarmup,
  onStartCasual,
  atInputLimit,
  score,
  hits,
  bullseyes = 0,
  goldHits = 0,
  misses,
  bestStreak,
  accuracy,
  modeLabel,
  playerLevel = 1,
  playerCoins = 0,
  ownedItemIds = [],
  playerXpIntoLevel = 0,
  playerXpToNextLevel = 0,
  roundXpEarned = 0,
  roundDailyBonusXp = 0,
  roundDailyGoals = null,
  dailyGoals = null,
  roundCoinsEarned = 0,
  allowsCoinRewards = false,
  allowsLevelProgression = false,
  previousRankProgress = {},
  projectedRankProgress = {},
  roundRankDelta = 0,
  roundSaveStatus = "idle",
  roundSaveError = "",
  roundSaveNote = "",
  allowsRankProgression = false,
  selectedModeId,
  bestScore = 0,
  avgReactionMs = null,
  bestReactionMs = null,
  loadoutSnapshot = null,
  loadoutPresentation = null,
  workshopNote = null,
  onRematch,
  onPlayAgain,
  onChooseMode,
  achievementStats = {},
  unlockedAchievementIds = [],
}) {
  const prefersReducedMotion = usePrefersReducedMotion()
  const flowVariants = useMemo(() => getFlowVariants(prefersReducedMotion), [prefersReducedMotion])

  const currentRankLabel = previousRankProgress?.tierLabel || "Unranked"
  const projectedRankLabel = projectedRankProgress?.tierLabel || "Unranked"

  const isPlacementReveal = Boolean(
    allowsRankProgression &&
    previousRankProgress?.isPlacement &&
    !projectedRankProgress?.isPlacement &&
    !projectedRankProgress?.isUnranked
  )
  const isPromotion = Boolean(
    allowsRankProgression &&
    !previousRankProgress?.isPlacement &&
    !projectedRankProgress?.isPlacement &&
    projectedRankProgress?.rankOrder > previousRankProgress?.rankOrder
  )

  // Only reveal a promotion the server confirmed: before the save finishes the
  // rank is an estimate, and a failed save awarded nothing.
  const showPromotion = roundSaveStatus === "saved" && verified !== false &&
    projectedRankLabel !== "Unranked" && (isPromotion || isPlacementReveal)
  const showRewards = allowsCoinRewards || allowsLevelProgression || allowsRankProgression

  // Follow the save until the player leaves the reveal, including late confirmations.
  const [phase, setActivePhase] = useState("initial")
  const activePhase = phase === "initial" ? (showPromotion ? "promotion" : "summary") : phase

  const advanceTo = (phase) => () => setActivePhase(phase)

  const summaryProps = {
    roundTiming,
    newAchievementIds,
    suggestedDrill,
    recordingDuel,
    isDuel,
    verified,
    completedChallenge,
    drillGoal,
    atInputLimit,
    rankEventLabel: showPromotion && isPromotion ? `Rank up: ${projectedRankLabel}` : null,
    score,
    hits,
    bullseyes,
    goldHits,
    misses,
    bestStreak,
    accuracy,
    modeLabel,
    allowsCoinRewards,
    allowsLevelProgression,
    allowsRankProgression,
    selectedModeId,
    bestScore,
    avgReactionMs,
    bestReactionMs,
    loadoutSnapshot,
    loadoutPresentation,
    workshopNote,
    onRematch,
    onPlayAgain,
    onChooseMode,
    achievementStats,
    unlockedAchievementIds,
    roundCoinsEarned,
    roundXpEarned,
    roundDailyBonusXp,
    roundDailyGoals,
    dailyGoals,
    roundRankDelta,
    roundSaveStatus,
    roundSaveError,
    roundSaveNote,
    // During placements the round earns a placement score, not visible RR.
    placementLabel: projectedRankProgress?.isPlacement
      ? projectedRankProgress.tierLabel
      : previousRankProgress?.isPlacement ? "Placements complete" : null,
    playerLevel,
    playerXpIntoLevel,
    playerXpToNextLevel,
    playerCoins: allowsCoinRewards ? playerCoins : null,
    ownedItemIds,
    secondaryActionLabel: isDuel ? "Play solo" : guidedPractice || rankedWarmup ? "Retry" : onChooseMode ? "Change Mode" : null,
    onSecondaryAction: isDuel || guidedPractice || rankedWarmup ? onRematch : onChooseMode,
    primaryActionLabel: isDuel ? "Back to Duels" : rankedWarmup ? "Return to Ranked" : guidedPractice ? "Try Casual" : drillGoal ? "Retry drill" : "Play Again",
    onPrimaryAction: isDuel ? onBackToDuels : rankedWarmup ? onChooseMode : guidedPractice ? onStartCasual : onRematch ?? onPlayAgain,
  }

  return (
    <MotionDiv
      className="gameOverlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby={
        activePhase === "promotion"
          ? "promotion-modal-title"
          : activePhase === "rewards"
          ? "rewards-modal-title"
          : "game-over-title"
      }
      variants={flowVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      style={{ padding: "16px", overflow: "auto" }}
    >
      <AnimatePresence mode="wait">
        {activePhase === "promotion" && (
          <PromotionModal
            key="promotion"
            isPlacementReveal={isPlacementReveal}
            currentRankLabel={currentRankLabel}
            projectedRankLabel={projectedRankLabel}
            roundRankDelta={roundRankDelta}
            projectedRankProgress={projectedRankProgress}
            buttonLabel="View Results"
            onContinue={advanceTo("summary")}
            secondaryLabel={showRewards ? "View Rewards" : null}
            onSecondary={showRewards ? advanceTo("rewards") : null}
          />
        )}

        {activePhase === "rewards" && (
          <RewardsModal
            key="rewards"
            allowsLevelProgression={allowsLevelProgression}
            allowsCoinRewards={allowsCoinRewards}
            allowsRankProgression={allowsRankProgression}
            playerLevel={playerLevel}
            playerCoins={playerCoins}
            playerXpIntoLevel={playerXpIntoLevel}
            playerXpToNextLevel={playerXpToNextLevel}
            roundXpEarned={roundXpEarned}
            roundCoinsEarned={roundCoinsEarned}
            roundRankDelta={roundRankDelta}
            previousRankProgress={previousRankProgress}
            projectedRankProgress={projectedRankProgress}
            projectedRankLabel={projectedRankLabel}
            isPlacementReveal={isPlacementReveal}
            onContinue={summaryProps.onPrimaryAction}
            onChooseMode={onChooseMode ?? onPlayAgain}
          />
        )}

        {activePhase === "summary" && (
          <GameOverOverlay key="summary" {...summaryProps} />
        )}
      </AnimatePresence>
    </MotionDiv>
  )
}
