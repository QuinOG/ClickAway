import { forwardRef } from "react"
import { useNavigate } from "react-router-dom"

import PlayerPortrait from "../../../components/art/PlayerPortrait.jsx"
import { formatPercent } from "../../../utils/gameMath.js"
import { formatNumericValue } from "../ladderFormat.jsx"

const COMPARE_STATS = [
  { key: "mmr", label: "Rating", format: formatNumericValue },
  { key: "accuracyPercent", label: "Accuracy", format: formatPercent },
  { key: "bestScore", label: "Best score", format: formatNumericValue },
  { key: "bestStreak", label: "Best streak", format: formatNumericValue },
]

function readStat(player, key) {
  const value = Number(player?.[key])
  return player?.[key] === null || player?.[key] === undefined || !Number.isFinite(value) ? null : value
}

/* You against the picked player, stat by stat, with a ghost duel against them. */
const LadderCompare = forwardRef(function LadderCompare({
  self,
  rival,
  selfName = "You",
  selfImage,
  onClose,
}, ref) {
  const navigate = useNavigate()
  return (
    <section ref={ref} className="ladderMixCompare" aria-label={`You compared with ${rival.username}`} tabIndex={-1}>
      <div className="ladderMixPair">
        <div className="ladderMixArt ladderMixPairSide isSelf">
          <PlayerPortrait name={selfName} profileImage={selfImage} size={200} />
          <h2>{selfName}</h2>
        </div>
        <div className="ladderMixArt ladderMixPairSide isRival">
          <PlayerPortrait name={rival.username} profileImage={rival.profileImage} size={200} />
          <h2>{rival.username}</h2>
        </div>
        <span className="ladderMixVs" aria-hidden="true">VS</span>
      </div>
      <div className="ladderMixCompareStats">
        {COMPARE_STATS.map((stat) => {
          const mine = readStat(self, stat.key)
          const theirs = readStat(rival, stat.key)
          const isComparable = mine !== null && theirs !== null
          return (
            <div key={stat.key} className="ladderMixCompareStat">
              <span className={isComparable && mine > theirs ? "isWin" : undefined}>
                <span className="uiVisuallyHidden">You: </span>{mine === null ? "—" : stat.format(mine)}
              </span>
              <span className="ladderMixCompareLabel">{stat.label}</span>
              <span className={isComparable && theirs > mine ? "isWin" : undefined}>
                <span className="uiVisuallyHidden">{rival.username}: </span>{theirs === null ? "—" : stat.format(theirs)}
              </span>
            </div>
          )
        })}
      </div>
      <button
        type="button"
        className="ladderMixCta ladderMixDuel"
        onClick={() => navigate(`/challenges?rival=${encodeURIComponent(rival.username)}`)}
      >
        Set up ghost duel vs {rival.username} <span aria-hidden="true">›</span>
      </button>
      <p className="ladderMixCompareNote">Opens Duels to pick a replay to send.</p>
      <button type="button" className="ladderMixClose" aria-label="Close comparison" onClick={onClose}>
        <span aria-hidden="true">×</span>
      </button>
    </section>
  )
})

export default LadderCompare
