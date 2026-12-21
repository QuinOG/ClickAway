import { Link } from "react-router-dom"

import RankCrest from "../../../../components/art/RankCrest.jsx"
import { formatDrillBestMetric } from "../../../../utils/drillStatsUtils.js"
import { getRankToneClassName } from "../../../../utils/rankUtils.js"
import { getClimbProgress } from "../../../ladder/ladderFormat.jsx"

const PLACEMENT_STATES = ["unranked", "placement", "reveal-pending"]

function PanelBackdrop() {
  return (
    <span className="a2PanelBack" aria-hidden="true">
      <i className="a2PanelRays" />
    </span>
  )
}

// Ranked: the player's own rank card. The caption chip opens the longer preflight.
export function RankedPanel({
  preflight,
  rankProgress,
  ladderRank,
  loadoutName,
  loadoutPresentation,
  warmupSuggestion,
  onStartWarmup,
}) {
  if (!preflight) return null

  const rankLabel = rankProgress?.tierLabel ?? "Unavailable"
  const isPlacing = PLACEMENT_STATES.includes(preflight.state)
  const isUnavailable = preflight.state === "unavailable"
  const progressPercent = preflight.progressMax > 0
    ? Math.min(100, Math.max(0, (preflight.progressValue / preflight.progressMax) * 100))
    : 0
  const hasDivisionBar = !isPlacing && !isUnavailable && Boolean(rankProgress?.rrMax)

  return (
    <section
      className={`a2Intel a2Ranked ${getRankToneClassName(rankProgress)}`}
      data-state={preflight.state}
      aria-label="Ranked preflight"
    >
      <div className="a2Panel">
        <PanelBackdrop />
        <span className="a2Cap a2PanelCap">Your rank</span>
        <span className="a2PanelCrest" aria-hidden="true"><RankCrest rank={rankProgress} /></span>
        <b className="a2PanelTitle" style={{ "--chars": rankLabel.length }}>{rankLabel}</b>
        {ladderRank ? <span className="a2PanelLine">#{ladderRank.toLocaleString()} on the Ladder</span> : null}
        {isPlacing ? (
          <span className="a2PlacementPips" aria-hidden="true">
            {Array.from({ length: preflight.progressMax }, (_, index) => (
              <i key={index} className={index < preflight.progressValue ? "isComplete" : ""} />
            ))}
          </span>
        ) : isUnavailable ? null : (
          <span className="a2RankBar" aria-hidden="true"><i style={{ width: `${progressPercent}%` }} /></span>
        )}
        <span className="a2RankLabels">
          {hasDivisionBar ? <span aria-hidden="true">{preflight.progressValue} / {preflight.progressMax} RR</span> : null}
          <span>{isUnavailable ? preflight.progressText : hasDivisionBar ? `${rankProgress.mmrToNextTier} RR to ${rankProgress.nextTierLabel}` : getClimbProgress(rankProgress).text}</span>
        </span>
        <span
          className="uiVisuallyHidden"
          role="progressbar"
          aria-label="Rank progress"
          aria-valuemin="0"
          aria-valuemax={preflight.progressMax}
          aria-valuenow={preflight.progressValue}
          aria-valuetext={preflight.progressText}
        />
      </div>
      <details className="a2IntelDetails">
        <summary className="a2PanelMore">{preflight.headline}<i aria-hidden="true">›</i></summary>
        <div className="a2IntelPanel">
          <p>{preflight.detail}</p>
          <dl className="a2RankReadouts">
            <div>
              <dt>Recent trend</dt>
              <dd className={`is-${preflight.recentTrend.tone}`}>{preflight.recentTrend.label}</dd>
            </div>
            <div>
              <dt>Active loadout</dt>
              <dd>{loadoutName}{loadoutPresentation?.titleLine ? <small>{loadoutPresentation.titleLine}</small> : null}</dd>
            </div>
          </dl>
          <p className="a2IntelNote">
            Your score, accuracy, streak, and misses determine the RR result. No fixed change is guaranteed.
          </p>
          <Link className="a2HistoryLink" to="/history" state={{ modeId: "hard" }}>
            View Ranked history <span aria-hidden="true">›</span>
          </Link>
          {warmupSuggestion ? (
            <div className="a2WarmupAction">
              <p><strong>{warmupSuggestion.label}</strong> is recommended. {warmupSuggestion.description}</p>
              <button type="button" className="a2GhostButton" onClick={onStartWarmup}>
                Warm up in Practice
              </button>
            </div>
          ) : null}
        </div>
      </details>
    </section>
  )
}

function getChaseLine(latest, best) {
  if (latest >= best) return "Your last round is the one to beat."
  const gap = best - latest + 1
  return `${gap.toLocaleString()} more ${gap === 1 ? "point beats" : "points beat"} your recent best.`
}

// Casual: the best of the last ten rounds, held by the player's own ghost.
export function RecordPanel({ mode, recentRounds = [] }) {
  const rounds = recentRounds.filter((round) => round.modeId === mode.id && !round.drillId).slice(0, 10)
  const scores = rounds.map((round) => Number(round.score) || 0).reverse()
  const hasRounds = scores.length > 0
  const best = hasRounds ? Math.max(...scores) : 0
  const chartCeiling = Math.max(1, best)
  const average = hasRounds ? Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length) : 0
  const latest = scores[scores.length - 1] ?? 0
  const latestPercent = Math.min(100, Math.max(0, (latest / chartCeiling) * 100))

  return (
    <section className="a2Intel a2Record" aria-label={hasRounds ? `${mode.label} record` : `${mode.label} first score`}>
      <div className="a2Panel">
        <PanelBackdrop />
        <span className="a2Rival" aria-hidden="true"><img src="/art/lobby/raccoon.webp" alt="" decoding="async" /></span>
        <span className="a2Cap a2PanelCap">Score to beat</span>
        {hasRounds ? (
          <>
            <b className="a2PanelTitle">{best.toLocaleString()}</b>
            <span className="a2PanelLine">Your last round: {latest.toLocaleString()}</span>
            <span className="a2Chase" aria-hidden="true">
              <i style={{ width: `${latestPercent}%` }} />
              <img src="/skins/racoon.png" alt="" style={{ left: `${latestPercent * 0.86}%` }} />
            </span>
            <span className="a2PanelFoot">{getChaseLine(latest, best)}</span>
          </>
        ) : (
          <>
            <b className="a2PanelTitle" style={{ "--chars": 10 }}>None yet</b>
            <span className="a2PanelLine">Play a {mode.label} round to set one.</span>
          </>
        )}
      </div>
      {hasRounds ? (
        <details className="a2IntelDetails">
          <summary className="a2PanelMore">Last {rounds.length} {rounds.length === 1 ? "round" : "rounds"}<i aria-hidden="true">›</i></summary>
          <div className="a2IntelPanel">
            <div className="lobbyModeRecordTiles">
              <span className="isBest"><small>Best</small><b>{best.toLocaleString()}</b></span>
              <span><small>Average</small><b>{average.toLocaleString()}</b></span>
              <span><small>Rounds</small><b>{rounds.length}</b></span>
            </div>
            <div className="lobbyModeRecordChart" aria-hidden="true">
              <i className="lobbyModeRecordAvg" style={{ bottom: `${(average / chartCeiling) * 100}%` }} />
              {Array.from({ length: 10 - scores.length }, (_, index) => <b key={`empty-${index}`} className="isEmpty" />)}
              {scores.map((value, index) => (
                <b
                  key={index}
                  className={`${value === best ? "isBest" : ""} ${index === scores.length - 1 ? "isLatest" : ""}`}
                  style={{ height: `${Math.max(6, (value / chartCeiling) * 100)}%` }}
                />
              ))}
            </div>
            <Link className="a2HistoryLink" to="/history" state={{ modeId: mode.id }}>
              View {mode.label} history <span aria-hidden="true">›</span>
            </Link>
          </div>
        </details>
      ) : null}
    </section>
  )
}

function getDrillLine(drill, stats) {
  if (stats?.bestMetric !== null && stats?.bestMetric !== undefined) return `Best: ${formatDrillBestMetric(drill, stats)}`
  return drill.description.split(". ")[0]
}

// Practice: free play and the focused drills, one tap each.
export function PracticePanel({ drills, selectedDrillId, onSelectDrill, drillStats, warmupSuggestion }) {
  const choices = [{ id: null, label: "Free Practice", description: "No timer or goal." }, ...drills]

  return (
    <section className="a2Intel a2Practice" aria-label="Practice training">
      <div className="a2Panel">
        <PanelBackdrop />
        <span className="a2Cap a2PanelCap">Pick a drill</span>
        <div className="a2DrillList">
          {choices.map((drill) => {
            const isSelected = (selectedDrillId ?? null) === drill.id
            const isRecommended = drill.id !== null && drill.label === warmupSuggestion?.label
            return (
              <button
                key={drill.id ?? "free"}
                type="button"
                className={`a2Drill ${isSelected ? "isOn" : ""}`}
                aria-pressed={isSelected}
                title={drill.description}
                onClick={() => onSelectDrill?.(drill.id)}
              >
                <strong>{drill.label}{isRecommended ? <em>Recommended</em> : null}</strong>
                <small>{getDrillLine(drill, drillStats[drill.id])}</small>
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}
