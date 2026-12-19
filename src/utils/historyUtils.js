import { RECENT_HISTORY_LIMIT } from "../constants/historyConstants.js"
import {
  calculateAccuracyPercent,
  normalizePercentValue,
} from "./gameMath.js"

function normalizeLoadoutSnapshot(snapshot = {}) {
  const candidateSnapshot = snapshot?.loadoutId || snapshot?.loadoutName
    ? snapshot
    : {
        loadoutId: snapshot.loadoutId ?? snapshot.id ?? "",
        loadoutName: snapshot.loadoutName ?? snapshot.name ?? "",
        moduleIds: snapshot.moduleIds,
        powerupIds: snapshot.powerupIds,
      }
  const nextModuleIds = candidateSnapshot?.moduleIds ?? {}
  const nextPowerupIds = Array.isArray(candidateSnapshot?.powerupIds)
    ? candidateSnapshot.powerupIds
        .map((powerupId) => String(powerupId || "").trim())
        .filter(Boolean)
        .slice(0, 3)
    : []

  const loadoutId = String(candidateSnapshot?.loadoutId || "")
  const loadoutName = String(candidateSnapshot?.loadoutName || "").trim()

  if (!loadoutId && !loadoutName && !nextPowerupIds.length) {
    return null
  }

  return {
    loadoutId,
    loadoutName: loadoutName || "Loadout",
    moduleIds: {
      tempoCoreId: String(nextModuleIds.tempoCoreId || ""),
      streakLensId: String(nextModuleIds.streakLensId || ""),
      powerRigId: String(nextModuleIds.powerRigId || ""),
    },
    powerupIds: nextPowerupIds,
  }
}

function formatRelativeTime(value, unit) {
  const normalizedValue = Math.max(1, Math.floor(value))
  const suffix = normalizedValue === 1 ? "" : "s"
  return `${normalizedValue} ${unit}${suffix} ago`
}

function normalizeReactionMetric(value) {
  // A round with no hits has no reaction time; Number(null) would make it 0ms.
  if (value === null || value === undefined || value === "") return null
  const numericValue = Number(value)
  if (!Number.isFinite(numericValue) || numericValue < 0) {
    return null
  }

  return Math.round(numericValue)
}

function normalizeNonNegativeNumber(value) {
  return Math.max(0, Number(value) || 0)
}

function normalizePlayedAtIso(value, fallbackDate = new Date()) {
  const parsedDate = value ? new Date(value) : fallbackDate
  return Number.isNaN(parsedDate.getTime())
    ? fallbackDate.toISOString()
    : parsedDate.toISOString()
}

export function normalizeHistoryEntry(entry = {}, index = 0) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) entry = {}
  const fallbackDate = new Date(Date.now() - index)
  const playedAtIso = normalizePlayedAtIso(
    entry.playedAtIso ?? entry.playedAt,
    fallbackDate
  )
  const hits = normalizeNonNegativeNumber(entry.hits)
  const misses = normalizeNonNegativeNumber(entry.misses)
  const loadoutSnapshot = normalizeLoadoutSnapshot(
    entry.loadoutSnapshot ?? {
      loadoutId: entry.loadoutId,
      loadoutName: entry.loadoutName,
      moduleIds: {
        tempoCoreId: entry.tempoCoreId,
        streakLensId: entry.streakLensId,
        powerRigId: entry.powerRigId,
      },
      powerupIds: [
        entry.powerupSlot1Id,
        entry.powerupSlot2Id,
        entry.powerupSlot3Id,
      ],
    }
  )

  return {
    id: String(entry.id || `r-${Date.parse(playedAtIso)}-${index}`),
    playedAtIso,
    score: normalizeNonNegativeNumber(entry.score),
    hits,
    misses,
    bestStreak: normalizeNonNegativeNumber(entry.bestStreak),
    accuracyPercent: normalizePercentValue(
      entry.accuracyPercent ?? calculateAccuracyPercent(hits, misses)
    ),
    durationMs: normalizeReactionMetric(entry.durationMs),
    bonusMs: normalizeReactionMetric(entry.bonusMs),
    avgReactionMs: hits > 0 ? normalizeReactionMetric(entry.avgReactionMs) : null,
    bestReactionMs: hits > 0 ? normalizeReactionMetric(entry.bestReactionMs) : null,
    coinsEarned: normalizeNonNegativeNumber(entry.coinsEarned),
    modeId: String(entry.modeId || entry.difficultyId || ""),
    difficultyId: String(entry.modeId || entry.difficultyId || ""),
    progressionMode: String(entry.progressionMode || ""),
    xpEarned: normalizeNonNegativeNumber(entry.xpEarned),
    rankDelta: Number.isFinite(Number(entry.rankDelta)) ? Number(entry.rankDelta) : 0,
    rankResultKind: ["rr", "placement"].includes(entry.rankResultKind) ? entry.rankResultKind : null,
    loadoutSnapshot,
  }
}

/**
 * Builds the display label used on the History page.
 * @param {Date} playedDate
 * @returns {string}
 */
export function formatPlayedAtLabel(playedDate) {
  if (!(playedDate instanceof Date) || Number.isNaN(playedDate.getTime())) return "\u2014"
  const now = new Date()
  const elapsedMs = Math.max(0, now.getTime() - playedDate.getTime())
  const elapsedMinutes = elapsedMs / (1000 * 60)
  const elapsedHours = elapsedMinutes / 60

  if (elapsedMinutes < 1) {
    return "Just now"
  }

  if (elapsedHours < 1) {
    return formatRelativeTime(elapsedMinutes, "minute")
  }

  if (elapsedHours < 24) {
    return formatRelativeTime(elapsedHours, "hour")
  }

  const elapsedDays = elapsedHours / 24
  if (elapsedDays < 30) {
    return formatRelativeTime(elapsedDays, "day")
  }

  const elapsedMonths = elapsedDays / 30
  if (elapsedMonths < 12) {
    return formatRelativeTime(elapsedMonths, "month")
  }

  return formatRelativeTime(elapsedDays / 365, "year")
}

/**
 * Creates one history record from round-end values.
 * @param {Object} roundSummary
 * @param {number} roundSummary.score
 * @param {number} roundSummary.hits
 * @param {number} roundSummary.misses
 * @param {number} roundSummary.bestStreak
 * @param {number} roundSummary.coinsEarned
 * @param {string} roundSummary.modeId
 * @param {string} roundSummary.difficultyId
 * @returns {Object}
 */
export function createHistoryEntry({
  score = 0,
  hits = 0,
  misses = 0,
  bestStreak = 0,
  avgReactionMs = null,
  bestReactionMs = null,
  coinsEarned = 0,
  modeId = "",
  difficultyId = "",
  progressionMode = "",
  xpEarned = 0,
  rankDelta = 0,
  loadoutSnapshot = null,
}) {
  const playedDate = new Date()
  const resolvedModeId = modeId || difficultyId

  return normalizeHistoryEntry({
    id: `r-${playedDate.getTime()}-${Math.random().toString(16).slice(2, 6)}`,
    playedAtIso: playedDate.toISOString(),
    score,
    hits,
    misses,
    bestStreak,
    accuracyPercent: calculateAccuracyPercent(hits, misses),
    avgReactionMs: normalizeReactionMetric(avgReactionMs),
    bestReactionMs: normalizeReactionMetric(bestReactionMs),
    coinsEarned,
    modeId: resolvedModeId,
    difficultyId: resolvedModeId,
    progressionMode,
    xpEarned,
    rankDelta,
    loadoutSnapshot,
  })
}

/**
 * Appends a new record at the top and keeps a max history size.
 * @param {Object[]} currentHistory
 * @param {Object} nextEntry
 * @returns {Object[]}
 */
export function appendHistoryEntry(currentHistory, nextEntry) {
  const history = Array.isArray(currentHistory) ? currentHistory : []
  return [nextEntry, ...history]
    .filter((entry) => entry && typeof entry === "object" && !Array.isArray(entry))
    .slice(0, RECENT_HISTORY_LIMIT)
}

/**
 * Creates leaderboard values from saved round history.
 * @param {Object[]} historyEntries
 * @returns {{bestScore: number, bestStreak: number, accuracyPercent: number}}
 */
export function buildPlayerLeaderboardStats(historyEntries) {
  const entries = Array.isArray(historyEntries) ? historyEntries : []
  if (!entries.length) {
    return {
      bestScore: 0,
      bestStreak: 0,
      accuracyPercent: 0,
    }
  }

  let bestScore = 0
  let bestStreak = 0
  let totalHits = 0
  let totalMisses = 0

  entries.forEach((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return
    bestScore = Math.max(bestScore, Number(entry.score) || 0)
    bestStreak = Math.max(bestStreak, Number(entry.bestStreak) || 0)
    totalHits += Number(entry.hits) || 0
    totalMisses += Number(entry.misses) || 0
  })

  return {
    bestScore,
    bestStreak,
    accuracyPercent: calculateAccuracyPercent(totalHits, totalMisses),
  }
}

export function buildCareerReactionStats(historyEntries = []) {
  const rows = Array.isArray(historyEntries) ? historyEntries : []
  let reactionRounds = 0
  let totalAverageReactionMs = 0
  let bestReactionMs = null

  rows.forEach((entry) => {
    if (Number(entry?.hits) === 0) return
    const entryAverageReactionMs = normalizeReactionMetric(entry?.avgReactionMs)
    const entryBestReactionMs = normalizeReactionMetric(entry?.bestReactionMs)

    if (entryAverageReactionMs !== null) {
      reactionRounds += 1
      totalAverageReactionMs += entryAverageReactionMs
    }

    if (entryBestReactionMs !== null) {
      bestReactionMs = bestReactionMs === null
        ? entryBestReactionMs
        : Math.min(bestReactionMs, entryBestReactionMs)
    }
  })

  return {
    avgReactionMs: reactionRounds > 0
      ? Math.round(totalAverageReactionMs / reactionRounds)
      : null,
    bestReactionMs,
  }
}
