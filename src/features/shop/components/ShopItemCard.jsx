import { getShopItemStatus } from "../../../utils/shopUtils.js"
import { formatCoins } from "../shopFormat.js"
import { ArenaStadium, CoinAmount, ItemArt } from "./shopArt.jsx"

function getStatusText({ state, item }) {
  if (state === "equipped") return "Equipped"
  if (state === "owned") return "Owned"
  if (state === "affordable") return `${formatCoins(item.cost)} coins`
  return `Locked, ${formatCoins(item.cost)} coins`
}

/* One item standing on the rack. Pressing it puts the item on the counter. */
export default function ShopItemCard({
  item,
  coins,
  ownedItemIds,
  isSelected = false,
  onSelect,
  equippedButtonSkinId,
  equippedArenaThemeId,
  equippedProfileImageId,
  playerName = "Player",
  actionSourceAware = false,
}) {
  const { state } = getShopItemStatus({
    item,
    coins,
    ownedItemIds,
    equippedButtonSkinId,
    equippedArenaThemeId,
    equippedProfileImageId,
  })
  const statusId = `shop-item-status-${item.id}`

  return (
    <button
      type="button"
      className={`stickerTile is-${state}${isSelected ? " isChosen" : ""}`}
      aria-label={`Preview ${item.name}`}
      aria-describedby={statusId}
      aria-pressed={isSelected}
      data-shop-state={state}
      data-selected={isSelected ? "true" : "false"}
      data-shop-item-id={item.id}
      onClick={(event) => actionSourceAware ? onSelect?.(item, event.currentTarget) : onSelect?.(item)}
    >
      <span className="stickerThumb" aria-hidden="true">
        {item.type === "arena_theme" ? <ArenaStadium arena={item} /> : <ItemArt item={item} playerName={playerName} />}
      </span>
      <span className="stickerMeta">
        <strong>{item.name}</strong>
        <span className="uiVisuallyHidden" id={statusId}>{getStatusText({ state, item })}</span>
        <span aria-hidden="true" className="stickerStatus">
          {state === "equipped" ? <em>✓ Equipped</em>
            : state === "owned" ? <em className="isOwned">{item.achievementId ? "Earned" : "Owned"}</em>
              : <CoinAmount value={item.cost} />}
        </span>
      </span>
    </button>
  )
}
