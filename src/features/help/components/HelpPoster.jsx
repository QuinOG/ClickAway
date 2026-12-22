import "../guide-stage.css"
import { usePointerDepth } from "../../../hooks/usePointerDepth.js"
import { useCallback, useEffect, useReducer, useRef, useState } from "react"

import {
  HELP_LESSONS,
  LESSON_TIME_POWER,
  createLessonState,
  getLessonReadout,
  lessonReducer,
  scoreTargetPoint,
} from "../helpLessons.js"

export const HELP_TOPICS = Object.freeze([
  { id: "start", title: "First round", hint: "Ready, hit, reward", art: "hit" },
  { id: "core", title: "Aim & powers", hint: "Combos and charges", art: "pick" },
  { id: "modes", title: "Modes & rank", hint: "Timers and penalties", art: "rank" },
  { id: "progression", title: "Rewards", hint: "XP, coins, and cosmetics", art: "cash" },
  { id: "account", title: "Player record", hint: "Profile, history, and ladder", art: "profile" },
  { id: "faq", title: "Quick answers", hint: "Common questions", art: "miss" },
])

const AIM_STEP = 6
const AIM_LIMIT = 47
const AIM_KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
const pad2 = (value) => String(value).padStart(2, "0")

function clampAim(x, y) {
  const dx = x - 50
  const dy = y - 50
  const distance = Math.hypot(dx, dy)
  if (distance <= AIM_LIMIT) return { x, y }
  return { x: 50 + (dx / distance) * AIM_LIMIT, y: 50 + (dy / distance) * AIM_LIMIT }
}

function isTypingTarget(element) {
  return Boolean(element?.closest?.("input, textarea, select, [contenteditable='true']"))
}

// Each lesson has a coach whose open hand presents the practice target.
const COACHES = {
  center: { art: "knight", skin: "button" },
  combo: { art: "raccoon", skin: "tennis" },
  power: { art: "raven", skin: "poolball" },
}

function LessonReadout({ readout, goal, progress }) {
  return (
    <div className="guideReadout" data-testid="help-lesson-readout">
      <div className="guideScores">
        {readout.scores.map((score) => (
          <div key={score.label} className="guideScore" data-tone={score.tone} data-active={score.active || undefined}>
            {score.isKey ? <kbd>{score.value}</kbd> : <b key={score.value}>{score.value}</b>} <span>{score.label}</span>
          </div>
        ))}
      </div>
      <div className="guideTrack">
        <span className="guideTokens" aria-hidden="true">
          {Array.from({ length: goal }, (_, index) => (
            <i key={index} className={index < progress ? "isLit" : undefined} />
          ))}
        </span>
        <output aria-live="polite" data-testid="help-lesson-progress">{readout.status}</output>
      </div>
    </div>
  )
}

export default function HelpPoster({ children }) {
  const stageRef = usePointerDepth()
  const [state, dispatch] = useReducer(lessonReducer, 0, createLessonState)
  const [aim, setAim] = useState({ x: 50, y: 50 })
  const targetRef = useRef(null)
  const lesson = HELP_LESSONS[state.lessonIndex]
  const readout = getLessonReadout(state)
  const isPowerLesson = lesson.id === "power"
  const canFire = isPowerLesson && state.charged && !state.fired
  const coach = COACHES[lesson.id]

  const fire = useCallback(() => dispatch({ type: "fire" }), [])

  useEffect(() => {
    if (!canFire) return undefined
    const onKeyDown = (event) => {
      if (event.key !== LESSON_TIME_POWER.key || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      if (isTypingTarget(event.target)) return
      event.preventDefault()
      fire()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [canFire, fire])

  // Load the other coaches early so a lesson change never shows an empty stage.
  useEffect(() => {
    for (const { art } of Object.values(COACHES)) new Image().src = `/art/lobby/${art}.webp`
  }, [])

  function scoreAt(xPercent, yPercent) {
    const size = targetRef.current?.getBoundingClientRect().width || 100
    const kind = scoreTargetPoint((xPercent / 100) * size, (yPercent / 100) * size, size)
    dispatch({ type: "target", kind, marker: { x: xPercent, y: yPercent } })
  }

  function handleTargetClick(event) {
    event.stopPropagation()
    const rect = event.currentTarget.getBoundingClientRect()
    // A keyboard activation has no pointer position, so it fires at the aim marker.
    if (event.detail === 0 || !(rect.width > 0)) {
      scoreAt(aim.x, aim.y)
      return
    }
    scoreAt(((event.clientX - rect.left) / rect.width) * 100, ((event.clientY - rect.top) / rect.height) * 100)
  }

  function handleTargetKeyDown(event) {
    const step = AIM_KEYS[event.key]
    if (!step) return
    event.preventDefault()
    setAim((current) => clampAim(current.x + step[0] * AIM_STEP, current.y + step[1] * AIM_STEP))
  }

  function changeLesson(type) {
    setAim({ x: 50, y: 50 })
    dispatch({ type })
  }

  return (
    <section
      ref={stageRef}
      className="guideStage"
      data-testid="help-poster"
      data-lesson={lesson.id}
      data-hit={state.hit ?? undefined}
      data-beat={state.flashId ? state.flashId % 2 : undefined}
      data-complete={state.complete || undefined}
      aria-labelledby="help-poster-heading"
    >
      <div className="guideScene" aria-hidden="true">
        <i className="guideScene-arena" />
        {HELP_LESSONS.map(({ id }) => (
          <i key={id} className={`guideScene-tint${id === lesson.id ? " isOn" : ""}`} data-lesson={id} />
        ))}
        <i className="guideScene-dots" />
      </div>
      <div className="guideHead">{children}</div>

      <div className="guideBody">
        <div className="guideArena" data-testid="help-lesson-stage" onClick={() => dispatch({ type: "miss" })}>
          <i className="guideRays" aria-hidden="true" />
          <div key={lesson.id} className="guideCoach" aria-hidden="true">
            <img src={`/art/lobby/${coach.art}.webp`} alt="" width="1448" height="1086" decoding="async" />
          </div>
          <button
            ref={targetRef}
            type="button"
            className="guideTarget"
            data-testid="help-lesson-target"
            aria-label={`Practice target. ${lesson.title}. Arrow keys move the aim, Enter fires.`}
            aria-describedby="help-lesson-copy"
            onClick={handleTargetClick}
            onKeyDown={handleTargetKeyDown}
          >
            <span className="guideTarget-face" aria-hidden="true">
              <img key={lesson.id} src={`/skins/${coach.skin}.png`} alt="" width="384" height="384" />
              <span className="guideTarget-ring" />
            </span>
            <span className="guideTarget-aim" aria-hidden="true" style={{ left: `${aim.x}%`, top: `${aim.y}%` }} />
            {state.markers.map((marker) => (
              <span
                key={marker.id}
                className="guideTarget-mark"
                data-testid="help-hit-marker"
                data-kind={marker.kind}
                aria-hidden="true"
                style={{ left: `${marker.x}%`, top: `${marker.y}%` }}
              />
            ))}
          </button>
          <div className="guideFlashSlot" aria-hidden="true">
            {state.flash ? (
              <span key={state.flashId} className="guideFlash" data-testid="help-lesson-flash" data-kind={state.hit}>
                {state.flash}
              </span>
            ) : null}
          </div>
          {isPowerLesson ? (
            <button
              type="button"
              className="guidePower"
              data-testid="help-power-key"
              disabled={!canFire}
              data-fired={state.fired || undefined}
              aria-keyshortcuts={LESSON_TIME_POWER.key}
              onClick={(event) => { event.stopPropagation(); fire() }}
            >
              <img src="/art/powers/time.png" alt="" width="256" height="256" />
              <span>{LESSON_TIME_POWER.label}</span>
              <kbd>{LESSON_TIME_POWER.key}</kbd>
            </button>
          ) : null}
        </div>

        <div className="guideLesson">
          <div key={lesson.id} className="guideLesson-intro">
            <p className="guideLesson-tag">
              <span>{lesson.tag}</span>
              <span>{pad2(state.lessonIndex + 1)} / {pad2(HELP_LESSONS.length)}</span>
            </p>
            <h2 className="guideLesson-title" data-testid="help-lesson-title">{lesson.title}</h2>
            <p id="help-lesson-copy" className="guideLesson-copy">{lesson.copy}</p>
          </div>
          <LessonReadout readout={readout} goal={lesson.goal} progress={state.progress} />
          <div className="guideActions">
            <button type="button" className="guideNext" data-testid="help-lesson-next" onClick={() => changeLesson("next")}>
              <span>{lesson.next}</span>
              <span aria-hidden="true">{state.lessonIndex === HELP_LESSONS.length - 1 ? "↺" : "→"}</span>
            </button>
            <button type="button" className="guideReplay" data-testid="help-lesson-replay" onClick={() => changeLesson("replay")}>
              Replay
            </button>
          </div>
        </div>

        <nav className="guideDeck" aria-label="Field guide topics">
          <ol>
            {HELP_TOPICS.map((topic, index) => (
              <li key={topic.id} style={{ "--i": index }} data-chapter={topic.id}>
                <a href={`#${topic.id}`}>
                  <img src={`/art/help-strip/${topic.art}.png`} alt="" decoding="async" />
                  <b>{topic.title}</b>
                  <span>{topic.hint}</span>
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </div>
    </section>
  )
}
