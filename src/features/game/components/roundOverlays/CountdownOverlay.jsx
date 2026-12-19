import { getDifficultyById } from "../../../../constants/gameModesConfig.js"
import { usePrefersReducedMotion } from "./gameRoundOverlayMotionHooks.js"

import "./hotStreakCountdown.css"

export function CountdownOverlay({
  isGuest = false,
  countdownValue,
  modeId = "normal",
  modeLabel = "Casual",
  durationSeconds = getDifficultyById(modeId).durationSeconds,
  isTimedRound = getDifficultyById(modeId).isTimedRound,
  loadoutName = "Loadout",
  startStatus = "countdown",
  startError = "",
  isGoCue = false,
  onRetry,
  onCancel,
}) {
  const prefersReducedMotion = usePrefersReducedMotion()
  const isWaiting = startStatus === "requesting"
  const isError = startStatus === "error"
  const spokenCue = isWaiting
    ? `Securing ${modeLabel} round`
    : isError
      ? `${modeLabel} round could not be secured`
      : isGoCue
        ? "Go"
        : String(countdownValue)

  return (
    <div
      className={`roundEntranceOverlay hotCountdown roundEntrance-${modeId} ${isGoCue ? "isGo" : ""}`}
      data-reduced={prefersReducedMotion}
      onClick={(event) => event.stopPropagation()}
    >
      <span className="uiVisuallyHidden" role="status" aria-live="polite" aria-atomic="true">
        {spokenCue}
      </span>

      {isWaiting || isError ? (
        <div className={`roundTokenStatus ${isError ? "isError" : ""}`} role={isError ? "alert" : undefined}>
          <span className="roundTokenStatusKicker">{modeLabel} {isGuest ? "round" : "authorization"}</span>
          <strong>{isGuest ? (isWaiting ? "Get ready" : "Couldn’t start") : (isWaiting ? "Securing your round" : "Round not secured")}</strong>
          <p>{isWaiting
            ? isGuest ? "Opening the arena…" : "Waiting for a server token. The countdown starts only when the round is verified."
            : (startError || "The server did not issue a round token.")}</p>
          {isWaiting ? <span className="roundTokenProgress" aria-hidden="true" /> : null}
          <div className="roundTokenActions">
            {isError ? <button type="button" onClick={onRetry}>Retry</button> : null}
            <button type="button" className="isQuiet" onClick={onCancel}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className="hotCue" aria-hidden="true">
          <div className="hotCueBand" />
          <div className="hotCueTag">
            <img alt="" src={`/art/icons/${getDifficultyById(modeId).label.toLowerCase()}.png`} />
            <span>{modeLabel} arena</span> / {isTimedRound ? `${durationSeconds} sec` : "Untimed"}
          </div>
          <strong key={isGoCue ? "go" : countdownValue} className="hotCueDigit">
            {isGoCue ? "GO" : countdownValue}
          </strong>
          <span className="roundCountdownPips">
            {[3, 2, 1].map((step) => (
              <i key={step} className={isGoCue || countdownValue <= step ? "isLit" : ""} />
            ))}
          </span>
          <span className="hotCueHint">{isGoCue ? "Target live" : isGuest ? "Hit it again each time it moves" : "Center your aim"}</span>
          <small>Input locked &middot; <span>{loadoutName}</span></small>
        </div>
      )}
    </div>
  )
}
