import { CoinIcon, GemIcon } from "../../../../components/art/GameIcons.jsx"

function areDailyGoalsExpired(dailyGoals, nowMs) {
  const resetsAtMs = Date.parse(dailyGoals?.resetsAt)
  return Number.isFinite(resetsAtMs) && nowMs >= resetsAtMs
}

function formatResetsIn(resetsAt, nowMs) {
  const remainingMs = Date.parse(resetsAt) - nowMs
  // Outside one day the clock disagrees with the server's; say nothing rather than something wrong.
  if (!(remainingMs > 0) || remainingMs > 86400000) return ""
  const hours = Math.floor(remainingMs / 3600000)
  return hours >= 1 ? `New goals in ${hours}h` : `New goals in ${Math.max(1, Math.ceil(remainingMs / 60000))}m`
}

// Today's three goals with their progress, as of the last progress read (every
// round save brings a fresh copy). Once their day has ended they're replaced by
// a note until the next save brings the new day's goals.
export function DailyGoals({ dailyGoals, nowMs, isPracticeSelected, dailyBonusAvailable }) {
  if (!dailyGoals?.goals?.length) return null
  if (areDailyGoalsExpired(dailyGoals, nowMs)) {
    return (
      <section className="lobbyDailyGoals" aria-label="Daily goals">
        <header className="lobbyDailyGoalsHeader"><span>Daily goals</span></header>
        <p className="lobbyDailyGoalsNote">New goals are ready. They'll show after your next round.</p>
        {dailyBonusAvailable ? <p className="lobbyDailyGoalsNote isBonus">Your first Casual or Ranked round today earns 2× XP.</p> : null}
      </section>
    )
  }
  const resetsIn = dailyGoals.resetsAt ? formatResetsIn(dailyGoals.resetsAt, nowMs) : ""
  const doneCount = dailyGoals.goals.filter((goal) => goal.isComplete).length
  const note = isPracticeSelected
    ? "Practice rounds don't count toward goals."
    : dailyBonusAvailable ? "Your first Casual or Ranked round today earns 2× XP." : ""

  return (
    <section className="lobbyDailyGoals" aria-label="Daily goals">
      <header className="lobbyDailyGoalsHeader">
        <span>Daily goals · {doneCount}/{dailyGoals.goals.length}</span>
        <small>{resetsIn}</small>
      </header>
      <ul>
        {dailyGoals.goals.map((goal) => (
          <li key={goal.id} className={goal.isComplete ? "isComplete" : ""}>
            <span className="lobbyDailyGoalMark" aria-hidden="true">{goal.isComplete ? "✓" : ""}</span>
            <span className="lobbyDailyGoalLabel">
              {goal.label}
              <span className="uiVisuallyHidden">{goal.isComplete ? ", done" : `, ${goal.progress} of ${goal.target}`}</span>
            </span>
            <span className="lobbyDailyGoalProgress" aria-hidden="true">
              {goal.isComplete ? "Done" : `${goal.progress}/${goal.target}`}
            </span>
            <span className="lobbyDailyGoalReward">
              <span className="uiVisuallyHidden">Reward: {goal.reward.coins} coins and {goal.reward.xp} XP</span>
              <span aria-hidden="true"><CoinIcon size={14} />{goal.reward.coins}</span>
              <span aria-hidden="true"><GemIcon size={14} />{goal.reward.xp}</span>
            </span>
          </li>
        ))}
      </ul>
      {note ? <p className={`lobbyDailyGoalsNote ${isPracticeSelected ? "" : "isBonus"}`}>{note}</p> : null}
    </section>
  )
}

const GOAL_SEGMENTS = 12

// The gold card under the mode cards: the next unfinished goal. It opens the full board.
export function DailyGoalSummary({ dailyGoals, nowMs }) {
  if (areDailyGoalsExpired(dailyGoals, nowMs)) {
    return (
      <span className="a2GoalSummary">
        <small>Daily goals</small>
        <b>New goals after your next round</b>
      </span>
    )
  }
  const { goals } = dailyGoals
  const doneCount = goals.filter((goal) => goal.isComplete).length
  const nextIndex = goals.findIndex((goal) => !goal.isComplete)
  const nextGoal = goals[nextIndex]
  if (!nextGoal) {
    return (
      <span className="a2GoalSummary isAllDone">
        <small>Daily goals {doneCount} of {goals.length}</small>
        <b>All done today</b>
      </span>
    )
  }
  const filled = Math.floor((Math.min(nextGoal.progress, nextGoal.target) / Math.max(1, nextGoal.target)) * GOAL_SEGMENTS)

  return (
    <span className="a2GoalSummary">
      <small>Daily goal {nextIndex + 1} of {goals.length}</small>
      <b>{nextGoal.label}</b>
      <span className="a2GoalBar" aria-hidden="true">
        {Array.from({ length: GOAL_SEGMENTS }, (_, index) => <i key={index} className={index < filled ? "isFull" : ""} />)}
      </span>
      <span className="a2GoalFoot">
        <span>{nextGoal.progress} / {nextGoal.target}</span>
        <em>+{nextGoal.reward.coins} coins</em>
      </span>
    </span>
  )
}
