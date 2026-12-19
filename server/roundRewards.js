import { CURRENT_RULES_VERSION } from "../src/game/engine/roundGeometry.js"
import { createRoundClock } from "../src/game/engine/roundClock.js"
import { buildDrillMode, isValidDrillId } from "../src/constants/drillConfig.js"
import {
  buildRoundRules,
  normalizeLoadoutSnapshotForLevel,
} from "../src/constants/buildcraft.js"
import { getDifficultyById } from "../src/constants/gameModesConfig.js"
import { getMaxClickEvents, MIN_CLICK_INTERVAL_MS, replayRoundEvents, ROUND_EVENT_TYPES } from "../src/game/engine/roundEngine.js"
import { normalizeArenaDimensions } from "../src/game/engine/roundGeometry.js"
import { buildRoundRulesFromReplay } from "../src/utils/replayUtils.js"
import { calculateRoundCoins } from "../src/utils/roundRewards.js"
import { calculateRoundXp } from "../src/utils/progressionUtils.js"
import { calculatePlacementMatchScore, calculateRoundRankDelta } from "../src/utils/rankUtils.js"

// Powerup activations are keyboard/UI actions, not clicks, so they are exempt
// from the click-interval check. The replay already refuses any activation
// without an earned charge; this ceiling only bounds payload size. Charges are
// earned at most once per hit plus a few starting charges, so it follows the
// mode's click cap.
const STARTING_CHARGE_ALLOWANCE = 20
function getMaxPowerupEvents(modeId) {
  return getMaxClickEvents(modeId) + STARTING_CHARGE_ALLOWANCE
}

function clamp(value) {
  const n = Number.isFinite(value) ? value : 0
  return Math.max(0, n)
}

function accuracyPercent(hits, misses) {
  const total = hits + misses
  return total > 0 ? (hits / total) * 100 : 0
}

function isClickEvent(event) {
  return event.type === ROUND_EVENT_TYPES.HIT || event.type === ROUND_EVENT_TYPES.MISS
}

function validateEventStream(events, mode) {
  const maxClickEvents = getMaxClickEvents(mode.id)

  if (!Array.isArray(events)) return { valid: false, reason: "Events must be an array." }

  let clickCount = 0
  let powerupCount = 0
  let previousClickTime = null

  for (const event of events) {
    if (!event || typeof event !== "object") {
      return { valid: false, reason: "Invalid event." }
    }
    if (typeof event.t !== "number" || !Number.isFinite(event.t) || event.t < 0) {
      return { valid: false, reason: "Invalid event timestamp." }
    }

    if (isClickEvent(event)) {
      clickCount += 1
      if (previousClickTime !== null && event.t - previousClickTime < MIN_CLICK_INTERVAL_MS) {
        return { valid: false, reason: "Events too fast to be human." }
      }
      previousClickTime = event.t
    } else if (event.type === ROUND_EVENT_TYPES.POWERUP) {
      powerupCount += 1
      if (typeof event.powerupId !== "string" || !event.powerupId) {
        return { valid: false, reason: "Invalid powerup event." }
      }
    } else {
      return { valid: false, reason: "Invalid event type." }
    }
  }

  if (clickCount > maxClickEvents) return { valid: false, reason: "Too many events." }
  if (powerupCount > getMaxPowerupEvents(mode.id)) {
    return { valid: false, reason: "Too many powerup events." }
  }

  return { valid: true }
}

// The client's timer starts at durationSeconds; each Time Boost adds 2 seconds
// to the time remaining, capped at maxTimeBufferSeconds remaining. Replaying that
// rule gives the latest legal moment for every event, so a round cannot run past
// its timer, and legitimately boosted rounds are not rejected.
const ROUND_DEADLINE_GRACE_MS = 1000

function validateRoundDeadline(roundRules, mode, events) {
  if (!mode.isTimedRound) return { valid: true, roundEndMs: null }

  const clock = createRoundClock(roundRules.durationSeconds, roundRules.maxTimeBufferSeconds, Date.now, mode.maxBonusSeconds)
  const timeBoostIds = new Set(
    (Array.isArray(roundRules.equippedPowerups) ? roundRules.equippedPowerups : [])
      .filter((powerup) => powerup?.effectType === "time_boost")
      .map((powerup) => powerup.id)
  )

  for (const event of events) {
    if (event.t > clock.deadlineMs() + (mode.maxBonusSeconds != null ? 0 : ROUND_DEADLINE_GRACE_MS)) {
      return { valid: false, reason: "Round events continue past the timer." }
    }
    if (event.type === ROUND_EVENT_TYPES.POWERUP && timeBoostIds.has(event.powerupId)) {
      if (clock.atBonusLimit() || event.t >= clock.deadlineMs()) {
        return { valid: false, reason: "Time boost exceeds the round limit." }
      }
      clock.boost(event.t)
    }
  }

  // When the timer actually ran out, counting every Time Boost used.
  const atLimit = events.filter(isClickEvent).length === getMaxClickEvents(mode.id)
  const deadlineMs = clock.deadlineMs()
  return { valid: true, bonusMs: Math.round(clock.bonusMs()), roundEndMs: Math.round(atLimit ? Math.min(deadlineMs, events.at(-1).t) : deadlineMs) }
}

/**
 * Re-simulates a submitted round with the same shared engine the client uses,
 * including loadout (passive module) effects and powerup activation events, so
 * the persisted score always matches what the player saw.
 *
 * `loadoutSnapshot` is optional for backward compatibility: bare
 * `{ modeId, events }` submissions replay against the base mode exactly as
 * before.
 */
// A round without a token (Practice when /round/start failed, or a free ghost
// race) still carries the seed the client played. Using it only for target
// geometry lets Bullseye and Gold score the same as on screen. It never
// replaces the token seed for replay storage, duels or rewards, and a missing
// or invalid seed or arena falls back to seedless scoring as before.
// Replays saved before Bullseye and Gold (feature 015) have no arena size, so
// their targets can't be rebuilt and their score used different rules. They
// stay in History but can't be raced or used for duels.
export function isRaceableReplay(replay) {
  const snapshot = replay?.loadoutSnapshot
  if (!["normal", "hard"].includes(replay?.modeId) || replay.drillId || snapshot?.drillId) return false
  if (![1, 2, CURRENT_RULES_VERSION].includes(snapshot?.rulesVersion ?? 1) || !Array.isArray(replay.events)) return false
  const arena = normalizeArenaDimensions(snapshot?.arenaWidth, snapshot?.arenaHeight)
  if (!arena || !Number.isInteger(replay.seed) || !replay.events.every((event) => event && Number.isFinite(event.t))) return false
  const result = replayRoundEvents(buildRoundRulesFromReplay(replay), replay.events, { seed: replay.seed, ...arena })
  return result.valid && result.score === replay.score
    && validateRoundDeadline(buildRoundRulesFromReplay(replay), getDifficultyById(replay.modeId), replay.events).valid
}

export function getTokenlessGeometrySeed(seed, arenaWidth, arenaHeight) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) return null
  return normalizeArenaDimensions(arenaWidth, arenaHeight) ? seed : null
}

export function simulateRound(events, modeId, {
  loadoutSnapshot = null,
  playerLevel = 1,
  roundSeed = null,
  arenaWidth = null,
  arenaHeight = null,
  drillId = null,
} = {}) {
  const mode = getDifficultyById(modeId)
  if (!mode || mode.id !== modeId) return { valid: false, reason: "Invalid modeId." }

  const hasDrill = drillId !== null && drillId !== undefined && drillId !== ""
  if (hasDrill && (mode.id !== "easy" || !isValidDrillId(drillId))) {
    return { valid: false, reason: "Invalid drillId." }
  }
  const effectiveMode = hasDrill ? buildDrillMode(drillId, mode) : mode

  const streamValidation = validateEventStream(events, effectiveMode)
  if (!streamValidation.valid) return streamValidation

  // Events must already be in chronological order — an honest client records
  // them as they happen. Sorting a shuffled stream would let a scripted client
  // hide powerup-ordering violations, so out-of-order submissions are rejected.
  for (let i = 1; i < events.length; i++) {
    if (events[i].t < events[i - 1].t) {
      return { valid: false, reason: "Events are out of order." }
    }
  }

  const normalizedSnapshot = loadoutSnapshot
    ? normalizeLoadoutSnapshotForLevel(playerLevel, loadoutSnapshot)
    : null
  const roundRules = normalizedSnapshot
    ? buildRoundRules(effectiveMode, normalizedSnapshot)
    : effectiveMode

  const hasRoundSeed = roundSeed !== null && roundSeed !== undefined
  const replay = replayRoundEvents(roundRules, events, hasRoundSeed ? { seed: roundSeed, arenaWidth, arenaHeight } : {})
  if (!replay.valid) return replay

  const deadlineCheck = validateRoundDeadline(roundRules, effectiveMode, events)
  if (!deadlineCheck.valid) return deadlineCheck

  if (mode.allowsRankProgression && !hasRoundSeed) {
    return { valid: false, reason: "Ranked rounds require a round seed." }
  }

  return {
    valid: true,
    ...replay.reactions,
    hits: replay.hits,
    bullseyes: replay.bullseyes,
    goldHits: replay.goldHits,
    misses: replay.misses,
    score: replay.score,
    bestStreak: replay.bestStreak,
    loadoutSnapshot: normalizedSnapshot,
    roundEndMs: deadlineCheck.roundEndMs,
    bonusMs: deadlineCheck.bonusMs ?? null,
  }
}

export function calculateRoundRewards({
  modeId,
  hits,
  misses,
  score,
  bestStreak,
}) {
  const mode = getDifficultyById(modeId)
  const h = clamp(hits)
  const m = clamp(misses)
  const s = clamp(score)
  const bs = clamp(bestStreak)
  const acc = accuracyPercent(h, m)

  const earnedCoins = mode.allowsCoinRewards
    ? calculateRoundCoins(h, mode.coinMultiplier)
    : 0

  const earnedXp = mode.allowsLevelProgression
    ? calculateRoundXp({ hits: h, misses: m, bestStreak: bs, score: s })
    : 0

  const baseRankDelta = calculateRoundRankDelta({
    score: s,
    hits: h,
    misses: m,
    bestStreak: bs,
    modeId,
    progressionMode: mode.progressionMode,
    allowsRankProgression: mode.allowsRankProgression,
  })
  const placementMatchScore = calculatePlacementMatchScore({
    score: s,
    hits: h,
    misses: m,
    bestStreak: bs,
    modeId,
    progressionMode: mode.progressionMode,
    allowsRankProgression: mode.allowsRankProgression,
  })

  return {
    earnedCoins,
    earnedXp,
    progressionMode: mode.progressionMode,
    accuracyPercent: acc,
    baseRankDelta,
    placementMatchScore,
    allowsRankProgression: mode.allowsRankProgression,
  }
}
