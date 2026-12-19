// Keep feedback outside the flick path. One hit and one status can be visible at a time.
export default function ClickFeedbackLayer({ clickFeedbackItems = [] }) {
  const score = clickFeedbackItems.findLast(item => /^(hit|miss|guarded|streakBreak)/.test(item.type))
  const status = clickFeedbackItems.findLast(item => /^(milestone|power|negative)/.test(item.type))
  if (!score && !status) return null

  return (
    <div className="arenaReadout" aria-hidden="true">
      {score && (
        <span className={score.type}>
          {score.detail && <span>{score.detail} </span>}{score.value}
        </span>
      )}
      {status && <span className={status.type}>{status.value}</span>}
    </div>
  )
}
