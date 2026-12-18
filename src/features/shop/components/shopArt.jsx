import PlayerPortrait from "../../../components/art/PlayerPortrait.jsx"
import { formatCoins } from "../shopFormat.js"


export function CoinAmount({ value }) {
  return (
    <span className="stickerCoin">
      <img src="/art/icons/coin.png" alt="" width="20" height="20" decoding="async" />
      {formatCoins(value)}
    </span>
  )
}

export function ArenaStadium({ arena }) {
  return <span className={`stickerStadium ${arena?.id ?? "theme_default"}`} aria-hidden="true" />
}

/* Item art. Pilot Portrait items show their picked pilot, or the player's own. */
export function ItemArt({ item, playerName }) {
  if (item?.imageSrc) return <img src={item.imageSrc} alt="" decoding="async" draggable="false" />
  return <PlayerPortrait name={playerName} portrait={item?.pilotPortrait} size={256} />
}
