import { useEffect } from "react"
import { hasOpenOverlayDialog } from "../useOverlayDismiss.js"

export default function ArmoryWalkthroughOverlay({
  step = null,
  stepIndex = 0,
  stepCount = 0,
  spotlightRect = null,
  selectedModeLabel = "",
  isManual = false,
  onSkip,
  onBack,
  onNext,
  onKeepCurrentName,
  onGoToReady,
  onRunRange,
}) {
  const isOpen = Boolean(step)
  useEffect(() => {
    if (!isOpen) return undefined
    const handleKeyDown = (event) => {
      if (event.defaultPrevented || event.key !== "Escape" || hasOpenOverlayDialog()) return
      event.preventDefault()
      onSkip?.()
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [isOpen, onSkip])

  if (!step) return null

  const dismissLabel = isManual ? "Close" : "Skip"
  const note = step.id === "range" && selectedModeLabel
    ? `${step.note} This test run uses ${selectedModeLabel}.`
    : step.note

  // On wide screens the card sits on the side away from what the step points
  // at, so it never covers the parts the player is asked to choose.
  const isTargetOnRight = Boolean(spotlightRect?.shellWidth)
    && spotlightRect.left + spotlightRect.width / 2 > spotlightRect.shellWidth / 2

  return (
    <div className="armoryWalkthroughOverlay" role="dialog" aria-modal="true" aria-labelledby="armory-walkthrough-title">
      {spotlightRect ? (
        <>
          <div className="armoryWalkthroughBlocker" style={{ inset: `0 0 calc(100% - ${spotlightRect.top}px) 0` }} />
          <div className="armoryWalkthroughBlocker" style={{ left: 0, top: spotlightRect.top, width: spotlightRect.left, height: spotlightRect.height }} />
          <div className="armoryWalkthroughBlocker" style={{ left: spotlightRect.right, top: spotlightRect.top, right: 0, height: spotlightRect.height }} />
          <div className="armoryWalkthroughBlocker" style={{ inset: `${spotlightRect.bottom}px 0 0 0` }} />
          <div
            className="armoryWalkthroughSpotlight"
            style={{ left: spotlightRect.left, top: spotlightRect.top, width: spotlightRect.width, height: spotlightRect.height }}
            aria-hidden="true"
          />
        </>
      ) : (
        <div className="armoryWalkthroughBlocker armoryWalkthroughBlockerFull" />
      )}

      <section className={`armoryWalkthroughPanel ${spotlightRect ? "" : "isCentered"} ${isTargetOnRight ? "isLeft" : ""}`.trim()}>
        <div className="armoryWalkthroughPanelHeader">
          <p className="armoryWalkthroughEyebrow">Walkthrough {stepIndex + 1} / {stepCount}</p>
          <button type="button" className="armoryWalkthroughDismiss" onClick={onSkip}>
            {dismissLabel}
          </button>
          {stepCount > 1 ? (
            <div className="armoryWalkthroughProgress" aria-hidden="true">
              {Array.from({ length: stepCount }, (_, index) => (
                <i key={index} className={index <= stepIndex ? "isDone" : ""} />
              ))}
            </div>
          ) : null}
        </div>

        <div className="armoryWalkthroughCopy">
          <h2 id="armory-walkthrough-title" className="armoryWalkthroughTitle">{step.title}</h2>
          <p className="armoryWalkthroughLead">{step.instruction}</p>
          {note ? <p className="armoryWalkthroughNote">{note}</p> : null}
        </div>

        <div className="armoryWalkthroughActions">
          {step.id === "welcome" ? <button type="button" className="primaryButton" onClick={onNext}>Start Walkthrough</button> : null}
          {step.id === "machine" ? (
            <>
              <button type="button" className="secondaryButton" onClick={onBack}>Back</button>
              <button type="button" className="primaryButton" onClick={onKeepCurrentName}>Continue</button>
            </>
          ) : null}
          {(step.id === "module" || step.id === "rack") ? (
            <>
              <button type="button" className="secondaryButton" onClick={onBack}>Back</button>
              <button type="button" className="primaryButton" onClick={onNext}>Continue</button>
            </>
          ) : null}
          {step.id === "range" ? (
            <>
              <button type="button" className="secondaryButton" onClick={onBack}>Back</button>
              <button type="button" className="secondaryButton" onClick={onRunRange}>Run the Range</button>
              <button type="button" className="primaryButton" onClick={onGoToReady}>Go to Play</button>
            </>
          ) : null}
        </div>
      </section>
    </div>
  )
}
