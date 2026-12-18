import { useRef, useState } from "react"
import "../styles/components/settings-ink.css"

import { DEFAULT_FEEDBACK_PREFERENCES } from "../app/feedbackPreferences.js"
import { useFeedbackPreferences } from "../app/useFeedbackPreferences.js"
import { FEEDBACK_EVENTS } from "../constants/feedbackEvents.js"
import { Modal } from "./ui/index.js"

const TABS = [
  { id: "audio", label: "Audio" },
  { id: "arena", label: "Arena feedback" },
]

const INTENSITY_OPTIONS = [
  { value: "reduced", label: "Reduced", bars: "M4 20V14" },
  { value: "standard", label: "Standard", bars: "M4 20V14M12 20V9" },
  { value: "high", label: "High", bars: "M4 20V14M12 20V9M20 20V4" },
]

const INTENSITY_LEVEL = { reduced: 1, standard: 2, high: 3 }

const ICON_PATHS = {
  mute: "M2 9h4l5-5v16l-5-5H2z M16 9l6 6m0-6-6 6",
  motion: "M2 5h10M1 9h6M4 13h5M9 18h5 M19 5a6 6 0 1 0 3 9 M15 7l5 5m0-5-5 5",
  shake: "M6 6h12v12H6z M3 4l-2 8 2 8M21 4l2 8-2 8",
  celebration: "M3 21l4-13 9 9z M11 4l1-2m5 6 4-4m-2 9 3-1 M7 9q8 1 9 8 M16 2v2m4 4h2",
  vibration: "M8 3h8v18H8z M5 7v10M2 9v6M19 7v10M22 9v6M11 18h2",
}

const PARTICLE_COLORS = ["#fff8dc", "#ff58ac", "#cbff14", "#8efffa"]
const PARTICLE_RADII = [10, 11.4, 12.8, 14.2]
const PARTICLES = Array.from({ length: 18 }, (_, index) => ({
  angle: index * 20,
  radius: PARTICLE_RADII[index % 4],
  color: PARTICLE_COLORS[index % 4],
}))

function arePreferencesEqual(left, right) {
  return JSON.stringify(left) === JSON.stringify(right)
}

function LineIcon({ path, className = "settingsInkIcon" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={path} />
    </svg>
  )
}

function playAnimation(element, keyframes, options) {
  if (!element || typeof element.animate !== "function") return
  element.animate(keyframes, options)
}

function RangeSetting({ id, label, value, disabled, onChange }) {
  const percentValue = Math.round(value * 100)

  return (
    <label className="settingsInkSlider" htmlFor={id}>
      <span className="settingsInkSliderHeading">
        <span>{label}</span>
        <output htmlFor={id}>{percentValue}%</output>
      </span>
      <input
        id={id}
        type="range"
        min="0"
        max="100"
        step="5"
        value={percentValue}
        style={{ "--settings-ink-fill": `${percentValue}%` }}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value) / 100)}
      />
    </label>
  )
}

function ToggleSetting({ id, icon, label, note, checked, disabled = false, onChange }) {
  const noteId = note ? `${id}-note` : undefined

  return (
    <label className="settingsInkToggle" htmlFor={id}>
      <LineIcon path={ICON_PATHS[icon]} />
      <span className="settingsInkToggleText">
        <span>{label}</span>
        {note ? <small id={noteId} aria-hidden="true">{note}</small> : null}
      </span>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-describedby={noteId}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  )
}

function SettingsTabs({ activeTab, onChange, tabRefs, selectedTabRef }) {
  function handleKeyDown(event, index) {
    const lastIndex = TABS.length - 1
    let nextIndex = null
    if (event.key === "ArrowRight") nextIndex = index === lastIndex ? 0 : index + 1
    else if (event.key === "ArrowLeft") nextIndex = index === 0 ? lastIndex : index - 1
    else if (event.key === "Home") nextIndex = 0
    else if (event.key === "End") nextIndex = lastIndex
    if (nextIndex === null) return
    event.preventDefault()
    onChange(TABS[nextIndex].id)
    tabRefs.current[nextIndex]?.focus()
  }

  return (
    <div className="settingsInkTabs" role="tablist" aria-label="Settings sections">
      {TABS.map((tab, index) => {
        const selected = tab.id === activeTab
        return (
          <button
            key={tab.id}
            ref={(element) => {
              tabRefs.current[index] = element
              if (selected && element) selectedTabRef.current = element
            }}
            type="button"
            role="tab"
            id={`settings-ink-tab-${tab.id}`}
            aria-controls={`settings-ink-panel-${tab.id}`}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            className="settingsInkTab"
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            {tab.label}
          </button>
        )
      })}
    </div>
  )
}

function ArenaReplay({ draft, isMotionReduced, onReplay }) {
  const stageRef = useRef(null)
  const effectsOn = draft.flashes && !isMotionReduced

  function handleReplay() {
    onReplay()
    const stage = stageRef.current
    if (!stage) return
    const ball = stage.querySelector(".settingsInkBall")

    if (isMotionReduced) {
      playAnimation(ball, [{ opacity: 0.35 }, { opacity: 1 }], { duration: 220, easing: "ease-out" })
      return
    }

    const level = INTENSITY_LEVEL[draft.feedbackIntensity] || 2
    playAnimation(ball, [
      { transform: "scale(.6)" },
      { transform: `scale(${1 + level * 0.14})` },
      { transform: "scale(1)" },
    ], 350)

    if (draft.screenShake) {
      playAnimation(stage.querySelector(".settingsInkArt"), [
        { translate: "0" },
        { translate: `${level}% 0` },
        { translate: "0" },
      ], 160)
    }

    if (!effectsOn) return
    stage.querySelectorAll(".settingsInkParticle").forEach((particle, index) => {
      const travel = level * 1.8
      playAnimation(particle, [
        { translate: "0 0", opacity: 0 },
        { opacity: 1, offset: 0.25 },
        {
          translate: `${Math.cos(index * Math.PI / 9) * travel}cqw ${Math.sin(index * Math.PI / 9) * travel}cqw`,
          opacity: 0,
        },
      ], 480)
    })
    playAnimation(stage.querySelector(".settingsInkHit"), [
      { opacity: 0, scale: 0.3 },
      { opacity: 1, scale: 1.25 },
      { scale: 1 },
    ], 390)
    playAnimation(stage.querySelector(".settingsInkCallout"), [
      { opacity: 0, scale: 0.5 },
      { opacity: 1, scale: 1.3 },
      { scale: 1 },
    ], 440)
  }

  return (
    <div
      ref={stageRef}
      className="settingsInkStage"
      data-effects={effectsOn ? "on" : "off"}
      data-intensity={draft.feedbackIntensity}
      data-motion={isMotionReduced ? "reduced" : "full"}
    >
      <div className="settingsInkArt" aria-hidden="true" />
      <div className="settingsInkBurst" aria-hidden="true" />
      {PARTICLES.map((particle) => (
        <i
          key={particle.angle}
          className="settingsInkParticle"
          aria-hidden="true"
          style={{
            "--settings-ink-angle": `${particle.angle}deg`,
            "--settings-ink-radius": particle.radius,
            "--settings-ink-color": particle.color,
          }}
        />
      ))}
      <div className="settingsInkHit" aria-hidden="true" />
      <strong className="settingsInkCallout" aria-hidden="true">Perfect!</strong>
      <div className="settingsInkBall" aria-hidden="true" />
      <button type="button" className="settingsInkTest settingsInkReplay" onClick={handleReplay}>
        <span aria-hidden="true">▶</span>
        Replay hit
      </button>
    </div>
  )
}

function FeedbackSettingsForm({ onRequestClose, initialTabRef }) {
  const {
    preferences,
    systemReducedMotion,
    setPreferences,
    saveState,
    feedbackStatus: status,
    unlockFeedback,
    emitFeedback,
    previewFeedback,
  } = useFeedbackPreferences()
  const [draft, setDraft] = useState(preferences)
  const [activeTab, setActiveTab] = useState("arena")
  const [testMessage, setTestMessage] = useState("")
  const tabRefs = useRef([])
  const isDirty = !arePreferencesEqual(draft, preferences)
  const isMotionReduced = draft.reduceMotion || systemReducedMotion
  const motionSource = systemReducedMotion && !draft.reduceMotion
    ? "Your system setting"
    : "Reduced motion"

  let statusState = "saved"
  let statusText = "Preferences are saved."
  if (testMessage) {
    statusState = "note"
    statusText = testMessage
  } else if (isDirty) {
    statusState = "dirty"
    statusText = "Unsaved changes"
  } else if (saveState === "error") {
    statusState = "error"
    statusText = "Could not save preferences."
  }

  function updateDraft(key, value) {
    setDraft((currentDraft) => ({ ...currentDraft, [key]: value }))
    setTestMessage("")
  }

  async function playPreview(eventName, scopeId) {
    const unlocked = await unlockFeedback()
    const result = previewFeedback(eventName, {
      eventId: `${scopeId}-${Date.now()}`,
      scope: "settings",
    }, draft)
    return { unlocked, played: Boolean(result?.played) }
  }

  async function handleTestCue() {
    const { unlocked, played } = await playPreview(FEEDBACK_EVENTS.TEST, "settings-test")
    if (draft.muted) setTestMessage("Sound is muted.")
    else if (!unlocked) setTestMessage("Audio is unavailable in this browser.")
    else if (played) setTestMessage("Test cue played.")
    else setTestMessage("The test cue could not play.")
  }

  function handleReplay() {
    if (draft.muted) return
    void playPreview(FEEDBACK_EVENTS.HIT, "settings-replay")
  }

  function handleApply() {
    setPreferences(draft)
    emitFeedback(FEEDBACK_EVENTS.ACTION_CONFIRM, {
      eventId: `settings-save-${Date.now()}`,
      scope: "settings",
    })
    setTestMessage("")
  }

  function handleResetDraft() {
    setDraft({ ...DEFAULT_FEEDBACK_PREFERENCES })
    setTestMessage("Defaults are ready to apply.")
  }

  function handleCancel() {
    setDraft(preferences)
    setTestMessage("")
    onRequestClose()
  }

  return (
    <form
      className="settingsInk"
      onSubmit={(event) => {
        event.preventDefault()
        handleApply()
      }}
    >
      <div className="settingsInkHeader">
        <h2 className="settingsInkTitle">Settings</h2>
        <SettingsTabs
          activeTab={activeTab}
          onChange={setActiveTab}
          tabRefs={tabRefs}
          selectedTabRef={initialTabRef}
        />
      </div>

      <div className="settingsInkCols">
        <div className="settingsInkControls">
          <div
            role="tabpanel"
            id="settings-ink-panel-audio"
            aria-labelledby="settings-ink-tab-audio"
            className="settingsInkPane"
            hidden={activeTab !== "audio"}
          >
            <ToggleSetting
              id="feedback-muted"
              icon="mute"
              label="Mute all sound"
              checked={draft.muted}
              onChange={(checked) => updateDraft("muted", checked)}
            />
            <RangeSetting
              id="feedback-master-volume"
              label="Master volume"
              value={draft.masterVolume}
              disabled={draft.muted}
              onChange={(value) => updateDraft("masterVolume", value)}
            />
            <RangeSetting
              id="feedback-sfx-volume"
              label="Effect volume"
              value={draft.sfxVolume}
              disabled={draft.muted}
              onChange={(value) => updateDraft("sfxVolume", value)}
            />
            <div className="settingsInkLine">
              <button type="button" className="settingsInkTest" onClick={handleTestCue}>
                <span aria-hidden="true">▶</span>
                Test cue
              </button>
              {status.audio === "unavailable" && !draft.muted ? (
                <span className="settingsInkLineNote">Audio is unavailable in this browser.</span>
              ) : null}
            </div>
          </div>

          <div
            role="tabpanel"
            id="settings-ink-panel-arena"
            aria-labelledby="settings-ink-tab-arena"
            className="settingsInkPane"
            hidden={activeTab !== "arena"}
          >
            <h3 className="settingsInkHeading" id="settings-ink-intensity">Feedback intensity</h3>
            <div className="settingsInkGroup" role="radiogroup" aria-labelledby="settings-ink-intensity">
              {INTENSITY_OPTIONS.map((option) => (
                <label key={option.value} className="settingsInkChoice">
                  <input
                    type="radio"
                    name="feedback-intensity"
                    value={option.value}
                    checked={draft.feedbackIntensity === option.value}
                    onChange={() => updateDraft("feedbackIntensity", option.value)}
                  />
                  <LineIcon path={option.bars} className="settingsInkBars" />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
            <ToggleSetting
              id="feedback-reduce-motion"
              icon="motion"
              label="Reduce motion"
              checked={draft.reduceMotion}
              onChange={(checked) => updateDraft("reduceMotion", checked)}
            />
            <ToggleSetting
              id="feedback-screen-shake"
              icon="shake"
              label="Screen shake"
              note={isMotionReduced ? `${motionSource} disables screen shake.` : null}
              checked={draft.screenShake}
              disabled={isMotionReduced}
              onChange={(checked) => updateDraft("screenShake", checked)}
            />
            <ToggleSetting
              id="feedback-flashes"
              icon="celebration"
              label="Celebration effects"
              note={isMotionReduced ? `${motionSource} disables celebration effects.` : null}
              checked={draft.flashes}
              disabled={isMotionReduced}
              onChange={(checked) => updateDraft("flashes", checked)}
            />
            <ToggleSetting
              id="feedback-haptics"
              icon="vibration"
              label="Touch vibration"
              note={status.hapticsAvailable ? null : "Vibration is not available in this browser."}
              checked={draft.haptics}
              disabled={!status.hapticsAvailable}
              onChange={(checked) => updateDraft("haptics", checked)}
            />
          </div>
        </div>

        <ArenaReplay draft={draft} isMotionReduced={isMotionReduced} onReplay={handleReplay} />
      </div>

      <div className="settingsInkFooter">
        <button type="button" className="settingsInkReset" onClick={handleResetDraft}>
          Reset defaults
        </button>
        <span className="settingsInkStatus" data-state={statusState} aria-live="polite">
          {statusText}
        </span>
        <button type="button" className="settingsInkCancel" onClick={handleCancel}>
          Cancel
        </button>
        <button
          type="submit"
          className="settingsInkApply"
          disabled={!isDirty && saveState !== "error"}
        >
          Apply
        </button>
      </div>
    </form>
  )
}

export default function FeedbackSettingsSheet({
  open,
  onOpenChange,
  triggerRef,
}) {
  const initialTabRef = useRef(null)

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      triggerRef={triggerRef}
      initialFocusRef={initialTabRef}
      aria-label="Feedback settings"
      closeLabel="Close settings"
      size="full"
      mobilePresentation="sheet"
      surfaceClassName="settingsInkSheet"
    >
      {open ? (
        <FeedbackSettingsForm
          onRequestClose={() => onOpenChange(false)}
          initialTabRef={initialTabRef}
        />
      ) : null}
    </Modal>
  )
}
