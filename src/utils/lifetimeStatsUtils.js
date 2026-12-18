import { isRankedModeEntry } from "./gameModeLabelsAndRankedFilters.js"
import { normalizeDrillStats } from "./drillStatsUtils.js"
import { ACCURACY_MIN_ATTEMPTS, CLEAN_ROUND_MIN_HITS } from "../game/achievements/achievementsList.js"

export const RECENT_HISTORY_LIMIT = 50
export const HISTORY_PAGE_SIZE = 25

export const DEFAULT_LIFETIME_STATS = {
  totalRounds: 0,
  rankedRounds: 0,
  bestStreak: 0,
  bestSingleScore: 0,
  bestRankedStreak: 0,
  bestSingleRoundAccuracy: 0,
  cleanRounds: 0,
  totalCoinsEarned: 0,
  totalHits: 0,
  totalMisses: 0,
  maxConsecutiveRankedWins: 0,
  currentConsecutiveRankedWins: 0,
  reactionRounds: 0,
  totalReactionMs: 0,
  bestReactionMs: null,
  drillStats: {},
}

function toNonNegativeNumber(value) {
  const numericValue = Number(value)
  return Number.isFinite(numericValue) ? Math.max(0, numericValue) : null
}

function toNullableReactionMs(value) {
  if (value === null || value === undefined || value === "") {
    return null
  }

  const numericValue = Number(value)
  if (!Number.isFinite(numericValue) || numericValue < 0) {
    return null
  }
  return Math.round(numericValue)
}

export function normalizeLifetimeStats(stats = {}) {
  if (!stats || typeof stats !== "object" || Array.isArray(stats)) stats = {}
  const bestReactionMs = toNullableReactionMs(stats.bestReactionMs)

  return {
    totalRounds: toNonNegativeNumber(stats.totalRounds) ?? 0,
    rankedRounds: toNonNegativeNumber(stats.rankedRounds) ?? 0,
    bestStreak: toNonNegativeNumber(stats.bestStreak) ?? 0,
    bestSingleScore: toNonNegativeNumber(stats.bestSingleScore) ?? 0,
    bestRankedStreak: toNonNegativeNumber(stats.bestRankedStreak) ?? 0,
    bestSingleRoundAccuracy: toNonNegativeNumber(stats.bestSingleRoundAccuracy) ?? 0,
    cleanRounds: toNonNegativeNumber(stats.cleanRounds) ?? 0,
    totalCoinsEarned: toNonNegativeNumber(stats.totalCoinsEarned) ?? 0,
    totalHits: toNonNegativeNumber(stats.totalHits) ?? 0,
    totalMisses: toNonNegativeNumber(stats.totalMisses) ?? 0,
    maxConsecutiveRankedWins: toNonNegativeNumber(stats.maxConsecutiveRankedWins) ?? 0,
    currentConsecutiveRankedWins: toNonNegativeNumber(stats.currentConsecutiveRankedWins) ?? 0,
    reactionRounds: toNonNegativeNumber(stats.reactionRounds) ?? 0,
    totalReactionMs: toNonNegativeNumber(stats.totalReactionMs) ?? 0,
    bestReactionMs,
    roundsThisWeek: toNonNegativeNumber(stats.roundsThisWeek) ?? 0,
    drillStats: normalizeDrillStats(stats.drillStats),
    modeBests: stats.modeBests ?? {},
  }
}

export function normalizeLoadoutStatsEntry(entry = {}) {
  const loadoutId = String(entry.loadoutId || "").trim()
  if (!loadoutId) {
    return null
  }

  return {
    loadoutId,
    loadoutName: String(entry.loadoutName || "Loadout").trim() || "Loadout",
    totalRounds: toNonNegativeNumber(entry.totalRounds) ?? 0,
    rankedRounds: toNonNegativeNumber(entry.rankedRounds) ?? 0,
    rankedWins: toNonNegativeNumber(entry.rankedWins) ?? 0,
    bestScore: toNonNegativeNumber(entry.bestScore) ?? 0,
    bestStreak: toNonNegativeNumber(entry.bestStreak) ?? 0,
    bestRankedStreak: toNonNegativeNumber(entry.bestRankedStreak) ?? 0,
    totalHits: toNonNegativeNumber(entry.totalHits) ?? 0,
    totalMisses: toNonNegativeNumber(entry.totalMisses) ?? 0,
  }
}

/**
 * Applies one completed round to lifetime counters.
 */
// A placement round's rankDelta is its placement score, not RR won, so it is
// never a win. The server marks rounds explicitly (rankedWin); older history
// without the flag falls back to a positive rankDelta.
function isRankedWin(round, rankDelta) {
  if (typeof round?.rankedWin === "boolean") return round.rankedWin
  return rankDelta > 0
}

export function applyRoundToLifetimeStats(stats = {}, round = {}) {
  const normalizedStats = normalizeLifetimeStats(stats)
  const hits = toNonNegativeNumber(round.hits) ?? 0
  const misses = toNonNegativeNumber(round.misses) ?? 0
  const score = toNonNegativeNumber(round.score) ?? 0
  const bestStreak = toNonNegativeNumber(round.bestStreak) ?? 0
  const coinsEarned = toNonNegativeNumber(round.coinsEarned) ?? 0
  const attempts = hits + misses
  const avgReactionMs = toNullableReactionMs(round.avgReactionMs)
  const bestReactionMs = toNullableReactionMs(round.bestReactionMs)
  const isRanked = isRankedModeEntry(round)
  const rankDelta = Number.isFinite(Number(round.rankDelta)) ? Number(round.rankDelta) : 0

  let currentConsecutiveRankedWins = normalizedStats.currentConsecutiveRankedWins
  if (isRanked) {
    if (isRankedWin(round, rankDelta)) {
      currentConsecutiveRankedWins += 1
    } else {
      currentConsecutiveRankedWins = 0
    }
  }

  return {
    ...normalizedStats,
    totalRounds: normalizedStats.totalRounds + 1,
    rankedRounds: normalizedStats.rankedRounds + (isRanked ? 1 : 0),
    bestStreak: Math.max(normalizedStats.bestStreak, bestStreak),
    bestSingleScore: Math.max(normalizedStats.bestSingleScore, score),
    bestRankedStreak: isRanked
      ? Math.max(normalizedStats.bestRankedStreak, bestStreak)
      : normalizedStats.bestRankedStreak,
    bestSingleRoundAccuracy: attempts >= ACCURACY_MIN_ATTEMPTS
      ? Math.max(
          normalizedStats.bestSingleRoundAccuracy,
          // Floored, not rounded: this feeds the 90%+/95%+ achievements, and
          // 94.7% must not count as 95%.
          Math.floor((hits / attempts) * 100)
        )
      : normalizedStats.bestSingleRoundAccuracy,
    cleanRounds: misses === 0 && hits >= CLEAN_ROUND_MIN_HITS
      ? normalizedStats.cleanRounds + 1
      : normalizedStats.cleanRounds,
    totalCoinsEarned: normalizedStats.totalCoinsEarned + coinsEarned,
    totalHits: normalizedStats.totalHits + hits,
    totalMisses: normalizedStats.totalMisses + misses,
    currentConsecutiveRankedWins,
    maxConsecutiveRankedWins: Math.max(
      normalizedStats.maxConsecutiveRankedWins,
      currentConsecutiveRankedWins
    ),
    reactionRounds: avgReactionMs !== null
      ? normalizedStats.reactionRounds + 1
      : normalizedStats.reactionRounds,
    totalReactionMs: avgReactionMs !== null
      ? normalizedStats.totalReactionMs + avgReactionMs
      : normalizedStats.totalReactionMs,
    bestReactionMs: bestReactionMs === null
      ? normalizedStats.bestReactionMs
      : normalizedStats.bestReactionMs === null
        ? bestReactionMs
        : Math.min(normalizedStats.bestReactionMs, bestReactionMs),
  }
}

/**
 * Applies one completed round to per-build counters.
 */
export function applyRoundToLoadoutStats(stats = {}, round = {}) {
  const loadoutId = String(round?.loadoutSnapshot?.loadoutId || round?.loadoutId || "").trim()
  if (!loadoutId) {
    return stats
  }

  // The newest name wins, so a renamed build shows its current name.
  const normalizedStats = normalizeLoadoutStatsEntry({
    ...stats,
    loadoutId,
    loadoutName: round?.loadoutSnapshot?.loadoutName || round?.loadoutName || stats?.loadoutName || "Loadout",
  }) ?? normalizeLoadoutStatsEntry({ loadoutId })

  const hits = toNonNegativeNumber(round.hits) ?? 0
  const misses = toNonNegativeNumber(round.misses) ?? 0
  const score = toNonNegativeNumber(round.score) ?? 0
  const bestStreak = toNonNegativeNumber(round.bestStreak) ?? 0
  const isRanked = isRankedModeEntry(round)
  const rankDelta = Number.isFinite(Number(round.rankDelta)) ? Number(round.rankDelta) : 0

  return {
    ...normalizedStats,
    totalRounds: normalizedStats.totalRounds + 1,
    rankedRounds: normalizedStats.rankedRounds + (isRanked ? 1 : 0),
    rankedWins: normalizedStats.rankedWins + (isRanked && isRankedWin(round, rankDelta) ? 1 : 0),
    bestScore: Math.max(normalizedStats.bestScore, score),
    bestStreak: Math.max(normalizedStats.bestStreak, bestStreak),
    bestRankedStreak: isRanked
      ? Math.max(normalizedStats.bestRankedStreak, bestStreak)
      : normalizedStats.bestRankedStreak,
    totalHits: normalizedStats.totalHits + hits,
    totalMisses: normalizedStats.totalMisses + misses,
  }
}

/**
 * Rebuilds lifetime counters by scanning a chronological round list.
 */
export function buildLifetimeStatsFromRounds(rounds = []) {
  const timestamp = (round) => {
    const value = round.playedAtIso ?? round.playedAt
    if (value === null || value === undefined || value === "") return 0
    const parsed = typeof value === "number" ? value : Date.parse(value)
    return Number.isFinite(parsed) ? parsed : 0
  }
  const chronologicalRounds = (Array.isArray(rounds) ? rounds : [])
    .filter((round) => round && typeof round === "object" && !Array.isArray(round))
    .sort((leftRound, rightRound) => timestamp(leftRound) - timestamp(rightRound))

  return chronologicalRounds.reduce(
    (stats, round) => applyRoundToLifetimeStats(stats, round),
    normalizeLifetimeStats({})
  )
}

/**
 * Achievement-facing stats derived from durable lifetime counters.
 */
export function buildAchievementStatsFromLifetime({
  lifetimeStats = {},
  levelProgress = {},
  coins = 0,
} = {}) {
  const normalizedLifetimeStats = normalizeLifetimeStats(lifetimeStats)
  const normalizedLevel = toNonNegativeNumber(levelProgress?.level) ?? 1

  return {
    level: Math.max(1, normalizedLevel),
    currentCoins: toNonNegativeNumber(coins) ?? 0,
    totalRounds: normalizedLifetimeStats.totalRounds,
    rankedRounds: normalizedLifetimeStats.rankedRounds,
    bestStreak: normalizedLifetimeStats.bestStreak,
    totalCoinsEarned: normalizedLifetimeStats.totalCoinsEarned,
    cleanRounds: normalizedLifetimeStats.cleanRounds,
    bestSingleRoundAccuracy: normalizedLifetimeStats.bestSingleRoundAccuracy,
    bestRankedStreak: normalizedLifetimeStats.bestRankedStreak,
    bestSingleScore: normalizedLifetimeStats.bestSingleScore,
    maxConsecutiveRankedWins: normalizedLifetimeStats.maxConsecutiveRankedWins,
  }
}

export function buildCareerReactionStatsFromLifetime(lifetimeStats = {}) {
  const normalizedLifetimeStats = normalizeLifetimeStats(lifetimeStats)

  return {
    avgReactionMs: normalizedLifetimeStats.reactionRounds > 0
      ? Math.round(
          normalizedLifetimeStats.totalReactionMs / normalizedLifetimeStats.reactionRounds
        )
      : null,
    bestReactionMs: normalizedLifetimeStats.bestReactionMs,
  }
}

export function buildPlayerLeaderboardStatsFromLifetime(lifetimeStats = {}) {
  const normalizedLifetimeStats = normalizeLifetimeStats(lifetimeStats)
  const totalAttempts = normalizedLifetimeStats.totalHits + normalizedLifetimeStats.totalMisses

  return {
    bestScore: normalizedLifetimeStats.bestSingleScore,
    bestStreak: normalizedLifetimeStats.bestStreak,
    accuracyPercent: totalAttempts > 0
      ? Math.round((normalizedLifetimeStats.totalHits / totalAttempts) * 100)
      : 0,
  }
}

export function buildProfileStatsFromLifetime(lifetimeStats = {}) {
  const normalizedLifetimeStats = normalizeLifetimeStats(lifetimeStats)
  const roundsThisWeek = normalizedLifetimeStats.roundsThisWeek

  const totalAttempts = normalizedLifetimeStats.totalHits + normalizedLifetimeStats.totalMisses

  return {
    totalRounds: normalizedLifetimeStats.totalRounds,
    rankedRounds: normalizedLifetimeStats.rankedRounds,
    bestScore: normalizedLifetimeStats.bestSingleScore,
    bestStreak: normalizedLifetimeStats.bestStreak,
    accuracyPercent: totalAttempts > 0
      ? Math.round((normalizedLifetimeStats.totalHits / totalAttempts) * 100)
      : 0,
    roundsThisWeek,
  }
}
