import LadderLineup from "../features/ladder/components/LadderLineup.jsx"
import PageHeader from "../components/PageHeader.jsx"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import "../styles/supporting/supporting-pages.css"
import { Link, useNavigate } from "react-router-dom"
import { MagnifyingGlass, Sword } from "@phosphor-icons/react"

import { getEquippedShopItem } from "../app/appAccountStateHelpers.js"
import PlayerPortrait from "../components/art/PlayerPortrait.jsx"
import "../styles/social-menus-art.css"
import "../features/ladder/ladderMix.css"
import LadderCompare from "../features/ladder/components/LadderCompare.jsx"
import LadderPodium from "../features/ladder/components/LadderPodium.jsx"
import LadderRankHero from "../features/ladder/components/LadderRankHero.jsx"
import { formatLadderStat, formatNumericValue } from "../features/ladder/ladderFormat.jsx"
import { DIFFICULTY_IDS } from "../constants/gameModesConfig.js"
import { FEEDBACK_EVENTS } from "../constants/feedbackEvents.js"
import { useActionFeedback } from "../hooks/useActionFeedback.js"
import PlayerHoverCard from "../components/PlayerHoverCard.jsx"
import TierBadge from "../components/TierBadge.jsx"
import { fetchLeaderboard } from "../services/clickAwayHttpApiClient.js"
import { normalizePercentValue } from "../utils/gameMath.js"
import { isRankedModeEntry } from "../utils/gameModeLabelsAndRankedFilters.js"
import { getLevelProgress } from "../utils/progressionUtils.js"
import { normalizeSeasonRecord } from "../utils/seasonUtils.js"
import {
  PLACEMENT_MATCH_COUNT,
  getRankProgressWithPlacement,
} from "../utils/rankUtils.js"

function positionLadderCard(wrap) {
  const card = wrap.querySelector(".ladderPlayerHoverCard")
  if (!card) return
  const anchor = wrap.getBoundingClientRect()
  const row = wrap.closest(".ladderPlate").getBoundingClientRect()
  const width = card.offsetWidth
  const height = card.offsetHeight
  let left = anchor.right + 12
  if (left + width > window.innerWidth - 12) left = anchor.left - width - 12
  left = Math.max(12, Math.min(left, window.innerWidth - width - 12))
  let top = row.top + (row.height - height) / 2
  if (top + height > window.innerHeight - 12) top = row.top - height - 12
  top = Math.max(12, Math.min(top, window.innerHeight - height - 12))
  card.style.left = `${left - anchor.left}px`
  card.style.top = `${top - anchor.top}px`
}

const BOARD_OPTIONS = [
  { key: "mmr", label: "Rating" },
  { key: "bestScore", label: "Best score" },
  { key: "bestStreak", label: "Best streak" },
  { key: "accuracy", label: "Accuracy" },
  { key: "reaction", label: "Fastest hit" },
]

const SORTABLE_COLUMNS = [
  { key: "mmr", label: "Rating" },
  { key: "bestScore", label: "Best score" },
  { key: "bestStreak", label: "Best streak" },
  { key: "accuracyPercent", label: "Accuracy" },
  { key: "bestReactionMs", label: "Fastest hit" },
]

const DEFAULT_SORT = { key: "mmr", direction: "desc" }
const LEADERBOARD_PAGE_SIZE = 25
const LEADERBOARD_SKELETON_ROW_COUNT = 8

function getSortLabel(sortKey) {
  return SORTABLE_COLUMNS.find((column) => column.key === sortKey)?.label ?? "Rating"
}

function getSortableValue(player, sortKey) {
  const numericValue = Number(player?.[sortKey])
  return Number.isFinite(numericValue) ? numericValue : 0
}

/* The one extra column a row shows beside the ranked stat: accuracy, or rating on the Accuracy board. */
function getSecondaryStatKey(heroKey) {
  return heroKey === "accuracyPercent" ? "mmr" : "accuracyPercent"
}

function isCurrentUserRow(player, currentUserId, currentUsername) {
  const normalizedCurrentUserId = String(currentUserId ?? "").trim()
  const normalizedRowUserId = String(player?.userId ?? "").trim()

  if (normalizedCurrentUserId && normalizedCurrentUserId === normalizedRowUserId) {
    return true
  }

  const normalizedCurrentUsername = String(currentUsername ?? "").trim().toLowerCase()
  const normalizedRowUsername = String(player?.username ?? "").trim().toLowerCase()
  return Boolean(
    !normalizedCurrentUserId &&
    normalizedCurrentUsername &&
    normalizedCurrentUsername === normalizedRowUsername
  )
}

function normalizeLeaderboardRow(row = {}, rowIndex = 0) {
  const rankedRounds = Math.max(0, Number(row.rankedRounds) || 0)
  const mmr = Math.max(0, Number(row.mmr) || 0)
  const accuracyPercent = normalizePercentValue(row.accuracyPercent)
  const levelXp = Math.max(0, Number(row.levelXp) || 0)
  const level = getLevelProgress(levelXp).level
  const rankProgress = getRankProgressWithPlacement({
    mmr,
    hasRankedHistory: rankedRounds > 0,
    rankedState: { placementMatchesPlayed: PLACEMENT_MATCH_COUNT },
  })

  return {
    rank: Math.max(1, Number(row.rank) || (rowIndex + 1)),
    rowIndex,
    userId: String(row.userId ?? ""),
    username: String(row.username || "Player"),
    profileImage: getEquippedShopItem(row.equippedProfileImageId, "profile_default"),
    mmr,
    coins: Math.max(0, Number(row.coins) || 0),
    level,
    bestScore: Math.max(0, Number(row.bestScore) || 0),
    bestStreak: Math.max(0, Number(row.bestStreak) || 0),
    accuracyPercent,
    bestReactionMs: row.bestReactionMs ?? null,
    rankedRounds,
    rankProgress,
    rankLabel: rankProgress.tierLabel,
  }
}

async function requestLeaderboardPage({
  board = "mmr",
  page = 1,
  search = "",
  view = "top",
  reverse = false,
} = {}) {
  const response = await fetchLeaderboard({ board, page, limit: LEADERBOARD_PAGE_SIZE, search, view, reverse })
  return {
    rows: (Array.isArray(response?.rows) ? response.rows : []).map(normalizeLeaderboardRow),
    page: Math.max(1, Number(response?.page) || 1),
    totalPages: Math.max(0, Number(response?.totalPages) || 0),
    totalCount: Math.max(0, Number(response?.totalCount) || 0),
    selfRank: response?.selfRank ?? null,
    board: response?.board || board,
    view: response?.view || view,
    season: normalizeSeasonRecord(response?.season),
  }
}

function LeaderboardTableSkeleton() {
  return (
    <div
      className="ladderMixSkeleton"
      aria-busy="true"
      aria-live="polite"
      aria-label="Loading leaderboard standings"
    >
      <p className="ladderMixCaption">Loading standings…</p>
      <div aria-hidden="true">
        {Array.from({ length: LEADERBOARD_SKELETON_ROW_COUNT }, (_, index) => (
          <span key={index} className="ladderMixSkeletonRow" />
        ))}
      </div>
    </div>
  )
}

function SeasonNote({ season = null, fieldTotalCount = 0 }) {
  return (
    <footer className="ladderMixSeason">
      {season ? (
        <section className="ladderMixSeasonMeter" aria-label="Current season">
          <p>
            <strong>{season.name}</strong>
            {season.daysRemaining > 0
              ? <> · {season.daysRemaining} days remaining · {season.progressPercent}% complete</>
              : " · Season ending soon"}
          </p>
          <div className="ladderMixProgress" aria-hidden="true">
            <span style={{ width: `${season.progressPercent}%` }} />
          </div>
        </section>
      ) : null}
      <p className="ladderMixCaption ladderMixFieldCount">
        <strong>{formatNumericValue(fieldTotalCount)}</strong> ranked
      </p>
      <p className="ladderMixCaption">Rating carries across seasons. Score, streak, accuracy and reaction records are all-time.</p>
    </footer>
  )
}

export default function LeaderboardPage({
  isAuthed = false,
  onModeChange,
  currentPlayerStats = null,
  currentUserId = "",
  currentUsername = "",
  currentRankProgress = null,
  currentProfileImage = null,
  roundHistory = [],
}) {
  useEffect(() => {
    const update = () => {
      document.querySelectorAll(".ladderPlate .leaderboardEntryHoverWrap:hover, .ladderPlate .leaderboardEntryHoverWrap:focus-within").forEach(positionLadderCard)
    }
    window.addEventListener("scroll", update, true)
    window.addEventListener("resize", update)
    return () => {
      window.removeEventListener("scroll", update, true)
      window.removeEventListener("resize", update)
    }
  }, [])
  const navigate = useNavigate()
  const { signalAction } = useActionFeedback()
  const [sortConfig, setSortConfig] = useState(DEFAULT_SORT)
  const [leaderboardRows, setLeaderboardRows] = useState([])
  const [lineupName, setLineupName] = useState(null)
  const [board, setBoard] = useState("mmr")
  const [page, setPage] = useState(1)
  // "Low to high" on the board's own stat is applied by the server across all
  // pages, not just to the rows already loaded.
  const boardSortKey = board === "reaction" ? "bestReactionMs" : board === "accuracy" ? "accuracyPercent" : board
  const isReversed = sortConfig.key === boardSortKey
    && sortConfig.direction !== (board === "reaction" ? "asc" : "desc")
  const [totalPages, setTotalPages] = useState(0)
  // Size of the whole Ladder, kept from the last unsearched load so a search with no
  // matches doesn't make the field look empty.
  const [fieldTotalCount, setFieldTotalCount] = useState(0)
  // The search the shown rows belong to; messages use this rather than the box text,
  // which changes before new results arrive.
  const [resultsQuery, setResultsQuery] = useState("")
  const [selfRank, setSelfRank] = useState(null)
  const [season, setSeason] = useState(null)
  const [searchInput, setSearchInput] = useState("")
  const [searchQuery, setSearchQuery] = useState("")
  // Only the newest request may update the page, so a slow older search can't replace newer results.
  const latestLoadRef = useRef(0)
  const [view, setView] = useState("top")
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  // The player picked for a side-by-side comparison, and the control that opened it.
  const [compareTarget, setCompareTarget] = useState(null)
  // Set by "Compare with #N" when that player isn't loaded yet: opens them once Around Me arrives.
  const [pendingRivalRank, setPendingRivalRank] = useState(null)
  const compareRef = useRef(null)
  const compareTriggerRef = useRef(null)
  // Your own Ladder row, kept after it scrolls out of the loaded rows so comparisons keep server stats.
  const [lastSelfRow, setLastSelfRow] = useState(null)

  useEffect(() => {
    if (searchInput.trim() === searchQuery) return
    const timeoutId = window.setTimeout(() => {
      setSearchQuery(searchInput.trim())
      setPage(1)
    }, 250)

    return () => window.clearTimeout(timeoutId)
  }, [searchInput, searchQuery])

  const loadLeaderboard = useCallback(async () => {
    if (!isAuthed) {
      setLeaderboardRows([])
      setTotalPages(0)
      setSelfRank(null)
      setLoadError("You must be logged in to view the leaderboard.")
      setIsLoading(false)
      return false
    }

    const loadId = latestLoadRef.current + 1
    latestLoadRef.current = loadId
    const isLatest = () => latestLoadRef.current === loadId
    setIsLoading(true)
    setLoadError("")

    try {
      const response = await requestLeaderboardPage({
        board,
        page,
        search: searchQuery,
        view,
        reverse: isReversed,
      })
      if (!isLatest()) return false
      setLeaderboardRows(response.rows)
      setTotalPages(response.totalPages)
      // Around Me returns only a window, so it can't tell how big the Ladder is.
      if (!searchQuery && view !== "aroundMe") setFieldTotalCount(response.totalCount)
      setResultsQuery(searchQuery)
      // The server ranks you on the full ladder even while searching.
      setSelfRank(response.selfRank)
      setSeason(response.season)
      return true
    } catch (error) {
      if (!isLatest()) return false
      setLeaderboardRows([])
      setTotalPages(0)
      setSelfRank(null)
      setResultsQuery(searchQuery)
      setLoadError(error.message || "Unable to load leaderboard.")
      return false
    } finally {
      if (isLatest()) setIsLoading(false)
    }
  }, [board, isAuthed, isReversed, page, searchQuery, view])

  useEffect(() => {
    loadLeaderboard()
  }, [loadLeaderboard])

  const sortedRows = useMemo(() => {
    return [...leaderboardRows].sort((firstRow, secondRow) => {
      const firstValue = getSortableValue(firstRow, sortConfig.key)
      const secondValue = getSortableValue(secondRow, sortConfig.key)
      const directionMultiplier = sortConfig.direction === "asc" ? 1 : -1

      if (firstValue !== secondValue) {
        return (firstValue - secondValue) * directionMultiplier
      }

      return firstRow.rowIndex - secondRow.rowIndex
    })
  }, [leaderboardRows, sortConfig])

  const rankedRounds = useMemo(
    () => (Array.isArray(roundHistory) ? roundHistory : []).filter(isRankedModeEntry),
    [roundHistory]
  )
  const isCurrentUser = useCallback(
    (player) => isCurrentUserRow(player, currentUserId, currentUsername),
    [currentUserId, currentUsername]
  )
  const currentVisiblePlayer = useMemo(
    () => leaderboardRows.find(isCurrentUser) ?? null,
    [isCurrentUser, leaderboardRows]
  )
  if (currentVisiblePlayer && currentVisiblePlayer !== lastSelfRow) setLastSelfRow(currentVisiblePlayer)
  if (!isAuthed && lastSelfRow) setLastSelfRow(null)

  const activeSortLabel = getSortLabel(sortConfig.key)
  const secondaryStatKey = getSecondaryStatKey(sortConfig.key)
  const needsReactionTime = board === "reaction" && currentRankProgress
    && !currentRankProgress.isPlacement && !currentRankProgress.isUnranked && !selfRank

  // The player one spot above you, when loaded. Only on the Rating board does RR decide that gap.
  const rivalAbove = useMemo(
    () => (selfRank > 1 ? leaderboardRows.find((player) => player.rank === selfRank - 1) ?? null : null),
    [leaderboardRows, selfRank]
  )
  const selfRow = currentVisiblePlayer ?? lastSelfRow
  const mmrGap = board === "mmr" && rivalAbove && selfRow ? Math.max(0, rivalAbove.mmr - selfRow.mmr) : 0

  const selfCompareStats = selfRow ?? {
    mmr: currentRankProgress?.mmr ?? null,
    accuracyPercent: currentPlayerStats?.accuracyPercent ?? null,
    bestScore: currentPlayerStats?.bestScore ?? null,
    bestStreak: currentPlayerStats?.bestStreak ?? null,
    bestReactionMs: currentPlayerStats?.bestReactionMs ?? null,
  }

  useEffect(() => {
    if (!pendingRivalRank || isLoading || view !== "aroundMe") return
    const rival = leaderboardRows.find((player) => player.rank === pendingRivalRank)
    setPendingRivalRank(null)
    if (rival) setCompareTarget(rival)
  }, [isLoading, leaderboardRows, pendingRivalRank, view])

  // Move focus into a newly opened comparison so keyboard and phone users land on it.
  const compareTargetId = compareTarget?.userId
  useEffect(() => {
    if (compareTargetId) compareRef.current?.focus({ preventScroll: false })
  }, [compareTargetId])

  const closeCompare = useCallback(() => {
    setCompareTarget(null)
    const trigger = compareTriggerRef.current
    compareTriggerRef.current = null
    if (trigger?.isConnected) trigger.focus()
  }, [])

  useEffect(() => {
    if (!compareTarget) return undefined
    const onKeyDown = (event) => {
      if (event.key === "Escape") closeCompare()
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [closeCompare, compareTarget])

  const standingRef = useRef(null)
  function showMyRank() {
    compareTriggerRef.current = null
    setCompareTarget(null)
    standingRef.current?.focus()
  }

  function openCompare(player, source) {
    if (!player || isCurrentUser(player)) return
    compareTriggerRef.current = source ?? null
    setCompareTarget(player)
    signalAction(source, {
      eventName: FEEDBACK_EVENTS.SELECTION,
      eventId: `ladder-compare-${player.userId}`,
    })
  }

  function handleCompareRival(event) {
    if (rivalAbove) {
      openCompare(rivalAbove, event.currentTarget)
      return
    }
    compareTriggerRef.current = event.currentTarget
    setPendingRivalRank(selfRank - 1)
    if (view !== "aroundMe") handleViewChange("aroundMe", event.currentTarget, { keepPending: true })
  }

  function handlePlayRanked(event) {
    signalAction(event.currentTarget, {
      eventName: FEEDBACK_EVENTS.ACTION_CONFIRM,
      eventId: "ladder-play-ranked",
    })
    onModeChange?.(DIFFICULTY_IDS.HARD)
    navigate("/game")
  }

  function handleBoardChange(nextBoard, source) {
    setBoard(nextBoard)
    setPage(1)
    setSortConfig({
      key: nextBoard === "reaction" ? "bestReactionMs" : nextBoard === "accuracy" ? "accuracyPercent" : nextBoard,
      direction: nextBoard === "reaction" ? "asc" : "desc",
    })
    signalAction(source, {
      eventName: FEEDBACK_EVENTS.FILTER,
      eventId: `ladder-board-${nextBoard}`,
    })
  }

  function handleViewChange(nextView, source, { keepPending = false } = {}) {
    setView(nextView)
    setPage(1)
    setCompareTarget(null)
    if (!keepPending) setPendingRivalRank(null)
    signalAction(source, {
      eventName: FEEDBACK_EVENTS.FILTER,
      eventId: `ladder-view-${nextView}`,
    })
  }

  function handlePageChange(nextPage, source) {
    setPage(nextPage)
    signalAction(source, {
      eventName: FEEDBACK_EVENTS.SELECTION,
      eventId: `ladder-page-${nextPage}`,
    })
  }

  function handleSort(columnKey) {
    setPage(1)
    setSortConfig((currentSort) => {
      if (currentSort.key === columnKey) {
        return {
          ...currentSort,
          direction: currentSort.direction === "desc" ? "asc" : "desc",
        }
      }

      return { key: columnKey, direction: "desc" }
    })
  }

  const showPodium = !isLoading && !loadError && view === "top" && page === 1 && !searchQuery
  const hasRows = !isLoading && !loadError && sortedRows.length > 0
  const endnote = view === "aroundMe"
    ? mmrGap > 0 && rivalAbove
      ? `${formatNumericValue(mmrGap)} rating behind ${rivalAbove.username}`
      : selfRank ? `Your global rank is #${formatNumericValue(selfRank)}` : "Your rank window"
    : "Select a pilot to compare"

  return (
    <div className="ladderMix leaderboardControls">
      <PageHeader className="ladderMixHeader" title="Ladder">
        <div className="ladderMixBoards" role="tablist" aria-label="Ladder boards">
          {BOARD_OPTIONS.map((option, index) => (
            <button
              key={option.key}
              type="button"
              role="tab"
              aria-selected={board === option.key}
              tabIndex={board === option.key ? 0 : -1}
              onKeyDown={(event) => {
                const last = BOARD_OPTIONS.length - 1
                const next = event.key === "ArrowRight" ? (index + 1) % BOARD_OPTIONS.length
                  : event.key === "ArrowLeft" ? (index + last) % BOARD_OPTIONS.length
                    : event.key === "Home" ? 0 : event.key === "End" ? last : null
                if (next === null) return
                event.preventDefault()
                const target = event.currentTarget.parentElement.querySelectorAll('[role="tab"]')[next]
                target.focus()
                handleBoardChange(BOARD_OPTIONS[next].key, target)
              }}
              className={`ladderMixBoardTab${board === option.key ? " isActive" : ""}`}
              onClick={(event) => handleBoardChange(option.key, event.currentTarget)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <label className="ladderMixSearch">
          <MagnifyingGlass weight="bold" aria-hidden="true" />
          <input
            type="search"
            placeholder="Find a pilot"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            aria-label="Search Ladder players"
          />
        </label>
      </PageHeader>

      <div className="ladderMixTools">
        <div className="ladderMixViews" role="group" aria-label="Ladder view">
          <button
            type="button"
            className={view === "top" ? "isActive" : undefined}
            aria-pressed={view === "top"}
            onClick={(event) => handleViewChange("top", event.currentTarget)}
          >
            Top Players
          </button>
          <button
            type="button"
            className={view === "aroundMe" ? "isActive" : undefined}
            aria-pressed={view === "aroundMe"}
            onClick={(event) => handleViewChange("aroundMe", event.currentTarget)}
          >
            Around Me
          </button>
        </div>
        {hasRows ? <p className="ladderMixEndnote">{endnote}</p> : null}
      </div>

      {hasRows && (
        <LadderLineup
          rows={sortedRows}
          selectedName={lineupName}
          onSelect={setLineupName}
          self={{
            ...selfCompareStats,
            username: currentUsername || "You",
            profileImage: currentProfileImage ?? selfRow?.profileImage,
            rank: selfRank,
            rankProgress: currentRankProgress ?? selfRow?.rankProgress,
          }}
          isSelf={isCurrentUser}
          board={board}
          boards={BOARD_OPTIONS}
          columns={SORTABLE_COLUMNS}
          onBoard={handleBoardChange}
          onPlay={handlePlayRanked}
        />
      )}

      <div className={`ladderMixSplit${compareTarget ? " isComparing" : ""}`}>
        <div className="ladderMixRail">
          <LadderRankHero
            standingRef={standingRef}
            username={currentUsername}
            currentVisiblePlayer={currentVisiblePlayer}
            currentRankProgress={currentRankProgress}
            rankedRounds={rankedRounds.length}
            selfRank={selfRank}
            totalCount={fieldTotalCount}
            season={season}
            isSearching={Boolean(resultsQuery)}
            isLoading={isLoading}
            loadError={loadError}
            board={board}
            isCompact={Boolean(compareTarget)}
            rival={rivalAbove}
            onPlayRanked={hasRows ? null : handlePlayRanked}
            onCompareRival={handleCompareRival}
          />
          {compareTarget ? (
            <LadderCompare
              ref={compareRef}
              self={selfCompareStats}
              rival={compareTarget}
              selfName={currentUsername || "You"}
              selfImage={currentProfileImage}
              onClose={closeCompare}
            />
          ) : null}
        </div>

        <div className="ladderMixBoard">
          {showPodium ? (
            <LadderPodium
              rows={leaderboardRows}
              board={board}
              isCurrentUser={isCurrentUser}
              currentProfileImage={currentProfileImage}
              pickedUserId={compareTarget?.userId ?? null}
              onPick={openCompare}
              onShowMyRank={showMyRank}
            />
          ) : null}

          {isLoading ? <LeaderboardTableSkeleton /> : null}

          {!isLoading && loadError ? (
            <div className="ladderMixStatus" role="alert">
              <p className="ladderMixStatusTitle">Ladder unavailable</p>
              <p>{loadError}</p>
              <button type="button" className="ladderMixCta" onClick={async (event) => {
                const source = event.currentTarget
                signalAction(source, { state: "pending", eventName: FEEDBACK_EVENTS.RETRY })
                const succeeded = await loadLeaderboard()
                signalAction(source, {
                  state: succeeded ? "confirmed" : "denied",
                  eventName: succeeded ? FEEDBACK_EVENTS.ACTION_CONFIRM : FEEDBACK_EVENTS.ACTION_DENY,
                })
              }}>
                Retry
              </button>
            </div>
          ) : null}

          {!isLoading && !loadError && sortedRows.length === 0 ? (
            resultsQuery && !(view === "aroundMe" && !selfRank) ? (
              // An empty search result is not an empty Ladder: say what was searched and offer a way back.
              // Around Me only searches the players near your rank, so it says so and offers the full Ladder.
              <div className="ladderMixStatus" role="status" aria-live="polite">
                <p className="ladderMixStatusTitle">
                  {view === "aroundMe"
                    ? <>Around Me found no players matching “{resultsQuery}”.</>
                    : <>No players match “{resultsQuery}”.</>}
                </p>
                <p>
                  {view === "aroundMe"
                    ? "Around Me only searches a small window of players near your rank. Search all players to look across the whole Ladder."
                    : "Check the spelling, or clear the search box to see the full Ladder."}
                </p>
                {view === "aroundMe" ? (
                  <button type="button" className="ladderMixCta" onClick={(event) => handleViewChange("top", event.currentTarget)}>
                    Search all players
                  </button>
                ) : null}
              </div>
            ) : view === "aroundMe" ? (
              // Around Me centres on your own standing, which needs a placed rank.
              <div className="ladderMixStatus" role="status" aria-live="polite">
                <p className="ladderMixStatusTitle">{needsReactionTime ? "Record a reaction time to join this board." : "You don't have a Ladder spot yet."}</p>
                <p>{needsReactionTime ? "Complete a round with a hit to record your reaction time." : "Finish your placement matches to see the players around you."}</p>
                <button type="button" className="ladderMixCta" onClick={(event) => handleViewChange("top", event.currentTarget)}>
                  Show top players
                </button>
              </div>
            ) : (
              <div className="ladderMixStatus" role="status" aria-live="polite">
                <p className="ladderMixStatusTitle">{board === "reaction" ? "No reaction times recorded yet." : "No ranked players yet."}</p>
                <p>{board === "reaction" ? "Placed players appear here after recording a reaction time." : "Finish " + PLACEMENT_MATCH_COUNT + " Ranked rounds to join the ladder."}</p>
              </div>
            )
          ) : null}

          {hasRows ? (
            <>
              <div className="ladderMixBar">
                <span aria-hidden="true">#</span>
                <span aria-hidden="true">Pilot</span>
                <span className="ladderMixBarTier" aria-hidden="true">Tier</span>
                <span className="ladderMixBarStat" aria-hidden="true">{getSortLabel(secondaryStatKey)}</span>
                <button
                  type="button"
                  className="ladderMixSortFlip"
                  aria-label={`Sorted by ${activeSortLabel}, flip order`}
                  onClick={() => handleSort(sortConfig.key)}
                >
                  {activeSortLabel} <span aria-hidden="true">{sortConfig.direction === "asc" ? "↑" : "↓"}</span>
                </button>
              </div>
              <ol className="ladderPlates" aria-label={`Ladder sorted by ${activeSortLabel}`}>
                {sortedRows.map((player) => {
                  const isSelf = isCurrentUser(player)
                  const isPicked = !isSelf && compareTarget?.userId === player.userId
                  const plateClassName = [
                    "ladderPlate",
                    player.rank <= 3 ? `isRank${player.rank}` : "",
                    isSelf ? "isCurrentUser" : "",
                    isPicked ? "isPicked" : "",
                  ].filter(Boolean).join(" ")
                  const stats = SORTABLE_COLUMNS.map((column) => ({
                    ...column,
                    value: formatLadderStat(player, column.key),
                  }))
                  const heroStat = stats.find((stat) => stat.key === sortConfig.key) ?? stats[0]

                  return (
                    <li
                      key={`${player.userId}-${player.rank}`}
                      className={plateClassName}
                      onClick={(event) => {
                        // The whole row picks the player; its own buttons and links keep their jobs.
                        if (event.target.closest("a, button")) return
                        if (isSelf) return showMyRank()
                        openCompare(player, event.currentTarget.querySelector(".leaderboardPlayerName"))
                      }}
                    >
                      <span className="ladderPlateRank">{formatNumericValue(player.rank)}</span>
                      <div className="leaderboardEntryHoverWrap ladderPlateIdentity" onMouseEnter={(event) => positionLadderCard(event.currentTarget)} onFocus={(event) => positionLadderCard(event.currentTarget)}>
                        <button
                          type="button"
                          className="leaderboardPlayerName"
                          aria-pressed={isSelf ? undefined : isPicked}
                          aria-label={isSelf ? "Show my rank" : `Compare with ${player.username}`}
                          onClick={isSelf ? showMyRank : (event) => openCompare(player, event.currentTarget)}
                        >
                          <PlayerPortrait name={player.username} profileImage={isSelf && currentProfileImage ? currentProfileImage : player.profileImage} size={64} className="leaderboardPlayerPortrait" />
                          <span className="ladderPlayerLabel">{player.username}</span>
                          {isSelf ? <span className="leaderboardYouBadge">YOU</span> : null}
                        </button>
                        <div className="leaderboardEntryHoverCard">
                          <PlayerHoverCard
                            username={player.username}
                            profileImage={isSelf && currentProfileImage ? currentProfileImage : player.profileImage}
                            className="ladderPlayerHoverCard"
                            ladder
                            rankProgress={player.rankProgress}
                            rankLabel={player.rankLabel}
                            rankMmr={player.mmr}
                            coins={player.coins}
                            level={player.level}
                            accuracyPercent={player.accuracyPercent}
                            bestScore={player.bestScore}
                            bestStreak={player.bestStreak}
                            rankedRounds={player.rankedRounds}
                          />
                        </div>
                      </div>
                      <TierBadge tierLabel={player.rankLabel} className="ladderPlateTier" />
                      {/* Every stat stays readable by screen readers; one extra column shows on screen. */}
                      <dl className="ladderPlateStats">
                        {stats.filter((stat) => stat.key !== heroStat.key).map((stat) => (
                          <div key={stat.key} className={`ladderPlateStat${stat.key === secondaryStatKey ? " isShown" : ""}`}>
                            <dt>{stat.label}</dt>
                            <dd>{stat.value}</dd>
                          </div>
                        ))}
                      </dl>
                      <span className="ladderPlateHero">
                        <span className="uiVisuallyHidden">{heroStat.label} </span>{heroStat.value}
                      </span>
                      {!isSelf ? (
                        <Link
                          className="ladderPlateDuel"
                          to={`/challenges?rival=${encodeURIComponent(player.username)}`}
                          aria-label={`Set up a ghost duel with ${player.username}`}
                          title={`Open Duels to send ${player.username} a ghost duel`}
                        >
                          <Sword weight="fill" aria-hidden="true" />
                        </Link>
                      ) : <span className="ladderPlateDuelGap" aria-hidden="true" />}
                    </li>
                  )
                })}
              </ol>
            </>
          ) : null}

          {view === "top" && totalPages > 1 ? (
            <nav className="ladderMixPages" aria-label="Ladder pagination">
              <button
                type="button"
                disabled={page <= 1}
                onClick={(event) => handlePageChange(page - 1, event.currentTarget)}
              >
                Previous
              </button>
              <span>Page {page} of {totalPages}</span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={(event) => handlePageChange(page + 1, event.currentTarget)}
              >
                Next
              </button>
            </nav>
          ) : null}

          <SeasonNote season={season} fieldTotalCount={fieldTotalCount} />
        </div>
      </div>
    </div>
  )
}
