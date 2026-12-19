import { createRandomSeed, createSeededRng } from "../../../game/engine/seededRng.js"
import { useGoldTargetWindow } from "../../game/hooks/useGoldTargetWindow.js"
import { FEEDBACK_EVENTS, playHitFeedback } from "../../../constants/feedbackEvents.js"
import { createRoundClock } from "../../../game/engine/roundClock.js"
import { isKeyboardActivation, mapPlayfieldClick, measurePlayfield } from "../../../game/engine/roundPlayfield.js"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { createRoundSimulation, MIN_CLICK_INTERVAL_MS, OVERCLOCK_DURATION_MS } from "../../../game/engine/roundEngine.js"
import {
  createGeometrySimulation,
  isBullseyeHit,
  isGoldHit,
  deriveGoldSeed,
  FREEZE_MOVEMENT_DURATION_MS,
  MAGNET_CENTER_FREEZE_MS,
  SIZE_LOCK_DURATION_MS,
} from "../../../game/engine/roundGeometry.js"
import {
  FEEDBACK_LIFETIME_MS,
  READY_COUNTDOWN_START,
  ROUND_END_SETTLE_MS,
  TIMER_TICK_MS,
} from "../../../constants/gameConstants.js"
import {
  getButtonLabel,
  getButtonLabelFontSize,
  getCenteredPosition,
  getComboMultiplier,
  getRandomPosition,
} from "../../../utils/gameMath.js"

// The range is a fixed, always-timed 10-second sample regardless of the mode's
// own duration (Practice is untimed in a real round, but here it still ends).
function isTooSoonAfter(lastClickMs, eventTimeMs) {
  return lastClickMs !== null && eventTimeMs - lastClickMs < MIN_CLICK_INTERVAL_MS
}

export const RANGE_DURATION_SECONDS = 10

export const RANGE_PHASE = {
  COUNTDOWN: "countdown",
  PLAYING: "playing",
  DONE: "done",
}

const MAX_FEEDBACK_ITEMS = 12

function buildStartingCharges(equippedPowerups = [], startingCharges = 0) {
  return equippedPowerups.reduce((chargesById, powerup) => {
    chargesById[powerup.id] = Math.max(0, Number(startingCharges) || 0)
    return chargesById
  }, {})
}

/**
 * A self-contained, throwaway round loop for the Test Range. It composes the
 * deterministic {@link createRoundSimulation} directly — never the game
 * controller — so it inherits none of its persistence, server-token, or
 * progression concerns. Nothing here is written to history, lifetime stats, or
 * the server: the run exists only to let a player feel a build.
 */
export function useArmoryRangeRound({
  roundRules,
  isActive,
  runToken,
  trialSeed,
  emitFeedback,
}) {
  const arenaRef = useRef(null)
  const [logicalDimensions, setLogicalDimensions] = useState(null)
  const clockRef = useRef(null)
  const dimensionsRef = useRef(null)
  const simulationRef = useRef(null)
  const roundStartTimeRef = useRef(0)
  const geometryRef = useRef(null)
  const countdownEndsAtRef = useRef(0)
  const feedbackTimeoutIdsRef = useRef([])
  const endTimeoutRef = useRef(null)
  // Matches the real round: input stops the moment the timer hits zero (not
  // after the settle delay), and a second click within 80ms is ignored.
  const isEndingRef = useRef(false)
  const lastClickMsRef = useRef(null)
  // Which run the current results belong to, so "Run it again" can't file the
  // previous run's results under the new run.
  const runTokenRef = useRef(runToken)
  runTokenRef.current = runToken
  const [completedRunToken, setCompletedRunToken] = useState(null)
  const activationCueTimeoutRef = useRef(null)
  const rngRef = useRef(Math.random)
  const goldRngRef = useRef(null)

  const [isRoundEnding, setIsRoundEnding] = useState(false)
  const [phase, setPhase] = useState(RANGE_PHASE.COUNTDOWN)
  const [countdownValue, setCountdownValue] = useState(READY_COUNTDOWN_START)
  const [score, setScore] = useState(0)
  const [streak, setStreak] = useState(0)
  const [bestStreak, setBestStreak] = useState(0)
  const [bullseyes, setBullseyes] = useState(0)
  const [goldPoints, setGoldPoints] = useState(0)
  const [bonusMs, setBonusMs] = useState(0)
  const [goldHits, setGoldHits] = useState(0)
  const [goldSpawn, setGoldSpawn] = useState(null)
  const [hits, setHits] = useState(0)
  const [misses, setMisses] = useState(0)
  const [chargesEarned, setChargesEarned] = useState(0)
  const [buttonSize, setButtonSize] = useState(roundRules.initialButtonSize)
  const [buttonPosition, setButtonPosition] = useState({ x: 0, y: 0 })
  const [timeLeft, setTimeLeft] = useState(RANGE_DURATION_SECONDS)
  const [targetSpawnSequence, setTargetSpawnSequence] = useState(0)
  const [clickFeedbackItems, setClickFeedbackItems] = useState([])
  const [powerupCharges, setPowerupCharges] = useState(() => (
    buildStartingCharges(roundRules.equippedPowerups, roundRules.startingPowerupCharges)
  ))
  const [comboSurgeHitsRemaining, setComboSurgeHitsRemaining] = useState(0)
  const [guardActiveUntilMs, setGuardActiveUntilMs] = useState(0)
  const [secondWindActiveUntilMs, setSecondWindActiveUntilMs] = useState(0)
  const [activatedPowerup, setActivatedPowerup] = useState(null)

  const isTimedRoundForPowers = roundRules.isTimedRound !== false
  const isPlaying = isActive && phase === RANGE_PHASE.PLAYING && !isRoundEnding

  const getElapsedMs = useCallback(() => (
    clockRef.current?.elapsedMs() ?? 0
  ), [])

  const { goldRemainingMs } = useGoldTargetWindow(goldSpawn, isPlaying, getElapsedMs)

  const clearFeedbackTimeouts = useCallback(() => {
    feedbackTimeoutIdsRef.current.forEach((timeoutId) => window.clearTimeout(timeoutId))
    feedbackTimeoutIdsRef.current = []
  }, [])

  const centerButton = useCallback((nextSize) => {
    const arena = arenaRef.current
    if (!arena) return
    const rect = arena.getBoundingClientRect()
    setButtonPosition(getCenteredPosition(rect, nextSize))
  }, [])

  const mirrorGeometry = useCallback((state, spawned = false) => {
    if (!state) return
    setGoldSpawn(state)
    setButtonSize(state.buttonSize)
    setButtonPosition(state.position)
    if (spawned) setTargetSpawnSequence((sequence) => sequence + 1)
  }, [])

  const initializeGeometry = useCallback(() => {
    const arena = arenaRef.current
    if (!arena) return
    const measured = measurePlayfield(arena)
    const rect = { width: Math.floor(measured.width), height: Math.floor(measured.height) }
    dimensionsRef.current = { arenaWidth: rect.width, arenaHeight: rect.height }
    setLogicalDimensions(dimensionsRef.current)
    geometryRef.current = createGeometrySimulation({
      roundRules,
      arenaWidth: rect.width,
      arenaHeight: rect.height,
      rng: rngRef.current,
      goldRng: goldRngRef.current,
      initialPosition: getRandomPosition(rect, roundRules.initialButtonSize, rngRef.current),
    })
    mirrorGeometry(geometryRef.current.getState(), true)
  }, [mirrorGeometry, roundRules])

  const addClickFeedback = useCallback((clientX, clientY, value, type, detail = null) => {
    const arena = arenaRef.current
    if (!arena) return
    const rect = arena.getBoundingClientRect()
    const feedbackId = `${Date.now()}-${Math.random()}`

    setClickFeedbackItems((items) => [
      ...items.slice(-(MAX_FEEDBACK_ITEMS - 1)),
      { id: feedbackId, x: clientX - rect.left, y: clientY - rect.top, value, type, detail },
    ])

    const timeoutId = window.setTimeout(() => {
      setClickFeedbackItems((items) => items.filter((item) => item.id !== feedbackId))
      feedbackTimeoutIdsRef.current = feedbackTimeoutIdsRef.current.filter((id) => id !== timeoutId)
    }, FEEDBACK_LIFETIME_MS)
    feedbackTimeoutIdsRef.current.push(timeoutId)
  }, [])

  const addCenterFeedback = useCallback((value, type) => {
    const arena = arenaRef.current
    if (!arena) return
    const rect = arena.getBoundingClientRect()
    addClickFeedback(rect.left + rect.width / 2, rect.top + rect.height / 2, value, type)
  }, [addClickFeedback])

  const endRound = useCallback(() => {
    isEndingRef.current = true
    setIsRoundEnding(true)
    setPhase((current) => {
      if (current === RANGE_PHASE.DONE) return current
      if (endTimeoutRef.current) window.clearTimeout(endTimeoutRef.current)
      const finishingRunToken = runTokenRef.current
      endTimeoutRef.current = window.setTimeout(() => {
        setCompletedRunToken(finishingRunToken)
        setPhase(RANGE_PHASE.DONE)
        endTimeoutRef.current = null
      }, ROUND_END_SETTLE_MS)
      return current
    })
  }, [])

  // (Re)start the sample whenever the overlay opens or "Run it again" bumps the
  // token. Everything derives fresh from the current rules — no carryover.
  useEffect(() => {
    if (!isActive) return undefined

    simulationRef.current = createRoundSimulation(roundRules)
    isEndingRef.current = false
    setIsRoundEnding(false)
    lastClickMsRef.current = null
    setCompletedRunToken(null)
    if (endTimeoutRef.current) {
      window.clearTimeout(endTimeoutRef.current)
      endTimeoutRef.current = null
    }
    const seed = trialSeed ?? createRandomSeed()
    rngRef.current = createSeededRng(seed)
    goldRngRef.current = createSeededRng(deriveGoldSeed(seed))
    roundStartTimeRef.current = 0
    geometryRef.current = null
    clockRef.current = null
    dimensionsRef.current = null
    setLogicalDimensions(null)

    setPhase(RANGE_PHASE.COUNTDOWN)
    setCountdownValue(READY_COUNTDOWN_START)
    setScore(0)
    setStreak(0)
    setBestStreak(0)
    setBullseyes(0)
    setGoldHits(0)
    setGoldPoints(0)
    setBonusMs(0)
    setGoldSpawn(null)
    setHits(0)
    setMisses(0)
    setChargesEarned(0)
    setButtonSize(roundRules.initialButtonSize)
    setTimeLeft(RANGE_DURATION_SECONDS)
    setTargetSpawnSequence(0)
    setClickFeedbackItems([])
    setPowerupCharges(buildStartingCharges(roundRules.equippedPowerups, roundRules.startingPowerupCharges))
    setComboSurgeHitsRemaining(0)
    setGuardActiveUntilMs(0)
    setSecondWindActiveUntilMs(0)
    if (activationCueTimeoutRef.current) {
      window.clearTimeout(activationCueTimeoutRef.current)
      activationCueTimeoutRef.current = null
    }
    setActivatedPowerup(null)
    clearFeedbackTimeouts()

    const frameId = window.requestAnimationFrame(() => centerButton(roundRules.initialButtonSize))
    countdownEndsAtRef.current = Date.now() + READY_COUNTDOWN_START * TIMER_TICK_MS

    return () => window.cancelAnimationFrame(frameId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive, runToken])

  // Countdown → activate the playable sample.
  useEffect(() => {
    if (!isActive || phase !== RANGE_PHASE.COUNTDOWN) return undefined

    let timeoutId = null
    const tick = () => {
      const remainingMs = countdownEndsAtRef.current - Date.now()
      if (remainingMs <= 0) {
        roundStartTimeRef.current = Date.now()
        clockRef.current = createRoundClock(RANGE_DURATION_SECONDS, roundRules.maxTimeBufferSeconds ?? RANGE_DURATION_SECONDS + 2, Date.now, roundRules.maxBonusSeconds)
        setCountdownValue(0)
        emitFeedback?.(FEEDBACK_EVENTS.COUNTDOWN_GO)
        setPhase(RANGE_PHASE.PLAYING)
        setTargetSpawnSequence((sequence) => sequence + 1)
        initializeGeometry()
        return
      }
      setCountdownValue(Math.ceil(remainingMs / TIMER_TICK_MS))
      emitFeedback?.(FEEDBACK_EVENTS.COUNTDOWN_TICK)
      timeoutId = window.setTimeout(tick, Math.max(16, remainingMs - (Math.ceil(remainingMs / TIMER_TICK_MS) - 1) * TIMER_TICK_MS))
    }

    timeoutId = window.setTimeout(tick, TIMER_TICK_MS)
    return () => window.clearTimeout(timeoutId)
  }, [isActive, phase, initializeGeometry, roundRules.maxTimeBufferSeconds, roundRules.maxBonusSeconds, emitFeedback])

  // Closing the range abandons the sample: stop its clock and any pending
  // finish so a hidden run can't complete and become the comparison baseline.
  useEffect(() => {
    if (isActive) return
    isEndingRef.current = true
    if (endTimeoutRef.current) {
      window.clearTimeout(endTimeoutRef.current)
      endTimeoutRef.current = null
    }
    if (activationCueTimeoutRef.current) window.clearTimeout(activationCueTimeoutRef.current)
    activationCueTimeoutRef.current = null
    clearFeedbackTimeouts()
    setClickFeedbackItems([])
    setGuardActiveUntilMs(0)
    setSecondWindActiveUntilMs(0)
    setActivatedPowerup(null)
    setIsRoundEnding(false)
    setCompletedRunToken(null)
    setGoldSpawn(null)
    setPhase(RANGE_PHASE.COUNTDOWN)
  }, [clearFeedbackTimeouts, isActive])

  // The 10-second sample clock. Always runs so even untimed modes terminate.
  useEffect(() => {
    if (!isPlaying || !isActive) return undefined

    let timerId
    const syncClock = () => {
      window.clearTimeout(timerId)
      const remaining = clockRef.current?.secondsLeft() ?? 0
      setTimeLeft(remaining)
      if (remaining <= 0 && !isEndingRef.current) endRound()
      else if (!isEndingRef.current) timerId = window.setTimeout(syncClock, Math.min(TIMER_TICK_MS, clockRef.current.remainingMs()))
    }
    document.addEventListener("visibilitychange", syncClock)
    window.addEventListener("focus", syncClock)
    syncClock()
    return () => {
      window.clearTimeout(timerId)
      document.removeEventListener("visibilitychange", syncClock)
      window.removeEventListener("focus", syncClock)
    }
  }, [endRound, isActive, isPlaying])

  const handleButtonClick = useCallback((event) => {
    event.stopPropagation()
    if (!isPlaying || isEndingRef.current || !simulationRef.current || isKeyboardActivation(event)) return

    const eventTimeMs = getElapsedMs()
    if (eventTimeMs >= clockRef.current?.deadlineMs()) {
      setTimeLeft(0)
      endRound()
      return
    }
    if (isTooSoonAfter(lastClickMsRef.current, eventTimeMs)) return
    lastClickMsRef.current = eventTimeMs
    const clickCoordinates = mapPlayfieldClick(event, arenaRef.current, dimensionsRef.current)
    const hitGeometry = geometryRef.current?.getState()
    // Classify the rounded coordinates before this hit moves or shrinks the target.
    const bullseye = Boolean(clickCoordinates && hitGeometry && isBullseyeHit(
      clickCoordinates.x, clickCoordinates.y, hitGeometry.position, hitGeometry.buttonSize
    ))
    const isComboSurgeHit = simulationRef.current.getState().comboSurgeHitsRemaining > 0
    const gold = isGoldHit(hitGeometry, eventTimeMs)
    const result = simulationRef.current.applyHit(eventTimeMs, { bullseye, gold })
    playHitFeedback(emitFeedback, result.streak, bullseye)
    setScore(result.score)
    setStreak(result.streak)
    setBestStreak(result.bestStreak)
    setBullseyes(result.bullseyes)
    setGoldHits(result.goldHits)
    setGoldPoints(points => points + result.goldBonus)
    setHits(result.hits)
    setPowerupCharges(result.powerupCharges)
    setComboSurgeHitsRemaining(result.comboSurgeHitsRemaining)

    addClickFeedback(
      event.clientX,
      event.clientY,
      `+${result.pointsEarned}`,
      `hit${isComboSurgeHit ? " comboHit" : ""}${bullseye ? " bullseye" : ""}${gold ? " gold" : ""}`,
      gold ? (bullseye ? "Perfect! ×6" : "Gold ×3") : bullseye ? "Perfect! ×2" : null
    )
    if (result.grantedPowerups.length > 0) {
      setChargesEarned((count) => count + result.grantedPowerups.length)
      result.grantedPowerups.forEach((powerup) => {
        if (powerup.effectType === "time_boost" && clockRef.current?.atBonusLimit()) return
        addCenterFeedback(`Key ${powerup.slotKey} charged`, "positive chargeGain")
      })
    }

    const geometry = geometryRef.current
    if (geometry) {
      const moving = eventTimeMs >= geometry.getState().freezeMovementUntilMs
      mirrorGeometry(geometry.applyHit(eventTimeMs), moving)
    }
  }, [addCenterFeedback, addClickFeedback, emitFeedback, endRound, getElapsedMs, isPlaying, mirrorGeometry])

  const handleArenaClick = useCallback((event) => {
    if (!isPlaying || isEndingRef.current || !simulationRef.current || isKeyboardActivation(event)) return

    const eventTimeMs = getElapsedMs()
    if (eventTimeMs >= clockRef.current?.deadlineMs()) {
      setTimeLeft(0)
      endRound()
      return
    }
    if (isTooSoonAfter(lastClickMsRef.current, eventTimeMs)) return
    lastClickMsRef.current = eventTimeMs
    const scoreBeforeMiss = simulationRef.current.getState().score
    const result = simulationRef.current.applyMiss(eventTimeMs)
    emitFeedback?.(result.guarded ? FEEDBACK_EVENTS.GUARDED_MISS : FEEDBACK_EVENTS.MISS)
    const scoreLost = scoreBeforeMiss - result.score
    setScore(result.score)
    setStreak(result.streak)
    setMisses(result.misses)
    setGuardActiveUntilMs(result.guardActiveUntilMs)
    setSecondWindActiveUntilMs(result.secondWindActiveUntilMs)

    if (result.guarded) {
      addClickFeedback(event.clientX, event.clientY, "Absorbed", "guarded")
      return
    }
    addClickFeedback(
      event.clientX,
      event.clientY,
      scoreLost > 0 ? `-${scoreLost}` : "Miss",
      streak > 0 && result.streak === 0 ? "streakBreak" : "miss",
      streak > 0 && result.streak > 0 ? "Streak saved" : null
    )
  }, [addClickFeedback, emitFeedback, endRound, getElapsedMs, isPlaying, streak])

  const applyPowerupPresentation = useCallback((powerup, eventTimeMs) => {
    mirrorGeometry(geometryRef.current?.applyPowerup(powerup.id, eventTimeMs))
    if (powerup.effectType === "time_boost") {
      const secondsAdded = clockRef.current.boost(eventTimeMs) / 1000
      setBonusMs(clockRef.current.bonusMs())
      setTimeLeft(clockRef.current?.secondsLeft() ?? 0)
      addCenterFeedback(`+${secondsAdded}s`, "power power-time_boost")
    } else if (powerup.effectType === "size_boost") {
      setTargetSpawnSequence((sequence) => sequence + 1)
      addCenterFeedback("Grow", "power power-size_boost")
    } else if (powerup.effectType === "freeze_movement") {
      addCenterFeedback("Freeze", "power power-freeze_movement")
    } else if (powerup.effectType === "magnet_center") {
      setTargetSpawnSequence((sequence) => sequence + 1)
      addCenterFeedback("Center", "power power-magnet_center")
    } else if (powerup.effectType === "combo_surge") {
      addCenterFeedback("Surge", "power power-combo_surge")
    } else if (powerup.effectType === "guard_charge") {
      addCenterFeedback("Guard", "power power-guard_charge")
    } else if (powerup.effectType === "second_wind") {
      addCenterFeedback("Second Wind", "power power-second_wind")
    } else if (powerup.effectType === "size_lock") {
      addCenterFeedback("Locked", "power power-size_lock")
    } else if (powerup.effectType === "overclock") {
      addCenterFeedback("Overclock", "power power-overclock")
    }
  }, [addCenterFeedback, mirrorGeometry])

  const handleUsePowerup = useCallback((powerupId) => {
    if (!isPlaying || isEndingRef.current || !simulationRef.current) return
    const powerup = roundRules.equippedPowerups.find((item) => item.id === powerupId)
    if (!powerup) return

    const eventTimeMs = getElapsedMs()
    if (eventTimeMs >= clockRef.current?.deadlineMs()) {
      setTimeLeft(0)
      endRound()
      return
    }
    if (powerup.effectType === "time_boost" && clockRef.current.atBonusLimit()) return
    const outcome = simulationRef.current.applyPowerup(powerup.id, eventTimeMs)
    if (!outcome.applied) {
      if (outcome.reason === "untimed_round") addCenterFeedback("No Timer", "negative")
      return
    }

    emitFeedback?.(FEEDBACK_EVENTS.POWER_ACTIVATE)
    setPowerupCharges(outcome.powerupCharges)
    setComboSurgeHitsRemaining(outcome.comboSurgeHitsRemaining)
    setGuardActiveUntilMs(outcome.guardActiveUntilMs)
    setSecondWindActiveUntilMs(outcome.secondWindActiveUntilMs)
    const activeDurationMs = {
      freeze_movement: FREEZE_MOVEMENT_DURATION_MS,
      magnet_center: MAGNET_CENTER_FREEZE_MS,
      size_lock: SIZE_LOCK_DURATION_MS,
      overclock: OVERCLOCK_DURATION_MS,
    }[powerup.effectType] ?? 0
    setActivatedPowerup({
      id: powerup.id,
      label: powerup.label,
      effectType: powerup.effectType,
      durationMs: activeDurationMs,
      sequence: eventTimeMs,
    })
    if (activationCueTimeoutRef.current) window.clearTimeout(activationCueTimeoutRef.current)
    activationCueTimeoutRef.current = window.setTimeout(() => {
      setActivatedPowerup(null)
      activationCueTimeoutRef.current = null
    }, activeDurationMs || 1100)
    applyPowerupPresentation(powerup, eventTimeMs)
  }, [addCenterFeedback, applyPowerupPresentation, emitFeedback, endRound, getElapsedMs, isPlaying, roundRules.equippedPowerups])

  // Guard expiry mirrors the engine's elapsed-ms timebase.
  useEffect(() => {
    if (guardActiveUntilMs <= 0) return undefined
    const remainingMs = Math.max(0, guardActiveUntilMs - getElapsedMs())
    const timeoutId = window.setTimeout(() => setGuardActiveUntilMs(0), remainingMs)
    return () => window.clearTimeout(timeoutId)
  }, [getElapsedMs, guardActiveUntilMs])

  useEffect(() => {
    if (secondWindActiveUntilMs <= 0) return undefined
    const remainingMs = Math.max(0, secondWindActiveUntilMs - getElapsedMs())
    const timeoutId = window.setTimeout(() => setSecondWindActiveUntilMs(0), remainingMs)
    return () => window.clearTimeout(timeoutId)
  }, [getElapsedMs, secondWindActiveUntilMs])

  // Keyboard: 1/2/3 fire tools; DEV `g` ends the sample early (parity with /game).
  useEffect(() => {
    if (!isActive) return undefined

    function handleKeyDown(event) {
      if (event.repeat) return
      if (import.meta.env.DEV && event.key.toLowerCase() === "g" && isPlaying) {
        setTimeLeft(0)
        endRound()
        return
      }
      const powerup = roundRules.equippedPowerups.find((item) => item.slotKey === event.key)
      if (powerup) handleUsePowerup(powerup.id)
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [endRound, handleUsePowerup, isActive, isPlaying, roundRules.equippedPowerups])

  useEffect(() => () => {
    clearFeedbackTimeouts()
    if (endTimeoutRef.current) window.clearTimeout(endTimeoutRef.current)
    if (activationCueTimeoutRef.current) window.clearTimeout(activationCueTimeoutRef.current)
  }, [clearFeedbackTimeouts])

  const comboMultiplier = getComboMultiplier(streak, roundRules.comboStep)
  const isGuardActive = guardActiveUntilMs > 0
  const isSecondWindActive = secondWindActiveUntilMs > 0

  const powerupSlots = useMemo(() => (
    roundRules.equippedPowerups.map((powerup) => ({
      ...powerup,
      timeLimitReached: powerup.effectType === "time_boost" && bonusMs >= (roundRules.maxBonusSeconds ?? Infinity) * 1000,
      charges: powerupCharges[powerup.id] ?? 0,
      comboSurgeHitsRemaining,
      isGuardActive,
      isSecondWindActive,
    }))
  ), [bonusMs, roundRules.maxBonusSeconds, comboSurgeHitsRemaining, isGuardActive, isSecondWindActive, powerupCharges, roundRules.equippedPowerups])

  return {
    phase,
    countdownValue,
    isPlaying,
    timeLeft,
    score,
    streak,
    bestStreak,
    hits,
    misses,
    chargesEarned,
    comboMultiplier,
    results: { durationSeconds: RANGE_DURATION_SECONDS + bonusMs / 1000, goldPoints, score, hits, misses, bullseyes, goldHits, bestStreak, chargesEarned },
    completedRunToken,
    endRound,
    arenaProps: {
      finalSeconds: isPlaying && isTimedRoundForPowers && timeLeft > 0 && timeLeft <= 5 ? timeLeft : null,
      activeEffect: activatedPowerup?.durationMs > 0 ? activatedPowerup.effectType : null,
      arenaRef,
      logicalDimensions,
      targetGeometry: { position: buttonPosition, buttonSize },
      onArenaClick: handleArenaClick,
      buttonStyle: {
        width: `${buttonSize}px`,
        height: `${buttonSize}px`,
        left: `${buttonPosition.x}px`,
        top: `${buttonPosition.y}px`,
      },
      onButtonClick: handleButtonClick,
      isButtonDisabled: !isPlaying,
      isGold: goldRemainingMs > 0,
      goldRemainingMs,
      streak,
      buttonLabel: getButtonLabel(buttonSize),
      buttonLabelFontSize: getButtonLabelFontSize(buttonSize),
      clickFeedbackItems,
      targetSpawnSequence,
      isTargetVisible: phase === RANGE_PHASE.PLAYING,
    },
    powerupTrayProps: {
      powerupSlots,
      streak,
      isPlaying,
      isTimedRound: isTimedRoundForPowers,
      activatedPowerup,
      onUsePowerup: handleUsePowerup,
    },
    isTimedRoundForPowers,
  }
}
