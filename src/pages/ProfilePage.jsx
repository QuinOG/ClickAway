import PageHeader from "../components/PageHeader.jsx"
import RankCrest from "../components/art/RankCrest.jsx"
import { useMemo, useState } from "react"
import { Link, useInRouterContext, useOutletContext } from "react-router-dom"
import "../styles/supporting/supporting-pages.css"
import { FEEDBACK_EVENTS } from "../constants/feedbackEvents.js"
import { useActionFeedback } from "../hooks/useActionFeedback.js"

import AchievementTile from "../components/achievements/AchievementTile.jsx"
import {
  ACHIEVEMENT_CATEGORIES,
  DEFAULT_ACHIEVEMENT_CATEGORY_KEY,
} from "../game/achievements/achievementsList.js"
import { evaluateAchievements } from "../game/achievements/evaluateAchievements.js"
import {
  buildCareerReactionStatsFromLifetime,
  buildProfileStatsFromLifetime,
} from "../utils/lifetimeStatsUtils.js"
import { getModeLabelFromHistoryEntry, isRankedModeEntry } from "../utils/gameModeLabelsAndRankedFilters.js"
import PlayerPortrait from "../components/art/PlayerPortrait.jsx"
import { PartEmblem } from "../components/art/GameIcons.jsx"
import { getPassiveModuleById } from "../constants/buildcraft.js"
import {
  PLACEMENT_MATCH_COUNT,
  getRankToneClassName,
} from "../utils/rankUtils.js"

const MEDAL_TONES = ["isSilver", "isPink", "isGold", "isGold", "isCyan"]
const MEDAL_WINDOW = 4
// Tallest bar fills this share of the chart, leaving room for its score label.
const BAR_PEAK_PERCENT = 73
const BAR_FLOOR_PERCENT = 6

function toNumber(value) {
  const numericValue = Number(value)
  return Number.isFinite(numericValue) ? numericValue : 0
}

function formatNumber(value = 0) {
  return toNumber(value).toLocaleString()
}

function formatReactionTime(value) {
  const normalizedValue = value === null || value === undefined || value === "" ? NaN : Number(value)
  if (!Number.isFinite(normalizedValue) || normalizedValue < 0) return "—"
  return `${Math.round(normalizedValue)} ms`
}

function formatSignedValue(value = 0) {
  const normalized = toNumber(value)
  return `${normalized > 0 ? "+" : ""}${normalized}`
}

function getRankMetaText(rankProgress = {}) {
  if (rankProgress.isUnranked) {
    return `Complete ${PLACEMENT_MATCH_COUNT} placement matches to reveal your rank`
  }
  if (rankProgress.isPlacement) {
    return `${rankProgress.placementMatchesRemaining} placement matches remaining`
  }
  if (rankProgress.isTopRank) return `${formatNumber(rankProgress.mmr)} rating`
  return `${formatNumber(rankProgress.rr)} / ${formatNumber(rankProgress.rrMax)} RR`
}

function buildRecentRounds(roundHistory = []) {
  const recentRounds = (Array.isArray(roundHistory) ? roundHistory : []).slice(0, 7).reverse()
  const rounds = recentRounds.map((round, index) => ({
    id: `${round?.playedAtIso ?? "round"}-${index}`,
    score: toNumber(round?.score),
    mode: getModeLabelFromHistoryEntry(round ?? {}),
    rankDelta: toNumber(round?.rankDelta),
    rankResultLabel: round?.rankResultKind === "placement" ? "placement points" : "RR",
    isRanked: isRankedModeEntry(round ?? {}),
  }))
  const peakScore = Math.max(0, ...rounds.map((round) => round.score))
  return rounds.map((round) => ({
    ...round,
    heightPercent: peakScore > 0
      ? Math.max(BAR_FLOOR_PERCENT, (round.score / peakScore) * BAR_PEAK_PERCENT)
      : BAR_FLOOR_PERCENT,
  }))
}

function getMedalWindow(roundAchievements = []) {
  const nextIndex = roundAchievements.findIndex((achievement) => !achievement.isUnlocked)
  const anchorIndex = nextIndex === -1 ? roundAchievements.length - 1 : nextIndex
  const start = Math.max(0, Math.min(anchorIndex - (MEDAL_WINDOW - 1), roundAchievements.length - MEDAL_WINDOW))
  return {
    medals: roundAchievements
      .map((achievement, index) => ({ achievement, tone: MEDAL_TONES[index] ?? "isGold" }))
      .slice(start, start + MEDAL_WINDOW),
    nextMedal: nextIndex === -1 ? null : roundAchievements[nextIndex],
  }
}

// Works inside the app router and in isolated renders that have no router.
function ProfileLink({ to, state, className, children, ...props }) {
  const isInRouter = useInRouterContext()
  if (isInRouter) return <Link to={to} state={state} className={className} {...props}>{children}</Link>
  return <a href={to} className={className} {...props}>{children}</a>
}

export default function ProfilePage({
  onLogout,
  playerName = "Player",
  levelProgress = {},
  rankProgress = {},
  roundHistory = [],
  lifetimeStats = null,
  loadoutStats = [],
  savedLoadouts = [],
  equippedProfileImage = null,
  achievementStats = {},
  persistedAchievementIds = [],
  ownedItemIds = [],
  equippedButtonSkinId,
  onEquip,
}) {
  const [pendingReward, setPendingReward] = useState(null)
  const [rewardMessage, setRewardMessage] = useState("")
  const { onOpenSettings } = useOutletContext() ?? {}
  const safePlayerName = String(playerName || "Player")
  const displayName = safePlayerName.charAt(0).toUpperCase() + safePlayerName.slice(1)
  const { signalAction } = useActionFeedback()
  const [requestedCategoryKey, setRequestedCategoryKey] = useState(
    DEFAULT_ACHIEVEMENT_CATEGORY_KEY
  )
  const evaluatedAchievements = useMemo(
    () => evaluateAchievements(achievementStats, {
      persistedUnlockedIds: persistedAchievementIds,
    }),
    [achievementStats, persistedAchievementIds]
  )
  const categorySortIndexByKey = useMemo(
    () => new Map(ACHIEVEMENT_CATEGORIES.map((category, index) => [category.key, index])),
    []
  )
  const availableAchievementCategories = useMemo(
    () => ACHIEVEMENT_CATEGORIES.filter((category) => {
      if (category.key === "master") {
        return evaluatedAchievements.some(
          (achievement) => achievement.type === "categoryMaster" || achievement.type === "masterOfMasters"
        )
      }
      return evaluatedAchievements.some(
        (achievement) => achievement.categoryKey === category.key && achievement.type === "metric"
      )
    }),
    [evaluatedAchievements]
  )
  const selectedCategoryKey = useMemo(() => {
    const hasRequestedCategory = availableAchievementCategories.some(
      (category) => category.key === requestedCategoryKey
    )
    return hasRequestedCategory
      ? requestedCategoryKey
      : availableAchievementCategories[0]?.key ?? DEFAULT_ACHIEVEMENT_CATEGORY_KEY
  }, [availableAchievementCategories, requestedCategoryKey])
  const categoryMasterAchievements = useMemo(
    () => evaluatedAchievements
      .filter((achievement) => achievement.type === "categoryMaster")
      .sort((firstAchievement, secondAchievement) => {
        const firstIndex = categorySortIndexByKey.get(firstAchievement.masterCategoryKey) ?? 0
        const secondIndex = categorySortIndexByKey.get(secondAchievement.masterCategoryKey) ?? 0
        return firstIndex - secondIndex
      }),
    [categorySortIndexByKey, evaluatedAchievements]
  )
  const masterOfMastersAchievement = useMemo(
    () => evaluatedAchievements.find((achievement) => achievement.type === "masterOfMasters") ?? null,
    [evaluatedAchievements]
  )
  const featuredMasterAchievement = selectedCategoryKey === "master"
    ? masterOfMastersAchievement
    : categoryMasterAchievements.find(
      (achievement) => achievement.masterCategoryKey === selectedCategoryKey
    ) ?? null
  const categoryGoals = selectedCategoryKey === "master"
    ? categoryMasterAchievements
    : evaluatedAchievements.filter(
      (achievement) => achievement.categoryKey === selectedCategoryKey && achievement.type === "metric"
    )

  const safeLifetimeStats = lifetimeStats ?? {}
  const profileStats = buildProfileStatsFromLifetime(safeLifetimeStats, roundHistory)
  const reactionStats = buildCareerReactionStatsFromLifetime(safeLifetimeStats)
  const recentRounds = buildRecentRounds(roundHistory)
  const averageRecentScore = recentRounds.length > 0
    ? Math.round(recentRounds.reduce((sum, round) => sum + round.score, 0) / recentRounds.length)
    : 0

  const signatureBuild = (Array.isArray(loadoutStats) ? loadoutStats : [])
    .filter((entry) => toNumber(entry?.totalRounds) > 0)
    .sort((firstBuild, secondBuild) => (
      toNumber(secondBuild.totalRounds) - toNumber(firstBuild.totalRounds)
      || toNumber(secondBuild.bestScore) - toNumber(firstBuild.bestScore)
    ))[0] ?? null
  const buildAttempts = signatureBuild
    ? toNumber(signatureBuild.totalHits) + toNumber(signatureBuild.totalMisses)
    : 0
  const buildAccuracy = buildAttempts > 0
    ? Math.round((toNumber(signatureBuild.totalHits) / buildAttempts) * 100)
    : 0
  const signatureLoadout = signatureBuild
    ? (Array.isArray(savedLoadouts) ? savedLoadouts : []).find((loadout) => loadout?.id === signatureBuild.loadoutId)
    : null
  const buildModules = Object.values(signatureLoadout?.moduleIds ?? {})
    .map((moduleId) => getPassiveModuleById(moduleId))
    .filter(Boolean)
  const buildSummary = signatureBuild
    ? `${formatNumber(signatureBuild.totalRounds)} rounds, ${buildAccuracy}% accuracy, ${formatNumber(signatureBuild.bestScore)} best score`
    : "Finish a round with a saved loadout to see its stats."

  const roundAchievements = evaluatedAchievements
    .filter((achievement) => achievement.categoryKey === "rounds" && achievement.type === "metric")
    .sort((first, second) => toNumber(first.target) - toNumber(second.target))
  const { medals, nextMedal } = getMedalWindow(roundAchievements)
  const medalGoal = nextMedal ?? roundAchievements[roundAchievements.length - 1] ?? null

  const rankLabel = rankProgress.tierLabel ?? "Unranked"
  const rankToneClass = getRankToneClassName(rankProgress)
  const levelValue = levelProgress.level ?? 1
  const levelProgressPercent = Math.max(0, Math.min(100, toNumber(levelProgress.progressPercent)))
  const hasXpTotals = Number.isFinite(Number(levelProgress.xpIntoLevel))
    && Number(levelProgress.xpForNextLevel) > 0
  const xpText = hasXpTotals
    ? `${formatNumber(levelProgress.xpIntoLevel)} / ${formatNumber(levelProgress.xpForNextLevel)} XP`
    : `${formatNumber(levelProgress.xpToNextLevel ?? 0)} XP to go`
  const hasProfileImage = Boolean(equippedProfileImage?.imageSrc)
  const nearestGoal = categoryGoals.filter(goal => !goal.isUnlocked && goal.isProgressAvailable)
    .sort((a, b) => b.progressRatio - a.progressRatio)[0]
  const rewardProps = {
    ownedItemIds, equippedButtonSkinId, equippedProfileImageId: equippedProfileImage?.id,
    pendingReward, onEquip: onEquip && equipReward,
  }

  async function equipReward(item, source) {
    if (pendingReward) return
    setPendingReward(item.id)
    setRewardMessage("")
    try {
      const result = await onEquip(item)
      if (result?.discarded) return
      setRewardMessage(result?.ok ? item.name + " equipped." : result?.error || "Could not equip this reward.")
      if (result?.ok) signalAction(source, { eventName: FEEDBACK_EVENTS.EQUIP, eventId: "achievement-" + item.id })
    } catch {
      setRewardMessage("Could not equip this reward. Try again.")
    } finally {
      setPendingReward(null)
    }
  }

  return (
    <div className="pageCenter profilePageCenter">
      <PageHeader title="Profile" />
      <section className={`profileCard ${rankToneClass}`} aria-labelledby="profile-player-name">
        <div className="profileTop">
          <div className={`profileHero ${equippedProfileImage?.effectClass ?? ""}`} aria-hidden="true">
            {hasProfileImage
              ? <img className="profileHeroImage isReward" src={equippedProfileImage.imageSrc} alt="" width="512" height="512" decoding="async" />
              : <PlayerPortrait className="profileHeroImage" name={safePlayerName} portrait={equippedProfileImage?.pilotPortrait} size={512} />}
          </div>
          <ProfileLink className="profilePortraitAction" to="/shop" state={{ categoryId: "profile_images", returnTo: "/profile" }}>
            Change portrait <span aria-hidden="true">{"↗"}</span>
          </ProfileLink>

          <article className="profileSummary">
            <div className="profileIdentity" role="group" aria-label={`${rankLabel} rank, level ${levelValue}`}>
              <h2 className="profilePlayerName" id="profile-player-name">{displayName}</h2>
              <div className="profileRank" title={getRankMetaText(rankProgress)}>
                <RankCrest className="profileRankCrest" rank={rankLabel} />
                <div>
                  <small>Ranked</small>
                  <span className="profileRankTitle">{rankLabel}</span>
                  <span className="uiVisuallyHidden">, {getRankMetaText(rankProgress)}</span>
                </div>
              </div>
            </div>

            <div className="profileXp">
              <div className="profileXpLabel">
                <span>Level {levelValue}</span>
                <small>{xpText}</small>
              </div>
              <div
                className="profileTrack"
                role="progressbar"
                aria-label={`XP to level ${levelValue + 1}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={levelProgressPercent}
                aria-valuetext={xpText}
              >
                <i style={{ width: `${levelProgressPercent}%` }} />
              </div>
            </div>

            <dl className="profileStats">
              <div className="profileAttribute">
                <dt><small>Accuracy</small></dt>
                <dd className="profileAttributeValue">{profileStats.accuracyPercent}%</dd>
              </div>
              <div className="profileAttribute">
                <dt><small>Best streak</small></dt>
                <dd className="profileAttributeValue">{formatNumber(profileStats.bestStreak)}</dd>
              </div>
              <div className="profileAttribute">
                <dt><small>High score</small></dt>
                <dd className="profileAttributeValue">{formatNumber(profileStats.bestScore)}</dd>
              </div>
              <div className="profileAttribute">
                <dt><small>Avg reaction</small></dt>
                <dd className="profileAttributeValue">{formatReactionTime(reactionStats.avgReactionMs)}</dd>
              </div>
            </dl>

            <section className="profileBuild" aria-labelledby="build-signature-title" title={buildSummary}>
              <div className="profileBuildName">
                <small>Top loadout</small>
                <h2 id="build-signature-title">{signatureBuild?.loadoutName ?? "No field record"}</h2>
                <span className="uiVisuallyHidden">{buildSummary}</span>
              </div>
              {buildModules.length > 0 ? (
                <ul className="profileBuildParts" aria-label="Loadout parts">
                  {buildModules.map((module) => (
                    <li key={module.id} title={module.label}>
                      <PartEmblem partId={module.id} slotId={module.slotId} size={64} />
                      <span className="uiVisuallyHidden">{module.label}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
              <ProfileLink className="profileLink" to="/armory">Armory <span aria-hidden="true">{"›"}</span></ProfileLink>
            </section>
          </article>
        </div>

        <div className="profileLower">
          <section className="profileForm" aria-labelledby="recent-form-title">
            <div className="profileRow">
              <h2 id="recent-form-title">Last {recentRounds.length} rounds</h2>
              <ProfileLink className="profileLink" to="/history">Match history <span aria-hidden="true">{"›"}</span></ProfileLink>
            </div>
            {recentRounds.length > 0 ? (
              <ol className="profileBars" aria-label={`Average recent score ${averageRecentScore}`}>
                {recentRounds.map((round) => {
                  const outcome = round.isRanked ? `${formatSignedValue(round.rankDelta)} ${round.rankResultLabel}` : ""
                  return (
                    <li
                      key={round.id}
                      className={`profileFormToken ${round.isRanked ? "isRanked" : ""} ${round.rankDelta < 0 ? "isLoss" : ""}`}
                      title={`${formatNumber(round.score)} score${outcome ? `, ${outcome}` : ""}`}
                    >
                      <span className="profileBarSlot">
                        <span className="profileBar" style={{ height: `${round.heightPercent}%` }}>
                          <span className="profileBarScore">{formatNumber(round.score)}</span>
                        </span>
                      </span>
                      <small className="profileBarMode">{round.mode}</small>
                      {outcome ? <span className="uiVisuallyHidden">{outcome}</span> : null}
                    </li>
                  )
                })}
              </ol>
            ) : (
              <p className="profileEmptySignal">Play a round to establish form</p>
            )}
          </section>

          <section className="profileMedals" aria-labelledby="round-medals-title">
            <div className="profileRow">
              <h2 id="round-medals-title">Round medals</h2>
              <b>{nextMedal ? `Next ${formatNumber(nextMedal.target)}` : "All earned"}</b>
            </div>
            <ol className="profileMedalList">
              {medals.map(({ achievement, tone }) => (
                <li
                  key={achievement.id}
                  className={`profileCoin ${tone} ${achievement.isUnlocked ? "" : "isLocked"}`}
                  title={`${achievement.title}: ${achievement.description}`}
                >
                  <span aria-hidden="true">{formatNumber(achievement.target)}</span>
                  <span className="uiVisuallyHidden">
                    {achievement.title}, {formatNumber(achievement.target)} rounds, {achievement.isUnlocked ? "earned" : "locked"}
                  </span>
                </li>
              ))}
            </ol>
            {medalGoal ? (
              <>
                <div className="profileRow profileMedalGoal">
                  <span>{medalGoal.title}</span>
                  <b>{formatNumber(Math.min(toNumber(medalGoal.current), toNumber(medalGoal.target)))} / {formatNumber(medalGoal.target)} rounds</b>
                </div>
                <div
                  className="profileTrack profileMedalTrack"
                  role="progressbar"
                  aria-label={`${medalGoal.title} progress`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={toNumber(medalGoal.percent)}
                >
                  <i style={{ width: `${toNumber(medalGoal.percent)}%` }} />
                </div>
              </>
            ) : null}
          </section>
        </div>

        <footer className="profileFooter">
          <div className="profileFooterActions">
            {onOpenSettings ? (
              <>
                <button className="profileTextAction" type="button" onClick={(event) => onOpenSettings(event)}>Settings</button>
                <span aria-hidden="true">/</span>
              </>
            ) : null}
            <button className="profileTextAction" type="button" onClick={onLogout}>Log out</button>
          </div>
          <a className="profileLink" href="#achievements">Achievements <span aria-hidden="true">{"›"}</span></a>
        </footer>
      </section>

      <section
        className="profileStatsSection profileAchievementsSection"
        id="achievements"
        aria-label="Achievements"
      >
        <div className="achievementHeaderRow">
          <div className="achievementHeaderText">
            <h2 className="profileStatsSectionTitle">Achievements</h2>
            <span>{evaluatedAchievements.filter(goal => goal.isUnlocked).length} / {evaluatedAchievements.length} earned</span>
          </div>
          <div className="achievementCategoryTabs" role="tablist" aria-label="Achievement categories">
            {availableAchievementCategories.map((category, categoryIndex) => {
              const isSelected = category.key === selectedCategoryKey
              return (
                <button
                  key={category.key}
                  type="button"
                  role="tab"
                  id={`achievement-tab-${category.key}`}
                  aria-controls="achievement-panel"
                  aria-selected={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  onKeyDown={(event) => {
                    const count = availableAchievementCategories.length
                    const nextIndex = event.key === "ArrowRight" ? (categoryIndex + 1) % count
                      : event.key === "ArrowLeft" ? (categoryIndex - 1 + count) % count
                        : event.key === "Home" ? 0 : event.key === "End" ? count - 1 : null
                    if (nextIndex === null) return
                    event.preventDefault()
                    const nextTab = event.currentTarget.parentElement.querySelectorAll('[role="tab"]')[nextIndex]
                    nextTab.focus()
                    nextTab.click()
                  }}
                  className={`achievementCategoryTab ${isSelected ? "isSelected" : ""}`}
                  onClick={(event) => {
                    setRequestedCategoryKey(category.key)
                    setRewardMessage("")
                    signalAction(event.currentTarget, {
                      eventName: FEEDBACK_EVENTS.FILTER,
                      eventId: `achievement-filter-${category.key}`,
                    })
                  }}
                >
                  {category.label}
                </button>
              )
            })}
          </div>
        </div>
        <div id="achievement-panel" role="tabpanel" aria-labelledby={`achievement-tab-${selectedCategoryKey}`}>
          <div className="achievementFeaturedBannerWrap" aria-label="Featured master achievement">
            {featuredMasterAchievement
              ? <AchievementTile achievement={featuredMasterAchievement} variant="featuredBanner" {...rewardProps} />
              : <p className="achievementsEmptyState">No master achievement found.</p>}
          </div>
          <div className="achievementsMainArea">
            {categoryGoals.map(goal => (
              <AchievementTile key={goal.id} achievement={goal} next={goal === nearestGoal} {...rewardProps} />
            ))}
          </div>
          <div className="achievementNotice" role="status">{rewardMessage}</div>
        </div>
      </section>
    </div>
  )
}
