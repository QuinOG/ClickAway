import { useState } from "react"

const failedTargetSkinSources = new Set()

function getButtonInlineStyle({ style, labelFontSize, hasImage, skinImageSrc, skinImageScale }) {
  return {
    ...style,
    fontSize: `${labelFontSize}px`,
    backgroundImage: hasImage ? `url(${skinImageSrc})` : undefined,
    backgroundSize: hasImage ? `${skinImageScale}%` : undefined,
  }
}

export default function MovingButton({
  style,
  onClick,
  disabled,
  isGold = false,
  label = "Click",
  labelFontSize,
  skinClass = "skin-default",
  streak = 0,
  skinImageSrc = "",
  skinImageScale = 100,
}) {
  const hasImage = Boolean(skinImageSrc)
  const [failedImageSrc, setFailedImageSrc] = useState(() => (
    failedTargetSkinSources.has(skinImageSrc) ? skinImageSrc : ""
  ))
  const imageFailed = hasImage
    && (failedImageSrc === skinImageSrc || failedTargetSkinSources.has(skinImageSrc))
  const showImage = hasImage && !imageFailed
  const skinClassName = showImage ? "" : skinClass

  return (
    <button
      data-charge={showImage && !isGold && skinClass === "skin-mastery" ? (streak >= 10 ? 10 : streak >= 5 ? 5 : 0) : undefined}
      className={`bigCircleButton ${skinClassName} ${isGold ? "isGoldTarget" : ""} ${showImage ? "hasImage" : ""} ${imageFailed ? "imageFallback" : ""}`}
      style={getButtonInlineStyle({
        style,
        labelFontSize,
        hasImage: showImage,
        skinImageSrc,
        skinImageScale,
      })}
      onClick={onClick}
      disabled={disabled}
      // Out of the tab order: Space/Enter can't aim, so the target is pointer only.
      tabIndex={-1}
      aria-label={isGold ? "Gold target" : "Precision target"}
    >
      {showImage ? (
        <img
          className="targetSkinProbe"
          src={skinImageSrc}
          alt=""
          width="512"
          height="512"
          decoding="async"
          onError={() => {
            failedTargetSkinSources.add(skinImageSrc)
            setFailedImageSrc(skinImageSrc)
          }}
        />
      ) : null}
      <span className="uiVisuallyHidden">{label}</span>
    </button>
  )
}
