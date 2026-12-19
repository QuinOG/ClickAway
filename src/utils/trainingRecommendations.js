import { DIFFICULTY_IDS } from "../constants/gameModesConfig.js"
import { DRILL_IDS, getTrainingDrillById } from "../constants/drillConfig.js"
import { calculateAccuracyPercent } from "./gameMath.js"

const MIN_ROUNDS_FOR_WARMUP = 12

export function getWarmupSuggestion(lifetimeStats = {}, selectedModeId = "", recentRounds = []) {
  if (selectedModeId !== DIFFICULTY_IDS.HARD) {
    return null
  }

  const recent = recentRounds.filter(round => round.modeId === DIFFICULTY_IDS.HARD).slice(0, 3)
  if (recent.length === 3 && recent.every(round => round.hits + round.misses >= 10)) {
    if (recent.every(round => calculateAccuracyPercent(round.hits, round.misses) < 78)) {
      return getTrainingDrillById(DRILL_IDS.ACCURACY)
    }
    if (recent.every(round => round.bestStreak < 10)) return getTrainingDrillById(DRILL_IDS.STREAK)
  }

  const totalRounds = Math.max(0, Number(lifetimeStats.totalRounds) || 0)
  if (totalRounds < MIN_ROUNDS_FOR_WARMUP) {
    return null
  }

  const hits = Math.max(0, Number(lifetimeStats.totalHits) || 0)
  const misses = Math.max(0, Number(lifetimeStats.totalMisses) || 0)
  const attempts = hits + misses

  if (attempts < MIN_ROUNDS_FOR_WARMUP * 4) {
    return null
  }

  const accuracy = calculateAccuracyPercent(hits, misses)
  if (accuracy < 78) {
    return getTrainingDrillById(DRILL_IDS.ACCURACY)
  }

  if ((Number(lifetimeStats.bestStreak) || 0) < 10) {
    return getTrainingDrillById(DRILL_IDS.STREAK)
  }

  const reactionRounds = Math.max(0, Number(lifetimeStats.reactionRounds) || 0)
  const totalReactionMs = Math.max(0, Number(lifetimeStats.totalReactionMs) || 0)
  const averageReactionMs = reactionRounds > 0
    ? Math.round(totalReactionMs / reactionRounds)
    : null

  if (averageReactionMs !== null && averageReactionMs > 420) {
    return getTrainingDrillById(DRILL_IDS.REACTION)
  }

  return null
}
