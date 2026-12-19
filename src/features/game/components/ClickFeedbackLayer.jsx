// Only the latest hit can leave a spark. Keep text outside the flick path.
export default function ClickFeedbackLayer({ clickFeedbackItems = [] }) {
  const score = clickFeedbackItems.findLast(item => /^(hit|miss|guarded|streakBreak)/.test(item.type))
  const status = clickFeedbackItems.findLast(item => /^(milestone|power|negative)/.test(item.type))
  if (!score && !status) return null

  const showImpact = score?.type.startsWith("hit") && Number.isFinite(score.x) && Number.isFinite(score.y)
  return <>
    {showImpact && (
      <svg viewBox="0 0 48 48" key={score.id} className={"arenaImpact " + score.type} aria-hidden="true"
        style={{ left: score.x, top: score.y }}>
        <path fill="currentColor" d="M0 3 14 10 18 18 10 14Z M48 3 38 14 30 18 34 10Z M0 45 10 34 18 30 14 38Z M48 45 34 38 30 30 38 34Z" />
      </svg>
    )}
    <div className="arenaReadout" aria-hidden="true">
      {score && (
        <span key={score.id} className={score.type}>
          {score.detail && <span>{score.detail} </span>}{score.value}
        </span>
      )}
      {status && <span className={status.type}>{status.value}</span>}
    </div>
  </>
}
