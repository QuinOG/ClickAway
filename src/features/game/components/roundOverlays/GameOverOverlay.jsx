import { CoinIcon, GemIcon, ModeEmblem, PartEmblem, PowerEmblem } from "../../../../components/art/GameIcons.jsx"
import { motion } from "motion/react"
import { useEffect, useMemo, useRef } from "react"
import { Link } from "react-router-dom"

import { buildLoadoutPresentation } from "../../../../constants/buildcraftPresentation.js"
import { getDifficultyById as getModeById } from "../../../../constants/gameModesConfig.js"
import { UNLOCK_WALL_PARTS } from "../../../../utils/unlockWallUtils.js"
import { getRequiredXpForLevel } from "../../../../utils/progressionUtils.js"
import { getNextRoundGoal } from "../../../../utils/nextRoundGoal.js"
import { ACHIEVEMENTS } from "../../../../game/achievements/achievementsList.js"
import { REWARD_BY_ACHIEVEMENT } from "../../../../game/achievements/rewards.js"
import { formatRoundTime } from "../../../../utils/roundTime.js"
import { SHOP_ITEMS } from "../../../../constants/shopCatalog.js"
import { getNewlyAffordableShopItem } from "../../../../utils/shopUtils.js"
import { useCountUpNumber, usePrefersReducedMotion } from "./gameRoundOverlayMotionHooks.js"
import "./hotStreakResults.css"

const MotionDiv = motion.div
const MotionSection = motion.section

function getCardVariants(prefersReducedMotion) {
  if (prefersReducedMotion) {
    return {
      hidden: { opacity: 1, y: 0, scale: 1 },
      visible: { opacity: 1, y: 0, scale: 1 },
      exit: { opacity: 1, y: 0, scale: 1 },
    }
  }

  // The poster's own layers pop in (hotStreakResults.css), so the card only fades.
  return {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { duration: 0.2, ease: "easeOut" } },
    exit: { opacity: 0, y: -16, transition: { duration: 0.2, ease: [0.4, 0, 1, 1] } },
  }
}

function getGameOverTone({ hits, misses, accuracy, bestStreak }) {
  const accuracyValue = Number.parseInt(String(accuracy).replace("%", ""), 10)
  const normalizedAccuracy = Number.isFinite(accuracyValue) ? accuracyValue : 0

  if (normalizedAccuracy >= 90 && bestStreak >= 10) return "elite"
  if (hits >= misses && normalizedAccuracy >= 65) return "steady"
  return "recovery"
}

function formatNumber(value = 0) {
  return Number(value).toLocaleString()
}

function formatCount(value, singular, plural) {
  return `${formatNumber(value)} ${Number(value) === 1 ? singular : plural}`
}

function formatReactionTime(value) {
  const normalizedValue = Number(value)
  if (!Number.isFinite(normalizedValue) || normalizedValue <= 0) return "\u2014"
  return `${Math.round(normalizedValue)} ms`
}

const MODE_EMBLEM_TONES = { easy: "practice", normal: "casual", hard: "ranked" }

const clampRating = (value) => Math.max(0, Math.min(10, Math.round(value)))

function getRoundGrade(average) {
  if (average >= 9) return "S"
  if (average >= 7.5) return "A"
  if (average >= 6) return "B"
  if (average >= 4) return "C"
  return "D"
}

// Use the same performance ratings for the grade; details show plain values.
function getPerformanceStats({ accuracy, bestStreak, avgReactionMs, bestReactionMs, score, bestScore }) {
  const accuracyValue = Number.parseFloat(String(accuracy).replace("%", "")) || 0
  const avgMs = Number(avgReactionMs)
  const bestMs = Number(bestReactionMs)
  const normalizedBest = Math.max(0, Number(bestScore) || 0)
  const stats = [
    { label: "Accuracy", value: accuracy, rating: clampRating(accuracyValue / 10) },
    { label: "Streak", value: bestStreak, rating: clampRating(bestStreak / 2) },
    { label: "Avg reaction", value: formatReactionTime(avgReactionMs), rating: avgMs > 0 ? clampRating((650 - avgMs) / 45) : 0 },
    { label: "Best reaction", value: formatReactionTime(bestReactionMs), rating: bestMs > 0 ? clampRating((520 - bestMs) / 35) : 0 },
  ]
  if (normalizedBest) stats.push({ label: "Vs best", value: `${Math.round((score / normalizedBest) * 100)}%` })
  return stats
}

function OutcomeInstruments({ stats }) {
  return (
    <dl className="resultStatList" aria-label="Round performance details">
      {stats.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  )
}

// The next Armory part the level track pays out, so every round points at a
// concrete reward. If this round crossed that level, it reads as unlocked.
// Where the round's XP actually lands. Early levels are cheap, so one round can
// cross several of them.
function getLevelAfterRound(level, xpIntoLevel, earned) {
  let reachedLevel = Math.max(1, Number(level) || 1)
  let remaining = Math.max(0, Number(xpIntoLevel) || 0) + Math.max(0, Number(earned) || 0)
  while (remaining >= getRequiredXpForLevel(reachedLevel)) {
    remaining -= getRequiredXpForLevel(reachedLevel)
    reachedLevel += 1
  }
  return {
    reachedLevel,
    xpIntoReachedLevel: remaining,
    xpToNextLevel: getRequiredXpForLevel(reachedLevel) - remaining,
  }
}

function XpTally({ level, xpIntoLevel, earned, prefersReducedMotion }) {
  const { reachedLevel, xpIntoReachedLevel, xpToNextLevel: remaining } = getLevelAfterRound(level, xpIntoLevel, earned)
  const percent = xpIntoReachedLevel / getRequiredXpForLevel(reachedLevel) * 100
  return (
    <span className="gameOverXpTally" aria-label={`Level ${level} progress`}>
      <span className="gameOverXpTallyHeader"><b>Lv {reachedLevel}</b><small> · {formatNumber(remaining)} XP to {reachedLevel + 1}</small></span>
      <span className="gameOverXpTallyTrack"><MotionDiv className="gameOverXpTallyGain" initial={false} animate={{ width: `${percent}%` }} transition={{ duration: prefersReducedMotion ? 0 : 0.3 }} /></span>
    </span>
  )
}

export function GameOverOverlay({
  roundTiming,
  newAchievementIds = [],
  suggestedDrill,
  score,
  hits,
  bullseyes = 0,
  goldHits = 0,
  misses,
  bestStreak,
  accuracy,
  modeLabel,
  allowsCoinRewards = false,
  allowsLevelProgression = false,
  allowsRankProgression = false,
  selectedModeId,
  bestScore = 0,
  avgReactionMs = null,
  bestReactionMs = null,
  loadoutSnapshot = null,
  loadoutPresentation = null,
  primaryActionLabel = "Play Again",
  onPrimaryAction,
  roundCoinsEarned = 0,
  roundXpEarned = 0,
  roundDailyBonusXp = 0,
  roundDailyGoals = null,
  dailyGoals = null,
  preview = false,
  roundRankDelta = 0,
  rankEventLabel = null,
  placementLabel = null,
  recordingDuel = false,
  isDuel,
  verified = true,
  completedChallenge,
  drillGoal,
  atInputLimit,
  roundSaveStatus = "idle",
  roundSaveError = "",
  roundSaveNote = "",
  playerLevel = 1,
  playerXpIntoLevel = 0,
  playerCoins = null,
  ownedItemIds = [],
  secondaryActionLabel = null,
  onSecondaryAction = null,
}) {
  const prefersReducedMotion = usePrefersReducedMotion()
  const primaryActionRef = useRef(null)
  const cardVariants = useMemo(() => getCardVariants(prefersReducedMotion), [prefersReducedMotion])

  const isPracticeMode = !allowsCoinRewards && !allowsLevelProgression && !allowsRankProgression
  const isRoundSaved = roundSaveStatus === "saved"
  const showRoundRewards = (isRoundSaved && verified) || roundSaveStatus === "saving"
  const headlineValue = drillGoal?.resultValue ?? formatNumber(score)
  const isNewBestScore = isRoundSaved && verified && !drillGoal && score > bestScore
  const rivalScore = Number(completedChallenge?.replayScore)
  const hasVerdict = isRoundSaved && completedChallenge?.status === "completed" && completedChallenge.replayScore != null
    && typeof completedChallenge.challengerWon === "boolean" && Number.isFinite(rivalScore)
  const verdict = hasVerdict ? (completedChallenge.challengerWon ? "You lost" : "You won!") : null
  const drillOutcome = drillGoal?.isComplete ? "Goal met!" : drillGoal?.isBaseline && drillGoal.hasMetric ? "Baseline" : "Drill complete"
  const resolvedLoadoutPresentation = useMemo(
    () => loadoutPresentation ?? (
      loadoutSnapshot
        ? buildLoadoutPresentation(getModeById(selectedModeId), loadoutSnapshot)
        : null
    ),
    [loadoutPresentation, loadoutSnapshot, selectedModeId]
  )

  // Waits for the save so the XP it counts is what the server awarded.
  const nextRoundGoal = isRoundSaved && !isPracticeMode
    ? getNextRoundGoal({
      score,
      bestScore,
      countsLevelProgress: allowsLevelProgression,
      level: playerLevel,
      xpIntoLevel: playerXpIntoLevel,
      earnedXp: roundXpEarned,
      // A plain next round earns neither the daily bonus nor goal rewards.
      nextRoundXp: roundXpEarned - roundDailyBonusXp - (Number(roundDailyGoals?.xp) || 0),
      dailyGoals,
      roundDailyGoals,
      round: { modeId: selectedModeId, hits, misses, bestStreak },
    })
    : null

  // Waits for the save so the coins counted are the server's total (daily goal
  // coins included); an unknown balance can't tell what the round changed.
  const nowAffordableItem = isRoundSaved && allowsCoinRewards && playerCoins !== null
    ? getNewlyAffordableShopItem(SHOP_ITEMS, {
      coinsBefore: playerCoins,
      coinsAfter: Number(playerCoins) + Number(roundCoinsEarned),
      ownedItemIds,
    })
    : null

  const tone = getGameOverTone({ hits, misses, accuracy, bestStreak })
  useEffect(() => {
    const timeoutId = window.setTimeout(
      () => primaryActionRef.current?.focus({ preventScroll: true }),
      prefersReducedMotion ? 0 : 400
    )
    return () => window.clearTimeout(timeoutId)
  }, [prefersReducedMotion])

  // Matches the poster's score count: starts with the pop, eases out over 550 ms.
  const animatedScore = useCountUpNumber(score, {
    durationMs: 550,
    delayMs: 200,
    disabled: prefersReducedMotion,
  })
  const stats = getPerformanceStats({ accuracy, bestStreak, avgReactionMs, bestReactionMs, score, bestScore })
  const performance = stats.filter(stat => stat.rating != null)
  const grade = getRoundGrade(performance.reduce((sum, stat) => sum + stat.rating, 0) / performance.length)
  const achievements = ACHIEVEMENTS.filter(item => newAchievementIds.includes(item.id)).reverse()
  const firstReward = REWARD_BY_ACHIEVEMENT[achievements[0]?.id]
  const featuredUnlock = firstReward && ownedItemIds?.includes(firstReward.id) ? firstReward.name : achievements[0]?.title
  const firstScore = isRoundSaved && verified && !drillGoal && !isDuel && !bestScore && score > 0
  const closeToThreshold = allowsRankProgression && !placementLabel && hits >= 14 && hits / (hits + misses) >= 0.85 && hits / (hits + misses) < 0.9
  const coaching = isRoundSaved && verified && (closeToThreshold ? "Reach 90% accuracy for a better rating bonus." : suggestedDrill && allowsRankProgression ? "Try " + suggestedDrill + " in Practice." : null)
  const reachedLevel = getLevelAfterRound(playerLevel, playerXpIntoLevel, roundXpEarned).reachedLevel
  const unlockedParts = allowsLevelProgression ? [...UNLOCK_WALL_PARTS]
    .filter((part) => part.unlockLevel > playerLevel && part.unlockLevel <= reachedLevel)
    .sort((a, b) => b.unlockLevel - a.unlockLevel) : []
  const unlockedPart = unlockedParts[0]
  const events = []
  if (atInputLimit) events.push(<span key="limit">Round complete. Input limit reached.</span>)
  if (isRoundSaved && verified && !isPracticeMode) {
    if (allowsRankProgression && (placementLabel || rankEventLabel)) events.push(<span key="rank">{placementLabel ? `${placementLabel} · ${roundRankDelta} / 20 points` : rankEventLabel}</span>)
    if (allowsRankProgression && hits < (placementLabel ? 10 : 14)) {
      events.push(<span key="participation">{placementLabel ? "Placement points scale up to 10 hits." : "Low hit count reduced your rating change."}</span>)
    }
    for (const goal of roundDailyGoals?.goals ?? []) {
      events.push(<span key={`goal-${goal.id}`}>Daily goal done: {goal.label} · +{formatNumber(goal.reward?.coins || 0)} coins</span>)
    }
    if (!events.length && nowAffordableItem) events.push(<span key="shop" className="gameOverNowAffordable">Now affordable: {nowAffordableItem.name} · <Link to="/shop" aria-label={`Open Shop to buy ${nowAffordableItem.name}`}>Shop</Link></span>)
  }

  const mode = getModeById(selectedModeId)
  const modeTag = roundTiming ? modeLabel + " / " + formatRoundTime(roundTiming, mode.durationSeconds) : mode?.isTimedRound && mode.durationSeconds ? `${modeLabel} / ${mode.durationSeconds} sec` : modeLabel
  const posterStats = [
    { label: "Accuracy", value: accuracy },
    { label: "Best streak", value: formatNumber(bestStreak) },
    { label: "Avg reaction", value: formatReactionTime(avgReactionMs) },
    { label: "Grade", value: grade },
  ]
  const hasSecondaryAction = Boolean(secondaryActionLabel && onSecondaryAction)

  // Hot streak 01 results, docs/mockups/loop-round-3.html. Visible text is the
  // poster copy; hidden copy keeps the plain-language result for screen readers.
  return (
    <MotionSection
      className={`gameOverCard hotStreakResults difficultyMood-${selectedModeId} gameOverTone-${tone} ${isNewBestScore ? "isPersonalBest" : ""} ${prefersReducedMotion ? "" : "isAnimated"}`}
      aria-labelledby="game-over-title" variants={cardVariants} initial="hidden" animate="visible" exit="exit">
      <div className="hsrBackdrop" aria-hidden="true">
        <div className="hsrStreak" />
        <div className="hsrBlast" />
        <div className="hsrResultFlash" />
      </div>
      <div className="hsrPanel">
        <p className="hsrTag gameOverEyebrow"><ModeEmblem tone={MODE_EMBLEM_TONES[selectedModeId]} size={28} />{drillGoal && roundTiming ? drillGoal.label + " / " + formatRoundTime(roundTiming) : drillGoal?.label ?? modeTag}</p>
        <div className="hsrRace">
          <div className="hsrHeadline">
            <h2 id="game-over-title" className="hsrTitle" aria-label={verdict ?? (drillGoal ? drillOutcome : firstScore ? "First score" : "Round Complete")}>
              <span aria-hidden="true">{verdict ?? (drillGoal ? drillOutcome : firstScore ? "First score" : isNewBestScore ? "New best!" : "Round complete")}</span>
            </h2>
            <div className="hsrScore gameOverScorePanel" aria-label={drillGoal ? `${drillGoal.label} result ${headlineValue}` : `Final score ${score}`}>
              <p className="hsrScoreValue gameOverScoreValue" aria-hidden="true" style={{ "--hs-chars": headlineValue.length }}>{drillGoal ? headlineValue : formatNumber(animatedScore)}</p>
            </div>
            <p className="hsrGain resultBest">
              {isDuel ? (
                <span role="status">{hasVerdict
                  ? `${score} vs ${rivalScore}. ${score === rivalScore ? "You win ties." : `Margin ${Math.abs(score - rivalScore)}`}`
                  : isRoundSaved ? "Check Duels for the final verdict." : roundSaveStatus === "failed" ? "Duel result unavailable" : "Duel result pending"}</span>
              ) : drillGoal ? <span>{drillGoal.progressLabel}</span> : !score && !bestScore ? <span>Aim for your first point</span> : firstScore ? <span>Beat {formatNumber(score)} next round</span> : isNewBestScore ? (
                <>
                  <span className="hsrSrOnly">New personal best. </span>
                  <span className="hsrSrOnly">+{formatNumber(score - bestScore)} over your previous best</span>
                  <b aria-hidden="true">+{formatNumber(score - bestScore)}</b>
                  <span aria-hidden="true">Previous best {formatNumber(bestScore)}</span>
                </>
              ) : <span>Personal best {formatNumber(bestScore)}</span>}
            </p>
          </div>
          <dl className="hsrStats" aria-label="Round summary">
            {posterStats.map(({ label, value }) => <div key={label} className={label === "Grade" ? "hsrGrade" : undefined}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
        </div>
        {showRoundRewards && !isPracticeMode ? (
          <div className="hsrRewards gameOverRewards" aria-label="Round rewards">
            {allowsCoinRewards ? <span className={`gameOverReward isCoins ${isRoundSaved ? "" : "isPending"}`}><CoinIcon size={28} /><strong>+{formatNumber(roundCoinsEarned)}</strong><small>coins{isRoundSaved ? null : <span className="resultPendingTag"> pending</span>}</small></span> : null}
            {allowsLevelProgression ? <span className={`gameOverReward isXp ${isRoundSaved ? "" : "isPending"}`}><GemIcon size={28} /><strong>+{formatNumber(roundXpEarned)}</strong><small>XP{isRoundSaved ? null : <span className="resultPendingTag"> pending</span>}</small></span> : null}
            {allowsLevelProgression ? <XpTally level={playerLevel} xpIntoLevel={playerXpIntoLevel} earned={roundXpEarned} prefersReducedMotion={prefersReducedMotion} /> : null}
            {allowsRankProgression ? <span className="resultRank">{isRoundSaved && !placementLabel ? `${roundRankDelta > 0 ? "+" : ""}${formatNumber(roundRankDelta)} RR` : ""}</span> : null}
            <span className="resultSave" role="status">{!isRoundSaved ? "Saving round…" : ""}</span>
          </div>
        ) : null}
        {events.length ? <div className="hsrEvents resultEvents" aria-label="Round events">{events.slice(0, 2).map((event) => <p key={event.key}>{event}</p>)}</div> : null}
        {isRoundSaved && unlockedPart ? (
          <div className="hsrUnlock resultUnlock">
            {unlockedPart.kind === "power" ? <PowerEmblem powerupId={unlockedPart.id} size={56} /> : <PartEmblem partId={unlockedPart.id} slotId={unlockedPart.slotId} size={56} />}
            <div><p className="resultUnlockLabel">{unlockedParts.length > 1 ? `${unlockedParts.length} new parts` : "New Armory part"}</p><strong>{unlockedPart.label}</strong></div>
            <Link className="resultEquip" to={unlockedPart.kind === "power" ? `/armory?step=hotbar&powerSlot=1&part=${encodeURIComponent(unlockedPart.id)}` : `/armory?step=passives&lane=${encodeURIComponent(unlockedPart.slotId)}&part=${encodeURIComponent(unlockedPart.id)}`} aria-label={`Unlocked ${unlockedPart.label}. Open Armory`}>Open Armory <span aria-hidden="true">›</span></Link>
          </div>
        ) : null}
        {isRoundSaved && !verified ? <p className="hsrNote gameOverPracticeNote">Saved to History only. Records and rewards are unchanged.</p> : isPracticeMode ? <p className="hsrNote gameOverPracticeNote">{isRoundSaved ? "Practice result recorded." : "Practice round complete."} No coins, XP, or RR earned.</p> : null}
        {(isRoundSaved || roundSaveStatus === "idle") && roundSaveNote ? <p className="hsrNote gameOverPracticeNote" role={isRoundSaved ? "status" : undefined}>{roundSaveNote}</p> : null}
        {roundSaveStatus === "checking" ? <p className="hsrNote gameOverSaveStatus" role="status">Checking your result. You can keep playing.</p> : null}
        {roundSaveStatus === "unconfirmed" ? <p className="hsrNote gameOverSaveStatus" role="status">{roundSaveError} <Link to="/history">View History</Link></p> : null}
        {roundSaveStatus === "failed" ? <p className="hsrNote gameOverSaveStatus isFailed" role="alert">This round couldn't be saved, so its rewards weren't added.{roundSaveError ? ` ${roundSaveError}` : ""}</p> : null}
        <div className="hsrActions gameOverActions">
          <div className={`hsrButtons ${hasSecondaryAction ? "hasSecondary" : ""}`}>
            {hasSecondaryAction ? <button className="hsrButton hsrButtonGhost resultSecondary" type="button" onClick={onSecondaryAction}>{secondaryActionLabel}</button> : null}
            <button ref={preview ? undefined : primaryActionRef} className="hsrButton hsrButtonPrimary" type="button" onClick={onPrimaryAction}><span className="hsrPlayGlyph" aria-hidden="true">▶</span>{primaryActionLabel}</button>
          </div>
          {isRoundSaved && achievements.length > 0 ? (
            <details className="hsrAchievements">
              <summary>{featuredUnlock} unlocked{achievements.length > 1 && " +" + (achievements.length - 1)}</summary>
              <ul>{achievements.map(item => {
                const prize = REWARD_BY_ACHIEVEMENT[item.id]
                if (!prize || !ownedItemIds?.includes(prize.id)) {
                  return <li key={item.id}><strong>{item.title}</strong> · {item.description}</li>
                }
                return <li key={item.id}><Link to="/shop" state={{ rewardId: prize.id, returnTo: "/game" }}>
                  <img src={prize.imageSrc} width="36" height="36" alt="" />
                  {item.title} · View {prize.name} ›
                </Link></li>
              })}</ul>
            </details>
          ) : null}
          <div className="hsrMeta resultFooter">
            {drillGoal ? <p className="gameOverNextGoal">{drillGoal.isComplete ? "Try to beat your result" : "Retry to improve your drill result"}</p> : isDuel ? <p className="gameOverNextGoal">Solo rounds do not repeat this duel.</p> : recordingDuel && isRoundSaved && verified && hits + misses > 0 && selectedModeId !== "easy" ? (
              <Link className="resultDuelReturn" to="/challenges?resumeDuel=1">Back to duel draft</Link>
            ) : (
              <p className="gameOverNextGoal" data-goal={nextRoundGoal?.kind}>Next round · {coaching || nextRoundGoal?.text || (!score && !bestScore ? "Hit the first target in the center." : `Push for ${formatNumber(Math.max(score, bestScore) + 1)} points`)}</p>
            )}
            <details className="resultDetails">
              <summary>Round details <span aria-hidden="true">+</span></summary>
              <div className="resultBreakdown">
                {drillGoal ? <p>Final score {formatNumber(score)}</p> : null}
                <p>{formatCount(hits, "hit", "hits")} · {formatCount(misses, "miss", "misses")} · {formatCount(bullseyes, "bullseye", "bullseyes")} · {formatNumber(goldHits)} gold</p>
                {loadoutSnapshot?.loadoutName ? <p>{loadoutSnapshot.loadoutName}{resolvedLoadoutPresentation?.titleLine ? ` · ${resolvedLoadoutPresentation.titleLine}` : ""}</p> : null}
                <OutcomeInstruments stats={stats} />
                {isRoundSaved && unlockedParts.length > 1 ? <p>Unlocked {unlockedParts.map((part) => <Link key={part.id} className="resultHistoryLink" to={`/armory?part=${encodeURIComponent(part.id)}`}>{part.label} </Link>)}</p> : null}
                {isRoundSaved ? <Link className="resultHistoryLink" to="/history">View match history</Link> : null}
              </div>
            </details>
          </div>
        </div>
      </div>
    </MotionSection>
  )
}
