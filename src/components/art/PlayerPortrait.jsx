import { getDefaultPilotPortraitKey, getPilotPortraitSrc, isPilotPortraitKey } from "../../constants/pilotPortraits.js"

/* Equipped art takes priority over the default pilot. */
export default function PlayerPortrait({ name = "Player", profileImage, portrait = profileImage?.pilotPortrait, size = 48, className = "", title }) {
  const key = isPilotPortraitKey(portrait) ? portrait : getDefaultPilotPortraitKey(name)
  return (
    <img
      className={`playerPortrait ${className}`.trim()}
      src={profileImage?.imageSrc || getPilotPortraitSrc(key)}
      width={size}
      height={size}
      alt={title || ""}
      title={title}
      aria-hidden={title ? undefined : "true"}
      data-pilot-portrait={profileImage?.imageSrc ? undefined : key}
      decoding="async"
      draggable="false"
    />
  )
}
