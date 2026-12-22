import RankCrest from "../components/art/RankCrest.jsx"
import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useInRouterContext, useOutletContext } from "react-router-dom"
import "../styles/supporting/supporting-pages.css"
import { FEEDBACK_EVENTS } from "../constants/feedbackEvents.js"
import { useActionFeedback } from "../hooks/useActionFeedback.js"

import { ACHIEVEMENT_CATEGORIES } from "../game/achievements/achievementsList.js"
import { REWARD_BY_ACHIEVEMENT } from "../game/achievements/rewards.js"
import { evaluateAchievements } from "../game/achievements/evaluateAchievements.js"
import {
  buildCareerReactionStatsFromLifetime,
  buildProfileStatsFromLifetime,
} from "../utils/lifetimeStatsUtils.js"
import { getModeLabelFromHistoryEntry, isRankedModeEntry } from "../utils/gameModeLabelsAndRankedFilters.js"
import PlayerPortrait from "../components/art/PlayerPortrait.jsx"
import { getPassiveModuleById } from "../constants/buildcraft.js"
import {
  PLACEMENT_MATCH_COUNT,
  getRankAppearanceId,
  getRankToneClassName,
} from "../utils/rankUtils.js"
import { fetchLeaderboard } from "../services/clickAwayHttpApiClient.js"

const MEDAL_TONES = ["isSilver", "isPink", "isGold", "isGold", "isCyan"]
const MEDAL_WINDOW = 4
const GOAL_LIST_SIZE = 5
const MODE_ICONS = { Ranked: "ranked", Casual: "casual", Practice: "practice" }
const CATEGORY_ICONS = {
  rounds: "/art/icons/play.png",
  level: "/art/icons/gem.png",
  ranked: "/art/icons/ranked.png",
  economy: "/art/icons/coin.png",
  streak: "/art/powers/combo.png",
  skill: "/art/icons/casual.png",
  master: "/art/icons/ladder.png",
}
const SLOT_ART = { tempoCore: "slot-tempo", streakLens: "slot-streak", powerRig: "slot-power" }
const SLOT_ORDER = Object.keys(SLOT_ART)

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
    return `Play ${PLACEMENT_MATCH_COUNT} placement matches`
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
    accuracyPercent: Math.round(toNumber(round?.accuracyPercent)),
    mode: getModeLabelFromHistoryEntry(round ?? {}),
    rankDelta: toNumber(round?.rankDelta),
    rankResultLabel: round?.rankResultKind === "placement" ? "placement points" : "RR",
    isRanked: isRankedModeEntry(round ?? {}),
  }))
  const peakScore = Math.max(1, ...rounds.map((round) => round.score))
  return rounds.map((round) => ({ ...round, height: round.score / peakScore }))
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

function getPartArt(module) {
  return `/art/parts/large/${module.id.endsWith("_balanced") ? SLOT_ART[module.slotId] : module.id}.webp`
}

function Bar({ label, percent, text, className = "" }) {
  const value = Math.max(0, Math.min(100, toNumber(percent)))
  return (
    <div className={`profileTrack ${className}`} role="progressbar" aria-label={label}
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-valuetext={text}>
      <i style={{ width: `${value}%` }} />
    </div>
  )
}

function Medal({ achievement, tone, isLocked = !achievement.isUnlocked }) {
  const label = String(achievement.target ?? achievement.targetValue ?? "")
  return (
    <span className={`profileMedal ${tone} ${isLocked ? "isLocked" : ""}`} data-digits={label.length} aria-hidden="true">
      <b>{label}</b>
    </span>
  )
}

function GoalArt({ achievement, index }) {
  const reward = REWARD_BY_ACHIEVEMENT[achievement.id]
  return reward
    ? <img src={reward.imageSrc} alt="" width="112" height="112" loading="lazy" decoding="async" />
    : <Medal achievement={achievement} tone={MEDAL_TONES[index % MEDAL_TONES.length]} />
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
  const [pickedGoalId, setPickedGoalId] = useState(null)
  const [pickedRoundIndex, setPickedRoundIndex] = useState(null)
  const [ladderPlace, setLadderPlace] = useState(null)
  const goalCardRef = useRef(null)
  const hasRank = Boolean(rankProgress.tierLabel) && !rankProgress.isUnranked && !rankProgress.isPlacement

  useEffect(() => {
    if (!hasRank) return undefined
    let isCurrent = true
    fetchLeaderboard({ limit: 1 })
      .then((board) => { if (isCurrent) setLadderPlace(toNumber(board?.selfRank) || null) })
      .catch(() => {}) // The podium simply leaves the place out.
    return () => { isCurrent = false }
  }, [hasRank])

  const evaluatedAchievements = useMemo(
    () => evaluateAchievements(achievementStats, {
      persistedUnlockedIds: persistedAchievementIds,
    }),
    [achievementStats, persistedAchievementIds]
  )
  const goalRows = ACHIEVEMENT_CATEGORIES.map((category) => ({
    ...category,
    goals: evaluatedAchievements.filter((achievement) => (
      category.key === "master" ? achievement.type !== "metric"
        : achievement.type === "metric" && achievement.categoryKey === category.key
    )),
  })).filter((row) => row.goals.length > 0)
  const earnedCount = evaluatedAchievements.filter((goal) => goal.isUnlocked).length
  const openGoals = evaluatedAchievements
    .filter((goal) => !goal.isUnlocked && goal.isProgressAvailable)
    .sort((first, second) => second.progressRatio - first.progressRatio)
  const nextGoal = openGoals.find((goal) => REWARD_BY_ACHIEVEMENT[goal.id]) ?? openGoals[0] ?? evaluatedAchievements[0]
  const shownGoal = evaluatedAchievements.find((goal) => goal.id === pickedGoalId) ?? nextGoal
  const shownRow = goalRows.find((row) => row.goals.includes(shownGoal))
  const shownIndex = shownRow?.goals.indexOf(shownGoal) ?? 0
  const listStart = Math.max(0, Math.min(shownIndex - 2, (shownRow?.goals.length ?? 0) - GOAL_LIST_SIZE))
  const shownReward = REWARD_BY_ACHIEVEMENT[shownGoal?.id]
  const isRewardEquipped = shownReward
    && (shownReward.id === equippedButtonSkinId || shownReward.id === equippedProfileImage?.id)

  const safeLifetimeStats = lifetimeStats ?? {}
  const profileStats = buildProfileStatsFromLifetime(safeLifetimeStats, roundHistory)
  const reactionStats = buildCareerReactionStatsFromLifetime(safeLifetimeStats)
  const recentRounds = buildRecentRounds(roundHistory)
  const averageRecentScore = recentRounds.length > 0
    ? Math.round(recentRounds.reduce((sum, round) => sum + round.score, 0) / recentRounds.length)
    : 0
  const shownRoundIndex = Math.min(pickedRoundIndex ?? Infinity, recentRounds.length - 1)
  const shownRound = recentRounds[shownRoundIndex]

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
    .sort((first, second) => SLOT_ORDER.indexOf(first.slotId) - SLOT_ORDER.indexOf(second.slotId))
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
  const appearance = getRankAppearanceId(rankProgress)
  const podium = ["bronze", "unranked", "placement", ""].includes(appearance) ? "bronze"
    : appearance === "silver" ? "silver" : "gold"
  const stats = [
    { label: "Accuracy", value: `${profileStats.accuracyPercent}%`, icon: "/art/icons/play.png" },
    { label: "Best streak", value: formatNumber(profileStats.bestStreak), icon: "/art/powers/combo.png" },
    { label: "High score", value: formatNumber(profileStats.bestScore), icon: "/art/icons/ladder.png" },
    { label: "Avg reaction", value: formatReactionTime(reactionStats.avgReactionMs), icon: "/art/powers/time.png" },
  ]

  function showGoal(goal, source) {
    setPickedGoalId(goal.id)
    setRewardMessage("")
    goalCardRef.current?.scrollIntoView?.({ block: "nearest" })
    signalAction(source, { eventName: FEEDBACK_EVENTS.FILTER, eventId: `achievement-${goal.id}` })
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
      <h1 className="uiVisuallyHidden">Profile</h1>
      <section className={`profileArena ${rankToneClass}`} aria-labelledby="profile-player-name">
        <div className="profileSky" aria-hidden="true"><i /><i /></div>
        <div className="profileTruss" aria-hidden="true" />
        <div className="profileStage">
          <div className="profileFloor" aria-hidden="true" />

          <div className="profileHero" aria-hidden="true">
            {equippedProfileImage?.imageSrc
              ? <img src={equippedProfileImage.imageSrc} alt="" width="512" height="512" decoding="async" />
              : <PlayerPortrait name={safePlayerName} portrait={equippedProfileImage?.pilotPortrait} size={512} />}
          </div>
          <div className="profilePodium" style={{ backgroundImage: `url("/art/social-menus/podium-${podium}.png")` }}>
            <RankCrest className="profileCrest" rank={rankLabel} />
            <div className="profileRank" role="group" aria-label={`${rankLabel} rank, level ${levelValue}`}>
              <strong style={{ "--chars": rankLabel.length }}>{rankLabel}</strong>
              {hasRank && ladderPlace ? <p>#{formatNumber(ladderPlace)} on the Ladder</p> : null}
              {hasRank && !rankProgress.isTopRank
                ? <Bar label="Rank rating" percent={(toNumber(rankProgress.rr) / (toNumber(rankProgress.rrMax) || 100)) * 100} text={getRankMetaText(rankProgress)} />
                : null}
              <p className="profileRankMeta">{getRankMetaText(rankProgress)}</p>
            </div>
          </div>
          <h2 className="profilePlayerName" id="profile-player-name" style={{ "--chars": displayName.length }}>{displayName}</h2>

          <div className="profileLevel">
            <p><b>Level {levelValue}</b><img src="/art/icons/gem.png" alt="" /></p>
            <Bar label={`XP to level ${levelValue + 1}`} percent={levelProgressPercent} text={xpText} />
            <small>{xpText}</small>
          </div>
          <ProfileLink className="profilePortraitAction" to="/shop" state={{ categoryId: "profile_images", returnTo: "/profile" }}>
            Change portrait
          </ProfileLink>

          <ul className="profilePennants" aria-label="Career stats">
            {stats.map((stat) => (
              <li className="profileAttribute" key={stat.label}>
                <div className="profilePennantCloth">
                  <img src={stat.icon} alt="" />
                  <b className="profileAttributeValue">{stat.value}</b>
                  <span>{stat.label}</span>
                </div>
              </li>
            ))}
          </ul>

          <section className="profileBoard" aria-labelledby="recent-form-title">
            <div className="profileScreen">
              <div className="profileBoardHead">
                <h2 id="recent-form-title">{recentRounds.length > 1 ? `Last ${recentRounds.length} rounds` : "Recent rounds"}</h2>
                {shownRound ? (
                  <p role="status">
                    <span>{shownRound.accuracyPercent}% hit</span>
                    {shownRound.isRanked ? (
                      <b className={shownRound.rankDelta < 0 ? "isLoss" : ""}>{formatSignedValue(shownRound.rankDelta)} {shownRound.rankResultLabel}</b>
                    ) : null}
                  </p>
                ) : null}
              </div>
              {recentRounds.length > 0 ? (
                <ol className="profileBars" aria-label={`Average recent score ${averageRecentScore}`}>
                  {recentRounds.map((round, index) => {
                    const outcome = round.isRanked ? `, ${formatSignedValue(round.rankDelta)} ${round.rankResultLabel}` : ""
                    return (
                      <li key={round.id} className="profileFormToken" title={`${formatNumber(round.score)} score${outcome}`}>
                        <button type="button" data-mode={round.mode} aria-pressed={index === shownRoundIndex}
                          aria-label={`${round.mode}, ${formatNumber(round.score)} score${outcome}`}
                          onClick={() => setPickedRoundIndex(index)}>
                          <b>{formatNumber(round.score)}</b>
                          <span className="profileBar" style={{ "--height": round.height }}>
                            <img src={`/art/icons/${MODE_ICONS[round.mode] ?? "casual"}.png`} alt="" />
                          </span>
                          <small>{round.mode}</small>
                        </button>
                      </li>
                    )
                  })}
                </ol>
              ) : (
                <p className="profileEmptySignal">Play a round to establish form</p>
              )}
            </div>
            <ProfileLink className="profileHistoryLink" to="/history">Match history</ProfileLink>
          </section>

          <section className="profilePad" aria-labelledby="build-signature-title" title={buildSummary}>
            <ul aria-label="Loadout parts">
              {buildModules.map((module) => (
                <li key={module.id} title={module.label}><img src={getPartArt(module)} alt={module.label} /></li>
              ))}
            </ul>
            <div className="profileStandFront">
              <div>
                <small>Top loadout{signatureBuild ? <span>, {formatNumber(signatureBuild.totalRounds)} rounds</span> : null}</small>
                <h2 id="build-signature-title">{signatureBuild?.loadoutName ?? "No field record"}</h2>
                <span className="uiVisuallyHidden">{buildSummary}</span>
              </div>
              <ProfileLink to="/armory">Armory</ProfileLink>
            </div>
          </section>

          <section className="profileBench" aria-labelledby="round-medals-title">
            <ol>
              {medals.map(({ achievement, tone }) => (
                <li key={achievement.id} title={`${achievement.title}: ${achievement.description}`}
                  className={achievement.isUnlocked ? "" : "isLocked"}>
                  <Medal achievement={achievement} tone={tone} />
                  <span className="uiVisuallyHidden">
                    {achievement.title}, {formatNumber(achievement.target)} rounds, {achievement.isUnlocked ? "earned" : "locked"}
                  </span>
                </li>
              ))}
            </ol>
            <div className="profileStandFront">
              <h2 id="round-medals-title">Round medals</h2>
              {medalGoal ? (
                <>
                  <b>{formatNumber(Math.min(toNumber(medalGoal.current), toNumber(medalGoal.target)))} / {formatNumber(medalGoal.target)}</b>
                  <Bar label={`${medalGoal.title} progress`} percent={medalGoal.percent} />
                </>
              ) : null}
            </div>
          </section>
        </div>
      </section>

      <section className="profileAchievementsSection" id="achievements" aria-labelledby="achievements-title">
        <div className="profileAchievementsInner">
          <header>
            <img src="/art/icons/ladder.png" alt="" />
            <h2 id="achievements-title">Achievements</h2>
            <b>{earnedCount} / {evaluatedAchievements.length} earned</b>
            <Bar label="Achievements earned" percent={(earnedCount / evaluatedAchievements.length) * 100} />
          </header>

          <div className="profileGoals">
            <aside ref={goalCardRef} aria-label="Selected achievement">
              <div className={`profileGoalArt ${shownGoal.isUnlocked ? "" : "isLocked"}`}><GoalArt achievement={shownGoal} index={shownIndex} /></div>
              <div className="profileGoalText">
                <small>{shownGoal.isUnlocked ? "Earned" : shownGoal === nextGoal ? "Next reward" : "Locked"}</small>
                <h3>{shownReward?.name ?? shownGoal.title}</h3>
                <p>{shownGoal.description}</p>
              </div>
              {shownReward?.reactive ? (
                <div className="achievementStages" aria-label="Skin colors by streak">
                  {[0, 5, 10].map((hits) => (
                    <span key={hits}><img data-charge={hits} src={shownReward.imageSrc} alt="" width="24" height="24" />{hits === 0 ? "Start" : `${hits} hits`}</span>
                  ))}
                </div>
              ) : null}
              <div className="profileGoalProgress">
                <b>{shownGoal.progressText}</b>
                <Bar label={`${shownGoal.title} progress`} percent={shownGoal.isUnlocked ? 100 : shownGoal.percent} text={shownGoal.progressText} />
              </div>
              {shownReward && shownGoal.isUnlocked && onEquip ? (
                ownedItemIds.includes(shownReward.id) ? (
                  <button className="profileEquip" type="button" disabled={isRewardEquipped || Boolean(pendingReward)}
                    onClick={(event) => equipReward(shownReward, event.currentTarget)}
                    aria-label={`${isRewardEquipped ? "Equipped" : "Equip"} ${shownReward.name}`}>
                    {isRewardEquipped ? "Equipped" : pendingReward === shownReward.id ? "Equipping..." : "Equip"}
                  </button>
                ) : <span className="profileGoalSync">Waiting for saved progress</span>
              ) : null}
              <p className="profileGoalNotice" role="status">{rewardMessage}</p>
              <ul>
                {shownRow?.goals.slice(listStart, listStart + GOAL_LIST_SIZE).map((goal, index) => (
                  <li key={goal.id} className={`${goal.isUnlocked ? "" : "isLocked"} ${goal === shownGoal ? "isShown" : ""}`}>
                    <GoalArt achievement={goal} index={listStart + index} />{goal.title}
                  </li>
                ))}
              </ul>
            </aside>

            <div className="profileGoalRows">
              {goalRows.map((row) => (
                <section key={row.key} data-category={row.key} aria-labelledby={`goals-${row.key}`}>
                  <img src={CATEGORY_ICONS[row.key]} alt="" />
                  <h3 id={`goals-${row.key}`}>{row.label}</h3>
                  <div className="profileGoalList">
                    {row.goals.map((goal, index) => (
                      <button key={goal.id} type="button" className={goal.isUnlocked ? "" : "isLocked"}
                        aria-pressed={goal === shownGoal} title={goal.title}
                        aria-label={`${goal.title}. ${goal.description} ${goal.isUnlocked ? "Earned" : "Locked"}.`}
                        onClick={(event) => showGoal(goal, event.currentTarget)}>
                        <GoalArt achievement={goal} index={index} />
                      </button>
                    ))}
                  </div>
                  <b>{row.goals.filter((goal) => goal.isUnlocked).length} / {row.goals.length}</b>
                </section>
              ))}
            </div>
          </div>

          <footer>
            <button type="button" onClick={(event) => event.currentTarget.closest(".profilePageCenter").scrollIntoView({ block: "start" })}>Back to top</button>
            {onOpenSettings ? <button type="button" onClick={(event) => onOpenSettings(event)}>Settings</button> : null}
            <button type="button" onClick={onLogout}>Log out</button>
          </footer>
        </div>
      </section>
    </div>
  )
}
