// Decorative pieces of the replay stage. Each one draws a stat the page also
// states as text, so all of them stay hidden from assistive technology.
const BURST_POINTS = Array.from({ length: 36 }, (_, i) => {
  const radius = i % 2 ? 37 + (i % 3) * 2 : 50 - (i % 4)
  const angle = (i / 36) * Math.PI * 2
  return `${(50 + Math.cos(angle) * radius).toFixed(1)},${(50 + Math.sin(angle) * radius).toFixed(1)}`
}).join(" ")

export function ScoreBurst() {
  return (
    <svg className="historyHub-burst" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={BURST_POINTS} />
    </svg>
  )
}

const MAX_PIPS = 40

export function AccuracyDial({ hits = 0, misses = 0 }) {
  const total = hits + misses
  const pipCount = Math.min(total, MAX_PIPS)
  const hitPips = total ? Math.round((hits / total) * pipCount) : 0
  return (
    <svg className="historyHub-dial" viewBox="0 0 200 200" aria-hidden="true">
      <circle className="dialInk" cx="100" cy="100" r="98" />
      <circle className="dialRim" cx="100" cy="100" r="92" />
      <circle className="dialOuter" cx="100" cy="100" r="72" />
      <circle className="dialPale" cx="100" cy="100" r="58" />
      <circle className="dialCore" cx="100" cy="100" r="45" />
      {Array.from({ length: pipCount }, (_, i) => (
        <g key={i} transform={`rotate(${(i / pipCount) * 360} 100 100)`}>
          <circle className={i < hitPips ? "dialPip isHit" : "dialPip"} style={{ "--i": i }} cx="100" cy="18" r={Math.min(6.5, 230 / pipCount)} />
        </g>
      ))}
    </svg>
  )
}

const MAX_LINKS = 9

export function StreakChain({ streak = 0 }) {
  return (
    <span className="historyHub-chain" aria-hidden="true">
      {Array.from({ length: Math.min(streak, MAX_LINKS) }, (_, i) => <i key={i} style={{ "--i": i }} />)}
    </span>
  )
}
