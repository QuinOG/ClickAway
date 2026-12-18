import { isBullseyeHit } from "../../game/engine/roundGeometry.js"
import { getComboMultiplier } from "../../utils/gameMath.js"
import { POWERUP_BY_KEY } from "../../constants/gameConstants.js"
import { DIFFICULTY_IDS, getDifficultyById } from "../../constants/gameModesConfig.js"

const TIME_POWER = POWERUP_BY_KEY["1"]
const casual = getDifficultyById(DIFFICULTY_IDS.NORMAL)
const LESSON_COMBO_STEP = casual.comboStep
const LESSON_CLOCK_SECONDS = casual.durationSeconds
export const LESSON_TIME_BONUS_SECONDS = 2
const MAX_MARKERS = 3

export const HELP_LESSONS = Object.freeze([
  Object.freeze({
    id: "center",
    tag: "First round",
    title: "Hit the center",
    copy: "Aim inside the dotted ring for double points.",
    goal: 3,
    next: "Build a combo",
  }),
  Object.freeze({
    id: "combo",
    tag: "Combos",
    title: "Build a combo",
    copy: `In Casual, land ${LESSON_COMBO_STEP} hits in a row for 2× points. A miss resets your streak.`,
    goal: LESSON_COMBO_STEP,
    next: "Fire a power",
  }),
  Object.freeze({
    id: "power",
    tag: "Power keys",
    title: "Fire a power",
    copy: `Land ${TIME_POWER.awardEvery} hits in a row, then tap ${TIME_POWER.label} or press ${TIME_POWER.key}.`,
    goal: TIME_POWER.awardEvery,
    next: "Replay lessons",
  }),
])

export function createLessonState(lessonIndex = 0) {
  return {
    lessonIndex,
    progress: 0,
    streak: 0,
    charged: false,
    fired: false,
    clock: LESSON_CLOCK_SECONDS,
    complete: false,
    hit: null,
    flash: "",
    flashId: 0,
    markers: [],
    markerSeq: 0,
  }
}

/**
 * Scores a point on a round target the way live rounds do.
 * x/y are relative to the target's top-left corner; size is its diameter.
 * Returns "center" (Bullseye), "edge" (outer ring) or "miss" (outside the circle).
 */
export function scoreTargetPoint(x, y, size) {
  if (!(size > 0) || !Number.isFinite(x) || !Number.isFinite(y)) return "miss"
  const radius = size / 2
  if (Math.hypot(x - radius, y - radius) > radius) return "miss"
  return isBullseyeHit(x, y, { x: 0, y: 0 }, size) ? "center" : "edge"
}

function withFlash(state, hit, flash, marker) {
  const markerSeq = marker ? state.markerSeq + 1 : state.markerSeq
  const markers = marker
    ? [...state.markers, { id: markerSeq, ...marker, kind: hit }].slice(-MAX_MARKERS)
    : state.markers
  return { ...state, hit, flash, flashId: state.flashId + 1, markers, markerSeq }
}

function applyTargetHit(state, kind, marker) {
  const lesson = HELP_LESSONS[state.lessonIndex]
  if (lesson.id === "center") {
    const progress = kind === "center" ? Math.min(lesson.goal, state.progress + 1) : state.progress
    const next = { ...state, progress, complete: progress >= lesson.goal }
    return withFlash(next, kind, kind === "center" ? "2× Bullseye!" : "1× Outer ring", marker)
  }

  const streak = state.streak + 1
  if (lesson.id === "combo") {
    const progress = state.complete ? lesson.goal : Math.min(lesson.goal, streak)
    const multiplier = getComboMultiplier(streak, LESSON_COMBO_STEP)
    const flash = streak === lesson.goal ? `${multiplier}× Combo!` : `Streak ${streak}`
    return withFlash({ ...state, streak, progress, complete: progress >= lesson.goal }, kind, flash, marker)
  }

  const charged = state.charged || streak >= lesson.goal
  const progress = charged ? lesson.goal : streak
  let flash = `Charge ${progress} / ${lesson.goal}`
  if (charged && !state.charged) flash = "Power ready!"
  else if (charged && !state.fired) flash = `Press ${TIME_POWER.key}!`
  else if (state.fired) flash = `Streak ${streak}`
  return withFlash({ ...state, streak, charged, progress }, kind, flash, marker)
}

function applyMiss(state, marker) {
  const lesson = HELP_LESSONS[state.lessonIndex]
  if (lesson.id === "center") return withFlash(state, "miss", "Miss!", marker)
  const hadStreak = state.streak > 0
  const next = { ...state, streak: 0 }
  if (lesson.id === "combo" && !state.complete) next.progress = 0
  if (lesson.id === "power" && !state.charged) next.progress = 0
  return withFlash(next, "miss", hadStreak ? "Streak reset" : "Miss!", marker)
}

export function lessonReducer(state, action) {
  switch (action.type) {
    case "target": {
      const marker = action.marker ?? null
      return action.kind === "miss" ? applyMiss(state, marker) : applyTargetHit(state, action.kind, marker)
    }
    case "miss":
      return applyMiss(state, null)
    case "fire": {
      if (HELP_LESSONS[state.lessonIndex].id !== "power" || !state.charged || state.fired) return state
      const next = { ...state, fired: true, complete: true, clock: state.clock + LESSON_TIME_BONUS_SECONDS }
      return withFlash(next, "power", `+${LESSON_TIME_BONUS_SECONDS}s Time!`, null)
    }
    case "replay":
      return createLessonState(state.lessonIndex)
    case "next":
      return createLessonState((state.lessonIndex + 1) % HELP_LESSONS.length)
    default:
      return state
  }
}

export function getLessonReadout(state) {
  const lesson = HELP_LESSONS[state.lessonIndex]
  if (lesson.id === "center") {
    return {
      scores: [
        { value: "2×", label: "Bullseye", tone: "lime", active: state.hit === "center" },
        { value: "1×", label: "Outer ring", tone: "gold", active: state.hit === "edge" },
      ],
      status: state.complete ? `${lesson.goal} / ${lesson.goal} complete!` : `${state.progress} / ${lesson.goal} bullseyes`,
    }
  }
  if (lesson.id === "combo") {
    const multiplier = getComboMultiplier(state.streak, LESSON_COMBO_STEP)
    return {
      scores: [
        { value: String(state.streak), label: "Streak", tone: "lime", active: state.hit === "center" || state.hit === "edge" },
        { value: `${multiplier}×`, label: "Combo", tone: "lime", active: multiplier > 1 },
      ],
      status: state.complete ? `${lesson.goal} / ${lesson.goal} combo built!` : `${state.progress} / ${lesson.goal} streak`,
    }
  }
  let status = `Charge ${state.progress} / ${lesson.goal}`
  if (state.fired) status = "Power fired!"
  else if (state.charged) status = `Press ${TIME_POWER.key} to fire`
  return {
    scores: [
      { value: TIME_POWER.key, isKey: true, label: TIME_POWER.label, tone: "lime", active: state.charged && !state.fired },
      { value: `${state.clock}s`, label: "Clock", tone: "gold", active: state.fired },
    ],
    status,
  }
}

export const LESSON_TIME_POWER = TIME_POWER
