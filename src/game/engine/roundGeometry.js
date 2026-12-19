import { getNextButtonSize } from "../../utils/gameMath.js"
import { ROUND_EVENT_TYPES } from "./roundEvents.js"
import { createSeededRng } from "./seededRng.js"

export const CURRENT_RULES_VERSION = 3
export const GOLD_TARGET_CHANCE = 0.1
export const GOLD_TARGET_WINDOW_MS = 1500
export const GOLD_POINTS_MULTIPLIER = 3

// A separate stream preserves every existing seed's target positions.
export const deriveGoldSeed = (seed) => (seed ^ 0x9e3779b9) >>> 0

export function isGoldHit(state, eventTimeMs) {
  return Boolean(state?.isGold && eventTimeMs >= state.spawnedAtMs
    && eventTimeMs - state.spawnedAtMs <= GOLD_TARGET_WINDOW_MS)
}

export const FREEZE_MOVEMENT_DURATION_MS = 1000
export const MAGNET_CENTER_FREEZE_MS = 400
export const SIZE_BOOST_GROWTH = 10
export const MAGNET_CENTER_GROWTH = 6
export const SIZE_LOCK_DURATION_MS = 3000

const MIN_ARENA_DIMENSION = 120
const MAX_ARENA_DIMENSION = 2000

function clampToArena(arenaSize, itemSize) {
  return Math.max(0, arenaSize - itemSize)
}

export function getCenteredPosition(arenaWidth, arenaHeight, itemSize) {
  return {
    x: Math.max(0, Math.floor((arenaWidth - itemSize) / 2)),
    y: Math.max(0, Math.floor((arenaHeight - itemSize) / 2)),
  }
}

export function getRandomPosition(arenaWidth, arenaHeight, itemSize, random = Math.random) {
  const maxX = clampToArena(arenaWidth, itemSize)
  const maxY = clampToArena(arenaHeight, itemSize)

  return {
    x: Math.floor(random() * (maxX + 1)),
    y: Math.floor(random() * (maxY + 1)),
  }
}

// The target is drawn as a circle. A click the browser counted as a hit landed
// on the button, so hits are checked against its square with a small tolerance
// for sub-pixel layout; a miss is refused only when it is clearly inside the
// circle, since clicks in the square's corners fall through to the arena.
const CLICK_TOLERANCE_PX = 2

export function isPointOnButtonForHit(x, y, position, buttonSize) {
  return (
    x >= position.x - CLICK_TOLERANCE_PX
    && y >= position.y - CLICK_TOLERANCE_PX
    && x <= position.x + buttonSize + CLICK_TOLERANCE_PX
    && y <= position.y + buttonSize + CLICK_TOLERANCE_PX
  )
}

// A hit within this share of the target's radius from its centre is a Bullseye.
export const BULLSEYE_RADIUS_SHARE = 1 / 3

export function isBullseyeHit(x, y, position, buttonSize) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !(buttonSize > 0)) return false
  const radius = buttonSize / 2
  const dx = x - (position.x + radius)
  const dy = y - (position.y + radius)
  // Include the mathematical boundary despite coordinate subtraction rounding.
  const roundingSlack = Number.EPSILON * Math.max(Math.abs(x), Math.abs(y), buttonSize) * 2
  return Math.hypot(dx, dy) <= radius * BULLSEYE_RADIUS_SHARE + roundingSlack
}

export function isPointClearlyInsideCircle(x, y, position, buttonSize) {
  const radius = buttonSize / 2
  const dx = x - (position.x + radius)
  const dy = y - (position.y + radius)
  const insideRadius = radius - CLICK_TOLERANCE_PX
  return insideRadius > 0 && dx * dx + dy * dy < insideRadius * insideRadius
}

export function isPointInsideButton(x, y, position, buttonSize) {
  return (
    x >= position.x
    && y >= position.y
    && x < position.x + buttonSize
    && y < position.y + buttonSize
  )
}

// Rendering and input both scale from this fixed coordinate system.
export function fitArenaDimensions(width, height) {
  const fit = (value) => Math.max(MIN_ARENA_DIMENSION, Math.min(MAX_ARENA_DIMENSION, Math.floor(value)))
  return { arenaWidth: fit(width), arenaHeight: fit(height) }
}

export function normalizeArenaDimensions(arenaWidth, arenaHeight) {
  const width = Math.floor(Number(arenaWidth))
  const height = Math.floor(Number(arenaHeight))

  if (
    !Number.isFinite(width)
    || !Number.isFinite(height)
    || width < MIN_ARENA_DIMENSION
    || height < MIN_ARENA_DIMENSION
    || width > MAX_ARENA_DIMENSION
    || height > MAX_ARENA_DIMENSION
  ) {
    return null
  }

  return { arenaWidth: width, arenaHeight: height }
}

/**
 * Stateful geometry replay that mirrors the client's button trajectory:
 * centered start, seeded repositions after hits, and powerup-driven growth/freeze.
 */
export function createGeometrySimulation({
  roundRules = {},
  arenaWidth,
  arenaHeight,
  rng = Math.random,
  initialPosition = null,
  goldRng = null,
} = {}) {
  const legacy = roundRules.rulesVersion === 1
  const fixedCenter = (roundRules.rulesVersion ?? CURRENT_RULES_VERSION) >= 3
  const smallCasual = !legacy && roundRules.id === "normal" && Math.min(arenaWidth, arenaHeight) <= 480
  const initialButtonSize = Number(roundRules.initialButtonSize) || 100
  const powerupsById = Object.fromEntries(
    (Array.isArray(roundRules.equippedPowerups) ? roundRules.equippedPowerups : [])
      .map((powerup) => [powerup.id, powerup])
  )

  let spawnIndex = 0
  let spawnedAtMs = 0
  let isGold = false
  let buttonSize = initialButtonSize
  let position = initialPosition ? { ...initialPosition } : getCenteredPosition(arenaWidth, arenaHeight, buttonSize)
  let freezeMovementUntilMs = 0
  let sizeLockUntilMs = 0

  function getState() {
    return {
      spawnIndex,
      spawnedAtMs,
      isGold,
      buttonSize,
      position: { ...position },
      freezeMovementUntilMs,
      sizeLockUntilMs,
    }
  }

  function pointHitsButton(x, y) {
    return isPointInsideButton(x, y, position, buttonSize)
  }

  function pointCountsAsHit(x, y) {
    return isPointOnButtonForHit(x, y, position, buttonSize)
  }

  function pointIsInsideTarget(x, y) {
    return isPointClearlyInsideCircle(x, y, position, buttonSize)
  }

  function applyHit(eventTimeMs = 0) {
    const oldSize = buttonSize
    spawnIndex += 1
    spawnedAtMs = eventTimeMs
    isGold = goldRng ? goldRng() < GOLD_TARGET_CHANCE : false
    if (eventTimeMs >= sizeLockUntilMs) {
      buttonSize = getNextButtonSize(buttonSize, roundRules)
      if (smallCasual) buttonSize = Math.max(22, buttonSize)
    }

    if (eventTimeMs >= freezeMovementUntilMs) {
      position = getRandomPosition(arenaWidth, arenaHeight, buttonSize, rng)
    } else if (fixedCenter) {
      const shift = (oldSize - buttonSize) / 2
      position = { x: position.x + shift, y: position.y + shift }
    }

    return getState()
  }

  function applyMiss() {
    return getState()
  }

  // Freeze, Magnet and Grow change geometry; only hits create spawns.
  function applyPowerup(powerupId, eventTimeMs = 0) {
    const powerup = powerupsById[powerupId]
    if (!powerup) return getState()

    if (powerup.effectType === "size_boost") {
      const oldSize = buttonSize
      buttonSize = Math.min(initialButtonSize, buttonSize + SIZE_BOOST_GROWTH)
      const shift = fixedCenter && eventTimeMs < freezeMovementUntilMs ? (oldSize - buttonSize) / 2 : 0
      if (!legacy) position = {
        x: Math.max(0, Math.min(position.x + shift, arenaWidth - buttonSize)),
        y: Math.max(0, Math.min(position.y + shift, arenaHeight - buttonSize)),
      }
    } else if (powerup.effectType === "freeze_movement") {
      freezeMovementUntilMs = eventTimeMs + FREEZE_MOVEMENT_DURATION_MS
    } else if (powerup.effectType === "magnet_center") {
      freezeMovementUntilMs = Math.max(legacy ? 0 : freezeMovementUntilMs, eventTimeMs + MAGNET_CENTER_FREEZE_MS)
      buttonSize = Math.min(initialButtonSize, buttonSize + MAGNET_CENTER_GROWTH)
      position = getCenteredPosition(arenaWidth, arenaHeight, buttonSize)
    } else if (powerup.effectType === "size_lock") {
      sizeLockUntilMs = eventTimeMs + SIZE_LOCK_DURATION_MS
    }

    return getState()
  }

  return {
    applyHit,
    applyMiss,
    applyPowerup,
    getState,
    pointHitsButton,
    pointCountsAsHit,
    pointIsInsideTarget,
  }
}

/**
 * Replays click geometry for a submitted event stream. Hit coordinates must land
 * inside the button that was active at that event time; miss coordinates must
 * fall outside when provided.
 */
export function validateRoundGeometry(roundRules, events = [], {
  seed,
  arenaWidth,
  arenaHeight,
} = {}) {
  const arena = normalizeArenaDimensions(arenaWidth, arenaHeight)
  if (!arena) {
    return { valid: false, reason: "Invalid arena dimensions." }
  }

  const rng = createSeededRng(seed)
  const simulation = createGeometrySimulation({
    roundRules,
    arenaWidth: arena.arenaWidth,
    arenaHeight: arena.arenaHeight,
    rng,
  })

  for (const event of events) {
    if (event.type === ROUND_EVENT_TYPES.HIT) {
      if (typeof event.x !== "number" || typeof event.y !== "number") {
        return { valid: false, reason: "Hit missing click coordinates." }
      }
      if (!simulation.pointCountsAsHit(event.x, event.y)) {
        return { valid: false, reason: "Hit click was outside the target." }
      }
      simulation.applyHit(event.t)
    } else if (event.type === ROUND_EVENT_TYPES.MISS) {
      if (typeof event.x === "number" && typeof event.y === "number") {
        if (simulation.pointIsInsideTarget(event.x, event.y)) {
          return { valid: false, reason: "Miss click was inside the target." }
        }
      }
      simulation.applyMiss(event.t)
    } else if (event.type === ROUND_EVENT_TYPES.POWERUP) {
      simulation.applyPowerup(event.powerupId, event.t)
    }
  }

  return { valid: true, ...simulation.getState() }
}
