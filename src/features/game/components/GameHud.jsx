import "./clubhouse.css"
import ClickAwayBrand from "../../../components/ClickAwayBrand.jsx"
import GameStatusRow from "./GameStatusRow.jsx"

function formatSignedDelta(value) {
  const safeValue = Number(value) || 0
  return `${safeValue >= 0 ? "+" : "\u2212"}${Math.abs(safeValue).toLocaleString()}`
}

export default function GameHud({
  score,
  ghostScore = null,
  ghostUsername = null,
  ghostTargetScore = null,
  isGhostDuel = false,
  timeLeft,
  roundDurationSeconds = 0,
  isTimedRound = true,
  modeLabel = "",
  rankLabel = "Unranked",
  loadoutName = "Loadout",
  streak,
  comboMultiplier,
  comboStep = 5,
  comboActive = false,
  bestStreak,
  isPlaying = false,
  pbPaceStatus = null,
  pbPaceDelta = null,
  playerBestScore = 0,
  onEndRound,
  drillGoal = null,
}) {
  const timerDisplay = isTimedRound ? `${timeLeft}` : "\u221e"
  const timerAccessibleLabel = isTimedRound ? `${timeLeft} seconds remaining` : "No time limit"
  const timerState = !isTimedRound
    ? "untimed"
    : timeLeft <= 3
      ? "danger"
      : timeLeft <= 5
        ? "urgent"
        : "normal"
  const timerProgress = isTimedRound && roundDurationSeconds > 0
    ? Math.max(0, Math.min(1, timeLeft / roundDurationSeconds))
    : 1
  const ghostDelta = isGhostDuel && ghostScore !== null
    ? score - Number(ghostScore || 0)
    : null
  const ghostLead = ghostDelta === null ? null : ghostDelta >= 0
  const paceLabel = pbPaceStatus === "ahead" ? "At or above personal best" : "Below personal best"
  const paceDeltaLabel = pbPaceDelta === null ? "" : ` ${formatSignedDelta(pbPaceDelta)}`
  const modeIcon = isGhostDuel ? "duels" : modeLabel === "Ranked" ? "ranked" : isTimedRound ? "casual" : "practice"

  return (
    <header className="gameHud clubhouse" aria-label="Round status">
      <div className="clubhouseBar">
        <div className="clubhouseBrand" aria-hidden="true">
          <ClickAwayBrand />
        </div>
        <div className="clubhouseBoard">
          <section className="hudScoreAnchor" data-wide={score >= 1000 || undefined} aria-label={`Score ${score.toLocaleString()}`}>
            <strong key={score} className={`scoreNumber${comboActive ? " comboActive" : ""}`}>
              {score.toLocaleString()}
            </strong>
            <div className="clubhouseMeta">
              <small>Score</small>
              {pbPaceStatus ? (
                <span className={`pace-${pbPaceStatus}`} aria-label={`${paceLabel}${paceDeltaLabel}`}>
                  {paceDeltaLabel} vs PB
                </span>
              ) : playerBestScore > 0 ? (
                <span>PB {playerBestScore.toLocaleString()}</span>
              ) : null}
            </div>
          </section>
          <section
            className={`clubhouseClock is-${timerState}`}
            style={{ "--remaining": `${timerProgress * 360}deg` }}
            aria-label={timerAccessibleLabel}
          >
            <span aria-hidden="true">{timerDisplay}</span>
          </section>
          <GameStatusRow
            streak={streak}
            comboMultiplier={comboMultiplier}
            comboStep={comboStep}
            bestStreak={bestStreak}
          />
        </div>
        <div className="clubhouseMode" aria-label={`${modeLabel || "Unknown mode"}, ${rankLabel || "Unranked"}, ${loadoutName || "Loadout"}`}>
          <img src={`/art/icons/${modeIcon}.png`} alt="" /> {modeLabel}
        </div>
      </div>

      {isGhostDuel || drillGoal ? (
        <div className="hudContextRail">
          {isGhostDuel ? (
            <div className="hudGhostContext" aria-label={`Ghost duel against ${ghostUsername || "Rival"}`}>
              <span className="hudContextLabel">vs {ghostUsername || "Rival"}</span>
              <span>You {score.toLocaleString()}</span>
              <span>Ghost {Number(ghostScore || 0).toLocaleString()}</span>
              {ghostTargetScore !== null ? <span>Target {Number(ghostTargetScore).toLocaleString()}</span> : null}
              <span className={ghostLead ? "isAhead" : "isBehind"}>
                {ghostLead ? "Ahead" : "Behind"} {formatSignedDelta(ghostDelta)}
              </span>
            </div>
          ) : null}

          {drillGoal ? (
            <div className={`hudDrillContext${drillGoal.isComplete ? " isComplete" : ""}`}>
              <span className="hudContextLabel">{drillGoal.label}</span>
              <span>{drillGoal.progressLabel}</span>
              {drillGoal.isComplete ? <span className="hudGoalComplete">Goal complete</span> : null}
            </div>
          ) : null}

        </div>
      ) : null}
      {!isTimedRound && isPlaying ? (
        <button className="clubhouseEnd" type="button" onClick={onEndRound}>
          End Practice
        </button>
      ) : null}
    </header>
  )
}
