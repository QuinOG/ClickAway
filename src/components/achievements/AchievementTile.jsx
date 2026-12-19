import { REWARD_BY_ACHIEVEMENT } from "../../game/achievements/rewards.js"
import ProgressBar from "./ProgressBar.jsx"

const milestoneLabels = {
  totalRounds: "Rounds", rankedRounds: "Ranked rounds", level: "Level", totalCoinsEarned: "Coins",
  bestStreak: "Streak", cleanRounds: "Clean rounds", bestSingleRoundAccuracy: "Accuracy",
  bestRankedStreak: "Ranked streak", bestSingleScore: "Points", maxConsecutiveRankedWins: "Ranked wins in a row",
}

export default function AchievementTile({
  achievement, variant, next, pendingReward, onEquip, ownedItemIds = [],
  equippedButtonSkinId, equippedProfileImageId,
}) {
  if (!achievement) return null
  const { id, title, description, percent, isProgressAvailable, progressText, percentText, isUnlocked } = achievement
  const item = REWARD_BY_ACHIEVEMENT[id]
  const banner = variant === "featuredBanner"
  const equipped = item && (item.id === equippedButtonSkinId || item.id === equippedProfileImageId)
  const kind = item?.reactive ? "Reactive skin" : "Profile icon"
  const milestone = achievement.targetValue?.toLocaleString("en-US")
  const state = isUnlocked ? "isUnlocked" : percent > 0 ? "isProgressing" : "isUntouched"
  const classes = [
    "achievementTile", state, banner && "isFeaturedBanner", next && "isNext",
    item?.reactive && "isMaster", !item && "isMilestone", id === "master-of-masters" && "isUltimate",
  ].filter(Boolean).join(" ")

  return (
    <article className={classes} style={{ "--prize": item?.accent ?? (isUnlocked ? "#ceff12" : "#55e9ff") }}
      aria-label={`${title}. ${description} ${percentText}. ${item ? kind + ", " + item.name + "." : ""}`}>
      <div className={`achievementMedal ${state}`}>
        {item ? <img src={item.imageSrc} alt="" width="112" height="112" /> : (
          <div className="achievementTarget" aria-hidden="true">
            <strong>{milestone}{achievement.metricKey === "bestSingleRoundAccuracy" ? "%" : ""}</strong>
            {milestoneLabels[achievement.metricKey]}
          </div>
        )}
        <span>{isUnlocked ? "Earned" : next ? "Closest" : ""}</span>
      </div>
      <div className="achievementInfo">
        <h3 className="achievementTitle">{title}</h3>
        <p className="achievementDescription">{description}</p>
        {item && <p className="achievementPrize"><span>{kind}</span> <strong>{item.name}</strong></p>}
        {item?.reactive && (
          <div className="achievementStages" aria-label="Skin colors by streak">
            {[0, 5, 10].map(hits => (
              <span key={hits}><img data-charge={hits} src={item.imageSrc} alt="" width="24" height="24" />{hits === 0 ? "Start" : hits + " hits"}</span>
            ))}
          </div>
        )}
      </div>
      <div className="achievementClaim">
        <ProgressBar
          label={title + " progress"}
          percent={percent}
          isUnlocked={isUnlocked}
          isUnavailable={!isProgressAvailable}
          progressText={isUnlocked ? "" : progressText}
          percentText={isUnlocked ? "100%" : percentText}
          tone={isUnlocked ? "lime" : item?.reactive ? "pink" : "cyan"}
        />
        {item && isUnlocked && onEquip && (ownedItemIds.includes(item.id) ? (
          <button type="button" disabled={equipped || Boolean(pendingReward)}
            onClick={event => onEquip(item, event.currentTarget)}
            aria-label={(equipped ? "Equipped " : "Equip ") + item.name}>
            {equipped ? "Equipped" : pendingReward === item.id ? "Equipping..." : "Equip"}
          </button>
        ) : <span className="achievementSync">Waiting for saved progress</span>)}
      </div>
    </article>
  )
}
