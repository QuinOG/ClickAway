import { useLayoutEffect, useRef } from "react"
import { isPointOnButtonForHit } from "../../../game/engine/roundGeometry.js"
import { mapPlayfieldClick, measurePlayfield } from "../../../game/engine/roundPlayfield.js"
import MovingButton from "../../../components/MovingButton.jsx"
import ArenaWorldArt from "../../../components/art/ArenaWorldArt.jsx"
import ClickFeedbackLayer from "./ClickFeedbackLayer.jsx"
import "./arena-focus.css"

export default function GameArena({
  arenaRef,
  logicalDimensions = null,
  bottomReserve = 0,
  arenaThemeClass,
  onArenaClick,
  buttonStyle,
  targetGeometry,
  isGold = false,
  onButtonClick,
  isButtonDisabled,
  buttonLabel,
  buttonLabelFontSize,
  streak = 0,
  buttonSkinClass,
  buttonSkinImageSrc,
  buttonSkinImageScale,
  clickFeedbackItems,
  targetSpawnSequence = 0,
  isTargetVisible = true,
  roundOverlay = null,
  finalSeconds = null,
  activeEffect = null,
}) {
  const playfieldRef = useRef(null)
  // A press moves the target before release, so its synthetic click can land
  // on the arena. Use exactly one input path for both hits and misses.
  const usePointer = typeof window !== "undefined" && "PointerEvent" in window
  const handlePress = (event) => {
    if (event.button !== 0 || event.isPrimary === false || isButtonDisabled || !isTargetVisible) return
    const button = event.target.closest("button")
    if (button?.classList.contains("bigCircleButton")) {
      // Browsers can retarget a nearby touch to the button. Check the same
      // logical coordinates the replay validator will receive before scoring.
      if (event.pointerType === "touch" && targetGeometry) {
        const point = mapPlayfieldClick(event, arenaRef.current, logicalDimensions, bottomReserve)
        if (point && !isPointOnButtonForHit(point.x, point.y, targetGeometry.position, targetGeometry.buttonSize)) {
          onArenaClick?.(event)
          return
        }
      }
      onButtonClick?.(event)
    }
    else if (!button && !event.target.closest("a, input, [role=dialog]")) onArenaClick?.(event)
  }
  useLayoutEffect(() => {
    if (!logicalDimensions || !arenaRef.current || !playfieldRef.current) return undefined
    const arena = arenaRef.current
    const syncScale = () => {
      const display = measurePlayfield(arena, bottomReserve)
      playfieldRef.current.style.transform = `scale(${display.width / logicalDimensions.arenaWidth}, ${display.height / logicalDimensions.arenaHeight})`
    }
    syncScale()
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(syncScale)
    observer?.observe(arena)
    window.addEventListener("resize", syncScale)
    return () => {
      observer?.disconnect()
      window.removeEventListener("resize", syncScale)
    }
  }, [arenaRef, bottomReserve, logicalDimensions])
  const isFinalSeconds = finalSeconds !== null
  return (
    <div
      className={`arena ${arenaThemeClass} ${isFinalSeconds ? `isFinalSeconds${finalSeconds <= 3 ? " isFinalDanger" : ""}` : ""} ${activeEffect ? `hasActiveEffect effect-${activeEffect}` : ""}`}
      ref={arenaRef}
      onPointerDown={usePointer ? handlePress : undefined}
      onClick={usePointer ? undefined : onArenaClick}
    >
      <div className="arenaStage" aria-hidden="true">
        <ArenaWorldArt />
        <span className="arenaFloor" />
        <span className="arenaHeatGlow" />
        <span className="arenaGameplayBackdrop" />
        {isFinalSeconds ? (
          <span key={`final-${finalSeconds}`} className="arenaFinalCount">{finalSeconds}</span>
        ) : null}
        <span className="arenaCorner isTL" />
        <span className="arenaCorner isTR" />
        <span className="arenaCorner isBL" />
        <span className="arenaCorner isBR" />
      </div>
      <ClickFeedbackLayer clickFeedbackItems={clickFeedbackItems} />
      <div ref={playfieldRef} style={logicalDimensions ? {
        position: "absolute", left: 0, top: 0,
        width: logicalDimensions.arenaWidth, height: logicalDimensions.arenaHeight,
        transformOrigin: "top left", pointerEvents: "none",
      } : { display: "contents" }}>
        {isTargetVisible ? (
          <MovingButton
            key={`target-spawn-${targetSpawnSequence}`}
            style={{ ...buttonStyle, pointerEvents: "auto" }}
            onClick={usePointer ? undefined : onButtonClick}
            disabled={isButtonDisabled}
            isGold={isGold}
            label={buttonLabel}
            labelFontSize={buttonLabelFontSize}
            skinClass={buttonSkinClass}
            streak={streak}
            skinImageSrc={buttonSkinImageSrc}
            skinImageScale={buttonSkinImageScale}
          />
        ) : null}

      </div>
      {roundOverlay}
    </div>
  )
}
