import { FREEZE_MOVEMENT_DURATION_MS, MAGNET_CENTER_FREEZE_MS, BULLSEYE_RADIUS_SHARE, GOLD_POINTS_MULTIPLIER, deriveGoldSeed, isGoldHit, createGeometrySimulation, isBullseyeHit, normalizeArenaDimensions } from "./roundGeometry.js"
import { DRILL_IDS } from "../../constants/drillConfig.js"
import { ROUND_EVENT_TYPES } from "./roundEvents.js"
import { createSeededRng } from "./seededRng.js"
import { getComboMultiplier } from "../../utils/gameMath.js"

// Score-relevant powerup tuning lives here (not in the UI hook) so the client
// simulation and the server's replay of the submitted event stream can never
// disagree about what a powerup did.
// Re-exported so existing imports from the engine keep working; they live in
// their own modules so the engine and geometry don't import each other.
export { BULLSEYE_RADIUS_SHARE, ROUND_EVENT_TYPES }
export const BULLSEYE_POINTS_MULTIPLIER = 2

export const COMBO_SURGE_STREAK_BONUS = 4
export const COMBO_SURGE_HIT_COUNT = 4
export const GUARD_CHARGE_DURATION_MS = 8000
export const SECOND_WIND_DURATION_MS = 5000
export const OVERCLOCK_DURATION_MS = 5000
export const OVERCLOCK_SCORE_MULTIPLIER = 1.5
export const OVERCLOCK_MISS_PENALTY_MULTIPLIER = 2

function toCount(value) {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

/**
 * Creates a stateful, deterministic round simulation from resolved round rules
 * (a base mode merged with loadout effects via buildRoundRules).
 *
 * The simulation is pure with respect to its inputs: it never reads clocks or
 * randomness. Event times are caller-provided milliseconds since round start,
 * so replaying the same rules + event sequence always produces the same totals.
 */
// Minimum milliseconds between two recorded clicks. The client drops a click
// that comes sooner than this, and the server rejects streams that contain one.
export const MIN_CLICK_INTERVAL_MS = 80

// Most clicks one round may record. The server rejects a longer stream, so the
// client ends the round when it reaches this (untimed Practice can otherwise run
// past it and lose the whole session).
export const MAX_CLICK_EVENTS_BY_MODE_ID = {
  easy: 800,
  normal: 400,
  hard: 300,
}

export function getMaxClickEvents(modeId) {
  return MAX_CLICK_EVENTS_BY_MODE_ID[modeId] ?? MAX_CLICK_EVENTS_BY_MODE_ID.normal
}

export function createRoundSimulation(roundRules = {}) {
  const basePointsPerHit = Number(roundRules.basePointsPerHit) || 1
  const comboStep = Math.max(1, Number(roundRules.comboStep) || 5)
  const missPenalty = Math.max(0, Number(roundRules.missPenalty) || 0)
  const scoreMultiplier = Number(roundRules.scoreMultiplier) > 0
    ? Number(roundRules.scoreMultiplier)
    : 1
  const isTimedRound = roundRules.isTimedRound !== false
  const equippedPowerups = Array.isArray(roundRules.equippedPowerups)
    ? roundRules.equippedPowerups
    : []
  const powerupsById = Object.fromEntries(
    equippedPowerups.map((powerup) => [powerup.id, powerup])
  )

  const charges = {}
  equippedPowerups.forEach((powerup) => {
    charges[powerup.id] = toCount(roundRules.startingPowerupCharges)
  })

  // Only a new target starts an acquisition interval. The first tap after a
  // hold expires still hits the stationary target and starts the next interval.
  const sprint = roundRules.drillId === DRILL_IDS.REACTION
  let acquiredFrom = sprint ? null : 0
  let heldUntil = 0
  let reactionCount = 0
  let reactionTotal = 0
  let bestReactionMs = null

  function getReactions() {
    const avgReactionMs = reactionCount ? Math.round(reactionTotal / reactionCount) : null
    return { reactionCount, bestReactionMs, avgReactionMs }
  }

  let score = 0
  let streak = 0
  let bestStreak = 0
  let goldHits = 0
  let bullseyes = 0
  let hits = 0
  let misses = 0
  let comboSurgeHitsRemaining = 0
  let guardActiveUntilMs = 0
  let secondWindActiveUntilMs = 0
  let overclockActiveUntilMs = 0

  function getState() {
    return {
      score,
      streak,
      bestStreak,
      bullseyes,
      goldHits,
      hits,
      misses,
      comboSurgeHitsRemaining,
      guardActiveUntilMs,
      secondWindActiveUntilMs,
      overclockActiveUntilMs,
      powerupCharges: { ...charges },
    }
  }

  function applyHit(eventTimeMs = 0, { bullseye = false, gold = false } = {}) {
    if (acquiredFrom !== null) {
      const interval = Math.max(0, eventTimeMs - acquiredFrom)
      reactionTotal += interval
      reactionCount++
      bestReactionMs = Math.min(bestReactionMs ?? Infinity, interval)
    }
    acquiredFrom = eventTimeMs < heldUntil ? null : eventTimeMs
    const nextStreak = streak + 1
    const effectiveStreak = comboSurgeHitsRemaining > 0
      ? nextStreak + COMBO_SURGE_STREAK_BONUS
      : nextStreak
    const isOverclockActive = overclockActiveUntilMs > eventTimeMs
    const basePoints = basePointsPerHit *
      getComboMultiplier(effectiveStreak, comboStep) *
      scoreMultiplier *
      (isOverclockActive ? OVERCLOCK_SCORE_MULTIPLIER : 1) *
      (bullseye ? BULLSEYE_POINTS_MULTIPLIER : 1)
    const pointsEarned = Math.max(1, Math.round(basePoints * (gold ? GOLD_POINTS_MULTIPLIER : 1)))
    const goldBonus = pointsEarned - Math.max(1, Math.round(basePoints))

    if (comboSurgeHitsRemaining > 0) {
      comboSurgeHitsRemaining -= 1
    }

    streak = nextStreak
    bestStreak = Math.max(bestStreak, streak)
    hits += 1
    if (bullseye) bullseyes += 1
    if (gold) goldHits += 1
    score += pointsEarned

    const grantedPowerups = equippedPowerups.filter(
      (powerup) => nextStreak % Math.max(1, powerup.awardEvery) === 0
    )
    grantedPowerups.forEach((powerup) => {
      charges[powerup.id] = (charges[powerup.id] ?? 0) + 1
    })

    return { pointsEarned, goldBonus, grantedPowerups, ...getState() }
  }

  function applyMiss(eventTimeMs = 0) {
    misses += 1

    const guarded = guardActiveUntilMs > eventTimeMs
    const isOverclockActive = overclockActiveUntilMs > eventTimeMs
    const effectiveMissPenalty = isOverclockActive
      ? missPenalty * OVERCLOCK_MISS_PENALTY_MULTIPLIER
      : missPenalty
    let penaltyApplied = 0

    if (guarded) {
      guardActiveUntilMs = 0
    } else {
      penaltyApplied = effectiveMissPenalty
      score = Math.max(0, score - effectiveMissPenalty)

      if (secondWindActiveUntilMs > eventTimeMs) {
        secondWindActiveUntilMs = 0
      } else {
        streak = 0
      }
    }

    return { guarded, penaltyApplied, ...getState() }
  }

  function applyPowerup(powerupId, eventTimeMs = 0) {
    const powerup = powerupsById[powerupId]
    if (!powerup) {
      return { applied: false, reason: "unknown_powerup", ...getState() }
    }
    if ((charges[powerup.id] ?? 0) <= 0) {
      return { applied: false, reason: "no_charge", ...getState() }
    }
    if (powerup.effectType === "time_boost" && !isTimedRound) {
      return { applied: false, reason: "untimed_round", ...getState() }
    }

    charges[powerup.id] -= 1
    if (powerup.effectType === "freeze_movement") heldUntil = eventTimeMs + FREEZE_MOVEMENT_DURATION_MS
    if (powerup.effectType === "magnet_center") {
      heldUntil = Math.max(heldUntil, eventTimeMs + MAGNET_CENTER_FREEZE_MS)
      acquiredFrom = null // Teleporting to a predictable location is not a reaction sample.
    }

    if (powerup.effectType === "combo_surge") {
      comboSurgeHitsRemaining += COMBO_SURGE_HIT_COUNT
    }
    if (powerup.effectType === "guard_charge") {
      guardActiveUntilMs = eventTimeMs + GUARD_CHARGE_DURATION_MS
    }
    if (powerup.effectType === "second_wind") {
      secondWindActiveUntilMs = eventTimeMs + SECOND_WIND_DURATION_MS
    }
    if (powerup.effectType === "overclock") {
      overclockActiveUntilMs = eventTimeMs + OVERCLOCK_DURATION_MS
    }

    return {
      applied: true,
      effectType: powerup.effectType,
      powerup,
      ...getState(),
    }
  }

  function getSummary() {
    return {
      score: Math.floor(score),
      bullseyes,
      goldHits,
      hits,
      misses,
      bestStreak,
    }
  }

  return { applyHit, applyMiss, applyPowerup, getState, getSummary, getReactions }
}

/**
 * Replays a full event stream through the simulation. Used by the server to
 * verify submissions and by golden-file tests. Powerup activations that are
 * illegal at their point in the stream (no charge available, unknown powerup)
 * invalidate the whole round instead of being skipped, since an honest client
 * can never produce them.
 */
export function replayRoundEvents(roundRules, events = [], { seed = null, arenaWidth, arenaHeight } = {}) {
  let geometry = null
  if (seed !== null && seed !== undefined) {
    const arena = normalizeArenaDimensions(arenaWidth, arenaHeight)
    if (!arena) return { valid: false, reason: "Invalid arena dimensions." }
    geometry = createGeometrySimulation({ roundRules, ...arena, rng: createSeededRng(seed), goldRng: createSeededRng(deriveGoldSeed(seed)) })
  }
  const simulation = createRoundSimulation(roundRules)

  for (const event of events) {
    if (event.type === ROUND_EVENT_TYPES.HIT) {
      let gold = false
      let bullseye = false
      if (geometry) {
        if (typeof event.x !== "number" || typeof event.y !== "number") {
          return { valid: false, reason: "Hit missing click coordinates." }
        }
        if (!geometry.pointCountsAsHit(event.x, event.y)) {
          return { valid: false, reason: "Hit click was outside the target." }
        }
        const { position, buttonSize } = geometry.getState()
        bullseye = isBullseyeHit(event.x, event.y, position, buttonSize)
        gold = isGoldHit(geometry.getState(), event.t)
        geometry.applyHit(event.t)
      }
      simulation.applyHit(event.t, { bullseye, gold })
    } else if (event.type === ROUND_EVENT_TYPES.MISS) {
      if (geometry && typeof event.x === "number" && typeof event.y === "number" && geometry.pointIsInsideTarget(event.x, event.y)) {
        return { valid: false, reason: "Miss click was inside the target." }
      }
      geometry?.applyMiss(event.t)
      simulation.applyMiss(event.t)
    } else if (event.type === ROUND_EVENT_TYPES.POWERUP) {
      const outcome = simulation.applyPowerup(event.powerupId, event.t)
      if (outcome.applied) geometry?.applyPowerup(event.powerupId, event.t)
      if (!outcome.applied && outcome.reason !== "untimed_round") {
        return {
          valid: false,
          reason: outcome.reason === "no_charge"
            ? "Powerup used without an available charge."
            : "Unknown powerup in event stream.",
        }
      }
    } else {
      return { valid: false, reason: "Invalid event type." }
    }
  }

  return { valid: true, ...simulation.getSummary(), reactions: simulation.getReactions() }
}
