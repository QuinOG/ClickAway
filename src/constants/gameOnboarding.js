import { DIFFICULTY_IDS } from "./gameModesConfig.js"
import { BUILD_WALKTHROUGH_STATUS } from "./buildWalkthrough.js"

export const GAME_ONBOARDING_FLOW = [
  {
    status: BUILD_WALKTHROUGH_STATUS.NOT_STARTED,
    label: "Armory tour",
    location: "armory",
  },
  {
    status: BUILD_WALKTHROUGH_STATUS.PRACTICE_PENDING,
    label: "Practice round",
    location: "game",
    modeId: DIFFICULTY_IDS.EASY,
    stepNumber: 2,
    title: "Try your first Practice round",
    instruction: "Practice is untimed and unranked. You can pick any mode above.",
    startLabel: "Start Practice",
  },
  {
    status: BUILD_WALKTHROUGH_STATUS.CASUAL_PENDING,
    label: "Casual round",
    location: "game",
    modeId: DIFFICULTY_IDS.NORMAL,
    stepNumber: 3,
    title: "Play your first Casual round",
    instruction: "Beat the clock to earn coins and XP. Your rank stays the same.",
    startLabel: "Start Casual",
  },
  {
    status: BUILD_WALKTHROUGH_STATUS.COMPLETED,
    label: "Onboarding complete",
    location: "done",
  },
]

// A brand-new account plays before anything else: one Casual round straight
// away, so the first thing a player does is the game, not a build tutorial.
// The Armory tour waits until after that round.
export const FIRST_ROUND_STEP = {
  status: BUILD_WALKTHROUGH_STATUS.NOT_STARTED,
  label: "First round",
  location: "game",
  modeId: DIFFICULTY_IDS.NORMAL,
  stepNumber: null,
  title: "Your first round",
  instruction: "Click the target as fast as you can. Every hit shrinks it and moves it. You have 30 seconds.",
  note: "Your score, coins and XP land the moment the round ends. Then beat it.",
  startLabel: "Play",
}

const GAME_ONBOARDING_STEPS_BY_STATUS = Object.fromEntries(
  GAME_ONBOARDING_FLOW
    .filter((step) => step.location === "game")
    .map((step) => [step.status, step])
)

export function isGameOnboardingStatus(status, { isNewPlayer = false } = {}) {
  return (isNewPlayer && status === BUILD_WALKTHROUGH_STATUS.NOT_STARTED)
    || status === BUILD_WALKTHROUGH_STATUS.PRACTICE_PENDING
    || status === BUILD_WALKTHROUGH_STATUS.CASUAL_PENDING
}

export function getGameOnboardingStep(status, { isNewPlayer = false } = {}) {
  if (isNewPlayer && status === BUILD_WALKTHROUGH_STATUS.NOT_STARTED) return FIRST_ROUND_STEP
  return GAME_ONBOARDING_STEPS_BY_STATUS[status] ?? null
}

export function getGameOnboardingModeId(status) {
  return getGameOnboardingStep(status)?.modeId ?? null
}

export function getNextOnboardingStatusAfterRound(status, modeId) {
  if (status === BUILD_WALKTHROUGH_STATUS.PRACTICE_PENDING && modeId === DIFFICULTY_IDS.EASY) {
    return BUILD_WALKTHROUGH_STATUS.CASUAL_PENDING
  }

  if (status === BUILD_WALKTHROUGH_STATUS.CASUAL_PENDING && modeId === DIFFICULTY_IDS.NORMAL) {
    return BUILD_WALKTHROUGH_STATUS.COMPLETED
  }

  return status
}
