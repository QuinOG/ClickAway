import PlayerPortrait from "../../../components/art/PlayerPortrait.jsx"
import { CrestIcon } from "../../../components/art/GameIcons.jsx"
import { formatBoardValue } from "../ladderFormat.jsx"

function getCrestTone(rankLabel = "") {
  const tier = String(rankLabel).split(" ")[0].toLowerCase()
  return ["gold", "silver", "bronze", "platinum", "diamond", "deadeye"].includes(tier) ? tier : "unranked"
}

// Shown left to right as #2, #1, #3.
const PODIUM_ORDER = [2, 1, 3]

/* The top three as poster cards. Picking a card compares that player with you. */
export default function LadderPodium({
  rows = [],
  board = "mmr",
  isCurrentUser,
  currentPilotPortrait,
  pickedUserId = null,
  onPick,
  onShowMyRank,
}) {
  const podiumRows = PODIUM_ORDER
    .map((rank) => rows.find((player) => player.rank === rank))
    .filter(Boolean)

  if (podiumRows.length === 0) return null

  return (
    <section className={`ladderMixPodium count-${podiumRows.length}`} aria-label="Top ranked players">
      {podiumRows.map((player) => {
        const isSelf = isCurrentUser(player)
        const isPicked = !isSelf && pickedUserId === player.userId
        const content = (
          <>
            <PlayerPortrait
              name={player.username}
              portrait={isSelf ? currentPilotPortrait : undefined}
              size={160}
              className="ladderMixPodiumPortrait"
            />
            <span className="ladderMixPodiumCrest leaderboardPodiumCrest" role="img" aria-label={`${player.rankLabel} rank`}>
              <CrestIcon tone={getCrestTone(player.rankLabel)} size={30} />
            </span>
            <span className="ladderMixPodiumRank">#{player.rank}</span>
            <strong className="ladderMixPodiumName">{player.username}</strong>
            <span className="ladderMixPodiumValue">{formatBoardValue(player, board)}</span>
          </>
        )
        const className = `ladderMixArt ladderMixPodiumCard isRank${player.rank}${isSelf ? " isCurrentUser" : ""}${isPicked ? " isPicked" : ""}`
        return (
          <button
            key={`podium-${player.userId}-${player.rank}`}
            type="button"
            className={className}
            aria-pressed={isSelf ? undefined : isPicked}
            aria-label={isSelf ? "Show my rank" : `Compare with #${player.rank} ${player.username}`}
            onClick={isSelf ? onShowMyRank : (event) => onPick(player, event.currentTarget)}
          >
            {content}
          </button>
        )
      })}
    </section>
  )
}
