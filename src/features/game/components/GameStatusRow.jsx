export default function GameStatusRow({ streak, comboMultiplier, comboStep = 5, bestStreak }) {
  const step = Math.max(1, Number(comboStep) || 5)
  const intoStep = streak % step
  const hitsToNext = step - intoStep
  const milestoneAnnouncement = streak > 0 && streak % 5 === 0
    ? `${streak} hit streak, combo times ${comboMultiplier}`
    : ""

  return (
    <div className="gameStatusRow" aria-label={`Streak ${streak}, combo times ${comboMultiplier}, best streak ${bestStreak}`}>
      <div className="clubhouseChain">
        <span key={streak} className="hudStreakValue">{streak}</span>
        <small className="hudStreakLabel">Streak</small>
        <span className="clubhousePips" aria-hidden="true">
          {Array.from({ length: step }, (_, index) => (
            <i key={index} className={index < intoStep ? "isLit" : ""} />
          ))}
        </span>
        <span className="uiVisuallyHidden">{hitsToNext} hits to combo times {comboMultiplier + 1}</span>
      </div>
      <strong key={comboMultiplier} className="clubhouseMultiplier">{"\u00d7"}{comboMultiplier}</strong>
      <span className="uiVisuallyHidden" role="status" aria-live="polite" aria-atomic="true">
        {milestoneAnnouncement}
      </span>
    </div>
  )
}
