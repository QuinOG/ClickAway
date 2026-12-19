// Deadline and events use the same elapsed milliseconds. Freeze affects only
// movement; Time Boost extends this deadline exactly as the server replays it.
export function createRoundClock(durationSeconds, maxTimeBufferSeconds, now = Date.now, maxBonusSeconds = Infinity) {
  // Wall time keeps counting through tab suspension and sleep, which the round
  // needs. If the system clock is set back, shift the start by the same amount so
  // elapsed time never decreases: no extra time, and event times stay in order.
  let startedAt = now()
  let lastReading = startedAt
  const baseMs = durationSeconds * 1000
  const limitMs = baseMs + maxBonusSeconds * 1000
  let deadlineMs = baseMs
  const elapsedMs = () => {
    const reading = now()
    if (reading < lastReading) startedAt -= lastReading - reading
    lastReading = reading
    return Math.max(0, reading - startedAt)
  }
  const remainingMs = () => Math.max(0, deadlineMs - elapsedMs())
  return {
    elapsedMs,
    remainingMs,
    secondsLeft: () => Math.ceil(remainingMs() / 1000),
    deadlineMs: () => deadlineMs,
    bonusMs: () => deadlineMs - baseMs,
    atBonusLimit: () => deadlineMs >= limitMs,
    boost: (elapsed = elapsedMs()) => {
      if (elapsed >= deadlineMs) return 0
      const added = Math.max(0, Math.min(2000, limitMs - deadlineMs, elapsed + maxTimeBufferSeconds * 1000 - deadlineMs))
      deadlineMs += added
      return added
    },
  }
}
