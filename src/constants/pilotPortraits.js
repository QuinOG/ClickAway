// The five illustrated pilots behind the free "Pilot Portrait" profile image.
// Keep the catalog order stable for the picker and stored pilot keys.
export const PILOT_PORTRAIT_KEYS = ["helmet", "goggles", "hood", "knight", "headset"]

// Demo rivals keep fixed pilots.
const RIVAL_PILOT_INDEX = { nova: 0, orbit: 1, kestrel: 2, prism: 3, vector: 4 }

export function isPilotPortraitKey(key) {
  return typeof key === "string" && PILOT_PORTRAIT_KEYS.includes(key)
}

/** The default pilot when the player has not picked one. */
export function getDefaultPilotPortraitKey(name) {
  const normalizedName = String(name).toLowerCase()
  if (Object.hasOwn(RIVAL_PILOT_INDEX, normalizedName)) {
    return PILOT_PORTRAIT_KEYS[RIVAL_PILOT_INDEX[normalizedName]]
  }
  return "knight"
}

export function getPilotPortraitSrc(key) {
  return `/art/portraits/${key}.png`
}
