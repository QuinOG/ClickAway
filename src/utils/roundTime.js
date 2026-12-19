const seconds = ms => Number((ms / 1000).toFixed(2)) + "s"

export function formatRoundTime({ durationMs, bonusMs }, baseSeconds) {
  if (durationMs == null) return ""
  const total = seconds(durationMs)
  if (!bonusMs) return total
  const base = baseSeconds != null && baseSeconds * 1000 + bonusMs === durationMs
    ? baseSeconds + "s base + " : "+"
  return total + " (" + base + seconds(bonusMs) + " earned)"
}
