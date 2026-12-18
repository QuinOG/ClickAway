import { motion as Motion, useReducedMotion } from "motion/react"

export default function ProgressBar({
  percent = 0,
  isUnlocked = false,
  isUnavailable = false,
  progressText = "",
  percentText = "",
  label = "Achievement progress",
  tone = "cyan",
}) {
  const reducedMotion = useReducedMotion()
  const showUnavailable = isUnavailable && !isUnlocked
  const numeric = Number(percent)
  const value = showUnavailable ? 0 : isUnlocked ? 100 : Math.max(0, Math.min(100, Number.isFinite(numeric) ? numeric : 0))
  const valueText = showUnavailable ? "N/A" : percentText || `${Math.floor(value)}%`
  const resolvedTone = showUnavailable ? "muted" : isUnlocked ? "lime" : tone

  return (
    <div
      className={`achievementProgress tone-${resolvedTone} ${showUnavailable ? "isUnavailable" : ""} ${isUnlocked ? "isUnlocked" : ""}`.trim()}
      data-progress-tone={resolvedTone}
    >
      <div className="achievementProgressMeta">
        {progressText ? <span className="achievementProgressText">{progressText}</span> : <span />}
        <strong className="achievementProgressValue" aria-hidden="true">{valueText}</strong>
      </div>
      <div
        className="achievementProgressTrack"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        aria-valuetext={[progressText, valueText].filter(Boolean).join(", ")}
      >
        <Motion.span
          className="achievementProgressFill"
          initial={reducedMotion ? false : { scaleX: 0 }}
          animate={{ scaleX: value / 100 }}
          transition={{ duration: reducedMotion ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
    </div>
  )
}
