import { formatPercent } from "../../utils/gameMath.js"
import { PLACEMENT_MATCH_COUNT } from "../../utils/rankUtils.js"

export function formatNumericValue(value) {
  const normalizedValue = Number(value)
  if (!Number.isFinite(normalizedValue)) return "0"
  return Math.max(0, normalizedValue).toLocaleString()
}

/* The value a board ranks by, with its unit, for podium cards. */
export function formatBoardValue(player, board) {
  if (board === "bestScore") return <>{formatNumericValue(player.bestScore)} <small>pts</small></>
  if (board === "bestStreak") return <>{formatNumericValue(player.bestStreak)} <small>streak</small></>
  if (board === "accuracy") return formatPercent(player.accuracyPercent)
  if (board === "reaction") return player.bestReactionMs !== null ? <>{formatNumericValue(player.bestReactionMs)} <small>ms</small></> : "—"
  return <>{formatNumericValue(player.mmr)} <small>RR</small></>
}

export function formatLadderStat(player, key) {
  if (key === "accuracyPercent") return formatPercent(player.accuracyPercent)
  if (key === "bestReactionMs") return player.bestReactionMs !== null ? `${formatNumericValue(player.bestReactionMs)} ms` : "—"
  return formatNumericValue(player[key])
}

/* Progress toward the next division, as a 0-100 percent and a short line of copy. */
export function getClimbProgress(rankProgress) {
  if (!rankProgress || rankProgress.isUnranked) {
    return { percent: 0, text: `Play ${PLACEMENT_MATCH_COUNT} Ranked matches to place` }
  }
  if (rankProgress.isPlacement) {
    const played = Math.max(0, Number(rankProgress.placementMatchesPlayed) || 0)
    const remaining = Math.max(0, Number(rankProgress.placementMatchesRemaining) || 0)
    return {
      percent: Math.min(100, (played / PLACEMENT_MATCH_COUNT) * 100),
      text: remaining > 0 ? `${remaining} placement ${remaining === 1 ? "match" : "matches"} left` : "Rank being finalized",
    }
  }
  if (rankProgress.isTopRank || !rankProgress.rrMax) {
    return { percent: 100, text: "Top tier reached" }
  }
  return {
    percent: Math.max(0, Math.min(100, (Number(rankProgress.rr) / rankProgress.rrMax) * 100)),
    text: `${formatNumericValue(rankProgress.mmrToNextTier)} to ${rankProgress.nextTierLabel}`,
  }
}
