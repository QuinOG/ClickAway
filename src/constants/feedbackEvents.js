export const FEEDBACK_EVENTS = Object.freeze({
  NAVIGATE: "navigation.commit",
  ACTION_CONFIRM: "action.confirm",
  ACTION_DENY: "action.deny",
  SELECTION: "action.selection",
  FILTER: "action.filter",
  PURCHASE: "action.purchase",
  EQUIP: "action.equip",
  DUEL_LAUNCH: "action.duel.launch",
  RETRY: "action.retry",
  ACHIEVEMENT: "achievement.unlocked",
  COUNTDOWN_TICK: "round.countdown.tick",
  COUNTDOWN_GO: "round.countdown.go",
  HIT: "round.hit",
  PERFECT: "round.perfect",
  MISS: "round.miss",
  GUARDED_MISS: "round.guard",
  STREAK_MILESTONE: "round.streak.milestone",
  POWER_READY: "power.ready",
  POWER_ACTIVATE: "power.activate",
  TIME_WARNING: "round.time.low",
  REWARD: "reward.granted",
  RANK_CHANGE: "rank.changed",
  TEST: "settings.test",
  ARMORY_PART_HOVER: "armory.part.hover",
  ARMORY_PART_INSTALL: "armory.part.install",
  ARMORY_BAY_ACTIVATE: "armory.bay.activate",
  ARMORY_RANGE_START: "armory.range.start",
})

export const FEEDBACK_EVENT_NAMES = Object.freeze(Object.values(FEEDBACK_EVENTS))

// Use the same short cue in the range and live rounds. A perfect replaces the
// normal hit so rapid streaks never play both sounds for one click.
export function playHitFeedback(emit, streak, bullseye, eventId) {
  emit?.(bullseye ? FEEDBACK_EVENTS.PERFECT : FEEDBACK_EVENTS.HIT, {
    eventId,
    pitch: 1 + Math.min(0.22, streak * 0.009),
    strength: 1 + Math.min(0.12, streak * 0.005),
  })
}
