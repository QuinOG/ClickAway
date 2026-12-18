import { getDefaultPilotPortraitKey, getPilotPortraitSrc, isPilotPortraitKey } from "../../constants/pilotPortraits.js"

/* A pilot portrait. `portrait` is a picked pilot key; without one the username picks. */
export default function PlayerPortrait({ name = "Player", portrait, size = 48, className = "", title }) {
  const key = isPilotPortraitKey(portrait) ? portrait : getDefaultPilotPortraitKey(name)
  return (
    <img
      className={`playerPortrait ${className}`.trim()}
      src={getPilotPortraitSrc(key)}
      width={size}
      height={size}
      alt={title || ""}
      title={title}
      aria-hidden={title ? undefined : "true"}
      data-pilot-portrait={key}
      decoding="async"
      draggable="false"
    />
  )
}
