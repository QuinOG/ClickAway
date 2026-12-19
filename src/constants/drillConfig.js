import { DIFFICULTY_IDS, getDifficultyById } from "./gameModesConfig.js"

export const DRILL_IDS = {
  ACCURACY: "accuracy_shooter",
  STREAK: "streak_hold",
  REACTION: "reaction_sprint",
}

export const TRAINING_DRILLS = [
  {
    id: DRILL_IDS.ACCURACY,
    label: "Accuracy Shooter",
    description: "Small targets on a 60s timer. Aim for 80% accuracy over at least 10 attempts.",
    goalType: "accuracy",
    goalValue: 80,
    goalLabel: "80% accuracy in 10+ attempts",
    minAttempts: 10,
    modeOverrides: {
      initialButtonSize: 88,
      minButtonSize: 10,
      shrinkFactor: 0.95,
      missPenalty: 0,
      durationSeconds: 60,
      maxTimeBufferSeconds: 70,
      isTimedRound: true,
    },
    metricKey: "accuracyPercent",
    higherIsBetter: true,
  },
  {
    id: DRILL_IDS.STREAK,
    label: "Streak Hold",
    description: "Forgiving targets on a 45s timer. Reach a 10-hit streak.",
    goalType: "streak",
    goalValue: 10,
    goalLabel: "10-hit streak",
    modeOverrides: {
      initialButtonSize: 104,
      minButtonSize: 18,
      shrinkFactor: 0.97,
      comboStep: 4,
      durationSeconds: 45,
      maxTimeBufferSeconds: 55,
      isTimedRound: true,
    },
    metricKey: "bestStreak",
    higherIsBetter: true,
  },
  {
    id: DRILL_IDS.REACTION,
    label: "Reaction Sprint",
    description: "First hit warms up. Hit 10 new targets in 30s. Frozen repeats only earn points.",
    goalType: "reaction",
    goalValue: null,
    goalLabel: "10 timed hits after warmup",
    minAttempts: 10,
    modeOverrides: {
      initialButtonSize: 96,
      minButtonSize: 14,
      shrinkFactor: 0.96,
      missPenalty: 0,
      durationSeconds: 30,
      maxTimeBufferSeconds: 40,
      isTimedRound: true,
    },
    metricKey: "avgReactionMs",
    higherIsBetter: false,
  },
]

export const TRAINING_DRILLS_BY_ID = Object.fromEntries(
  TRAINING_DRILLS.map((drill) => [drill.id, drill])
)

export function getTrainingDrillById(drillId) {
  const id = String(drillId || "")
  return Object.hasOwn(TRAINING_DRILLS_BY_ID, id) ? TRAINING_DRILLS_BY_ID[id] : null
}

export function buildDrillMode(drillId, baseMode = getDifficultyById(DIFFICULTY_IDS.EASY)) {
  const drill = getTrainingDrillById(drillId)
  if (!drill) {
    return baseMode
  }

  return {
    ...baseMode,
    ...drill.modeOverrides,
    drillId: drill.id,
    label: `${baseMode.label}: ${drill.label}`,
    description: drill.description,
    playerHint: `Drill goal: ${drill.goalLabel}`,
  }
}

export function isValidDrillId(drillId) {
  return Boolean(getTrainingDrillById(drillId))
}
