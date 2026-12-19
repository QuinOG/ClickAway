import RankCrest, { RankEndpoints } from "../components/art/RankCrest.jsx"
import { Link } from "react-router-dom"
import PlayerPortrait from "./art/PlayerPortrait.jsx"
import { formatPercent } from "../utils/gameMath.js"
import { PLACEMENT_MATCH_COUNT, getRankImageSrc } from "../utils/rankUtils.js"

function getRankMetaText(rankProgress, rankLabel, rankMmr) {
  if (rankProgress?.isUnranked) {
    return `Complete ${PLACEMENT_MATCH_COUNT} placement matches to reveal your rank`
  }

  if (rankProgress?.isPlacement) {
    return `${rankProgress.placementMatchesRemaining} placement matches remaining`
  }

  if (rankProgress?.isTopRank) {
    return `${Math.max(0, Number(rankProgress.mmr) || 0).toLocaleString()} RR`
  }

  if (rankProgress && Number.isFinite(rankProgress.rr) && Number.isFinite(rankProgress.rrMax)) {
    return `${rankProgress.rr.toLocaleString()} / ${rankProgress.rrMax.toLocaleString()} RR`
  }

  const displayLabel = String(rankLabel || "Unranked").trim().toLowerCase()
  const displayMmr = Number.isFinite(rankMmr) ? Math.max(0, rankMmr) : 0
  return displayLabel === "unranked"
    ? `Complete ${PLACEMENT_MATCH_COUNT} placement matches to reveal your rank`
    : `${displayMmr.toLocaleString()} RR`
}

export default function ShellIdentityPass({ id, isAdmin = false, className = "", role, username = "Player", profileImage = null, profileHref, onNavigate, onLogout, rankProgress = null, rankLabel = "Unranked", rankMmr = 0, accuracyPercent = 0, bestScore = 0, bestStreak = 0, ladder = false, coins, level, rankedRounds }) {
  const label = rankProgress?.tierLabel || rankLabel || "Unranked"
  const crest = getRankImageSrc(rankProgress ?? label)
  const hasImage = Boolean(profileImage?.imageSrc)
  const showTrack = rankProgress && !rankProgress.isUnranked && !rankProgress.isPlacement && !rankProgress.isTopRank && Number.isFinite(rankProgress.rr) && Number.isFinite(rankProgress.rrMax) && rankProgress.rrMax > 0
  const progress = showTrack ? Math.max(0, Math.min(100, 100 * rankProgress.rr / rankProgress.rrMax)) : 0
  // Coins and level sit in the header bar right above this card, so it shows personal bests instead.
  const count = (value) => (Number.isFinite(value) ? Math.max(0, value) : 0).toLocaleString()
  const stats = [["Best score", count(bestScore)], ["Best streak", count(bestStreak)], ["Accuracy", formatPercent(accuracyPercent)]]
  if (ladder) {
    stats.push(["Coins", count(coins)], ["Level", count(level)], ["Ranked rounds", count(rankedRounds)])
  }
  return <div tabIndex={ladder ? undefined : -1} id={id} className={`${className} shellIdentityPass idPass`.trim()} role={role} aria-label={role ? `${username} player details` : undefined}>
    {ladder && <div className="idPassHead">
      <span className={["idPassPortrait", profileImage?.effectClass, hasImage ? "hasImage" : ""].filter(Boolean).join(" ")} aria-hidden="true">{hasImage ? <img src={profileImage.imageSrc} alt="" width="512" height="512" decoding="async" /> : <PlayerPortrait name={username} portrait={profileImage?.pilotPortrait} size={56} />}</span>
      <div className="idPassIdentity"><strong className="shellPassName idPassName" title={username}>{username}</strong><span className="idPassTier">Ladder</span></div>
    </div>}
    <section className="idPassRank" aria-label={`Ranked rating ${label}`}>
      {crest && <RankCrest className="idPassCrest profileHoverRankIcon" rank={rankProgress ?? label} />}
      <div className="idPassRankText"><span className="idPassLabel">Ranked</span><strong>{label}</strong><span className="idPassMeta">{getRankMetaText(rankProgress, label, rankMmr)}</span>{showTrack && <RankEndpoints rank={rankProgress}><div className="idPassTrack" aria-hidden="true"><i style={{ width: `${progress}%` }} /></div></RankEndpoints>}</div>
    </section>
    <dl className="idPassStats" aria-label="Player quick stats">{stats.map(([name, value]) => <div className="idPassStat" key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
    {profileHref && (
      <div className="idPassActions">
        <Link className="idPassLink" to={profileHref} onClick={onNavigate}>Open full profile</Link>
        {onLogout && (
          <button
            className="idPassLink idPassLogout"
            type="button"
            onClick={() => {
              onNavigate?.()
              onLogout()
            }}
          >
            Log out
          </button>
        )}
      </div>
    )}
    {isAdmin && profileHref && <Link className="idPassLink idPassLogout" to="/dev" onClick={onNavigate}>Dev menu</Link>}
  </div>
}
