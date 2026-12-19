import RankCrest, { RankEndpoints } from "../../../components/art/RankCrest.jsx"
import TierBadge from "../../../components/TierBadge.jsx"
import { PLACEMENT_MATCH_COUNT } from "../../../utils/rankUtils.js"
import { getSeasonRewardTier } from "../../../utils/seasonUtils.js"
import { formatNumericValue, getClimbProgress } from "../ladderFormat.jsx"

/*
 * Your standing: rank, tier, rating and progress to the next division, with Play ranked
 * and a shortcut to compare with the player one spot above. Shrinks to a strip while a
 * comparison is open.
 */
export default function LadderRankHero({
  standingRef,
  username = "",
  currentVisiblePlayer = null,
  currentRankProgress = null,
  rankedRounds = 0,
  selfRank = null,
  totalCount = 0,
  season = null,
  isSearching = false,
  isLoading = false,
  loadError = "",
  board = "mmr",
  isCompact = false,
  rival = null,
  onPlayRanked,
  onCompareRival,
}) {
  const placementMatchesRemaining = Math.max(0, Number(currentRankProgress?.placementMatchesRemaining) || 0)
  const isPlaced = Boolean(currentRankProgress && !currentRankProgress.isPlacement && !currentRankProgress.isUnranked)
  // While searching, rows are ranked among the matches only, so a visible row's rank isn't
  // your real rank; use the rank kept from the last unsearched load instead.
  const displaySpot = isSearching
    ? selfRank ? `#${selfRank}` : "--"
    : currentVisiblePlayer
      ? `#${currentVisiblePlayer.rank}`
      : selfRank
        ? `#${selfRank}`
        : currentRankProgress?.isPlacement
          ? "PLACEMENT"
          : "--"

  let title = "Your ladder rank"
  let lead = totalCount > 0
    ? `You are ranked #${formatNumericValue(selfRank ?? 0)} out of ${formatNumericValue(totalCount)} placed players.`
    : isPlaced
      ? "Your global rank will appear once standings finish loading."
      : "Complete placement to appear on the global ladder."

  if (currentVisiblePlayer && !isSearching) {
    title = null
    lead = null
  } else if (currentRankProgress?.isPlacement) {
    title = "Placement in progress"
    lead = placementMatchesRemaining > 0
      ? `${formatNumericValue(placementMatchesRemaining)} placement matches remain before your first visible rank is revealed.`
      : "Your initial rank is being finalized."
  } else if (currentRankProgress?.isUnranked) {
    title = "Play Ranked to place"
    lead = `Complete ${PLACEMENT_MATCH_COUNT} placement matches to unlock your visible ladder standing.`
  } else if (loadError) {
    title = "Standing unavailable"
    lead = "Your global rank will appear once the Ladder reconnects."
  } else if (isLoading && !selfRank) {
    title = "Checking standing"
    lead = "Loading your rank on this board."
  } else if (!selfRank && board === "reaction") {
    title = "No reaction time recorded"
    lead = "Record a reaction time to join this board."
  } else if (!selfRank && isSearching) {
    title = "Your ladder rank"
    lead = "Clear the search to see your rank on this board."
  } else if (!selfRank) {
    title = isPlaced ? "Not ranked on this board" : "Outside the placed ladder"
    lead = isPlaced ? "Play a round to record a standing for this board." : "Finish placement to receive a global rank."
  }

  const rewardTier = getSeasonRewardTier(season?.stats?.peakMmr, {
    isPlaced: Number(season?.stats?.rewardTier) > 0,
  })
  const climb = getClimbProgress(currentRankProgress)
  const tierLabel = currentRankProgress?.tierLabel || "Unranked"
  const rivalRank = rival?.rank ?? (selfRank > 1 ? selfRank - 1 : null)

  return (
    <section
      className={`ladderMixHero${isCompact ? " isCompact" : ""}`}
      ref={standingRef}
      tabIndex={-1}
      aria-label="Your leaderboard standing"
    >
      <div className="ladderMixArt ladderMixHeroArt" aria-hidden="true">
        <RankCrest className="ladderMixRankCrest" rank={tierLabel} />
      </div>
      <div className="ladderMixHeroBody">
        <p className="ladderMixHeroSpot">
          <span className="uiVisuallyHidden">Ladder spot </span>
          <strong className={displaySpot.length > 5 ? "isWord" : undefined}>{displaySpot}</strong>
        </p>
        <p className="ladderMixHeroIdentity">
          <span className="ladderMixHeroName">{username || "You"}</span>
          <span aria-hidden="true"> / </span>
          <TierBadge tierLabel={tierLabel} className="ladderMixHeroTier" />
        </p>
        <p className="ladderMixHeroRating">
          <big>{formatNumericValue(currentRankProgress?.mmr)}</big> Rating
        </p>
        <RankEndpoints rank={currentRankProgress}>
          <div
            className="ladderMixProgress"
            role="progressbar"
            aria-label="Progress to next division"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(climb.percent)}
            aria-valuetext={climb.text}
          >
            <span style={{ width: `${climb.percent}%` }} />
          </div>
        </RankEndpoints>
        <p className="ladderMixHeroClimb">{climb.text}</p>
      </div>

      {title ? (
        <div className="ladderMixHeroNote">
          <h2 className="ladderMixHeroNoteTitle">{title}</h2>
          <p>{lead}</p>
        </div>
      ) : null}

      <div className="ladderMixHeroStats" aria-label="Your ranked summary">
        <article>
          <span>{season ? "This season" : "Recent games"}</span>
          <strong>{formatNumericValue(season ? season.stats?.rankedRounds : rankedRounds)}</strong>
        </article>
        {season ? (
          <article>
            <span>Reward</span>
            <strong>{rewardTier.tier > 0 ? rewardTier.label : "None yet"}</strong>
          </article>
        ) : null}
      </div>

      <button type="button" className="ladderMixCta ladderMixHeroPlay" onClick={onPlayRanked}>
        Play ranked <span aria-hidden="true">▶</span>
      </button>
      {rivalRank && !isSearching ? (
        <button type="button" className="ladderMixSwitch" onClick={onCompareRival}>
          Compare with #{formatNumericValue(rivalRank)}{rival ? ` ${rival.username}` : ""} <span aria-hidden="true">›</span>
        </button>
      ) : null}
    </section>
  )
}
