import { useState } from "react"

import { ArenaStadium, CoinAmount, ItemArt } from "./shopArt.jsx"
import { formatCoins } from "../shopFormat.js"

// Local trial target positions, as [left %, top %], cycled per hit.
const TRIAL_SPOTS = [[50, 50], [72, 36], [30, 48], [56, 61], [25, 32], [73, 60]]

function getItemTypeLabel(itemType) {
  if (itemType === "arena_theme") return "Arena"
  if (itemType === "profile_image") return "Profile"
  return "Button"
}

function getItemKindLabel(itemType) {
  if (itemType === "arena_theme") return "Arena theme"
  if (itemType === "profile_image") return "Portrait"
  return "Button skin"
}

/*
 * The poster on the left of the shop: a large preview of the selected item,
 * its unlock or equip action, a local "Try it" target and an equipped compare.
 */
export default function ShopHeroHeader({
  playerName = "Player",
  coins = 0,
  selectedItem = null,
  selectedItemStatus = {},
  equippedItem = null,
  buttonSkin = null,
  arenaTheme = null,
  isSubmitting = false,
  isBusy = false,
  onPurchase,
  onEquip,
  actionFeedback = null,
  actionSourceAware = false,
}) {
  // Trial and compare belong to one item; choosing another item resets them.
  const [stage, setStage] = useState({ itemId: selectedItem?.id, mode: null, hits: 0 })
  if (stage.itemId !== selectedItem?.id) {
    setStage({ itemId: selectedItem?.id, mode: null, hits: 0 })
  }
  const isComparing = stage.mode === "compare"
  const isTrying = stage.mode === "trial"
  const hits = isTrying ? stage.hits : 0

  const itemType = selectedItem?.type ?? "button_skin"
  const shownItem = isComparing && equippedItem ? equippedItem : selectedItem
  const isEquipped = Boolean(selectedItemStatus.isEquipped)
  const [failedPoster, setFailedPoster] = useState(null)
  const posterSrc = itemType === "button_skin" && !shownItem?.achievementId && shownItem?.id?.startsWith("skin_")
    ? `/art/shop/${shownItem.id.slice(5)}-poster.webp`
    : null
  const isPoster = posterSrc && posterSrc !== failedPoster && !isTrying
  const missingCoins = Math.max(0, (selectedItem?.cost ?? 0) - coins)
  const stageArena = itemType === "arena_theme" ? shownItem : arenaTheme
  const targetSkin = itemType === "button_skin" ? shownItem : buttonSkin
  const [trialLeft, trialTop] = TRIAL_SPOTS[hits % TRIAL_SPOTS.length]
  const targetStyle = isTrying
    ? { left: `${trialLeft}%`, top: `${trialTop}%` }
    : { left: "52%", top: "47%" }

  function setStageMode(mode, nextHits = 0) {
    setStage({ itemId: selectedItem?.id ?? null, mode, hits: nextHits })
  }

  function resetStage() {
    setStageMode(null)
  }

  function handleSelectedAction(event) {
    if (!selectedItem || isSubmitting || isBusy || isComparing) return
    const source = event.currentTarget
    resetStage()
    if (selectedItemStatus.isOwned) {
      if (actionSourceAware) onEquip?.(selectedItem, source)
      else onEquip?.(selectedItem)
    } else if (selectedItemStatus.canAfford) {
      if (actionSourceAware) onPurchase?.(selectedItem, source)
      else onPurchase?.(selectedItem)
    }
  }

  const actionName = isSubmitting
    ? selectedItemStatus.isOwned ? "Equipping..." : "Unlocking..."
    : isComparing || isEquipped
      ? "Currently equipped"
      : selectedItemStatus.isOwned
        ? `Equip ${getItemTypeLabel(itemType)}`
        : selectedItemStatus.canAfford
          ? `Unlock for ${formatCoins(selectedItem?.cost)} coins`
          : `Need ${formatCoins(missingCoins)} more coins`
  const actionContent = isSubmitting
    ? actionName
    : isComparing || isEquipped
      ? "✓ Equipped"
      : selectedItemStatus.isOwned
        ? "Equip"
        : selectedItemStatus.canAfford
          ? <>Unlock <CoinAmount value={selectedItem?.cost} /></>
          : `Need ${formatCoins(missingCoins)} more`
  const isActionDisabled = Boolean(
    isSubmitting
    || isBusy
    || isComparing
    || isEquipped
    || (!selectedItemStatus.isOwned && !selectedItemStatus.canAfford)
  )

  return (
    <section className="stickerLead" aria-label="Item preview" data-shop-preview={selectedItem?.id}>
      <div
        className={`stickerScene${isPoster ? " isPoster" : ""}${isTrying ? " isTrial" : ""}`}
        data-preview-item={shownItem?.id}
      >
        {isPoster ? (
          <div className="stickerDrawing">
            <img
              key={posterSrc}
              src={posterSrc}
              alt=""
              width="1448"
              height="1086"
              decoding="async"
              onError={() => setFailedPoster(posterSrc)}
            />
          </div>
        ) : (
          <>
            <ArenaStadium arena={stageArena} />
            <span className="stickerWash" aria-hidden="true" />
            {itemType === "profile_image" ? (
              <div className="stickerPass">
                <ItemArt item={shownItem} playerName={playerName} />
                <span>{playerName}</span>
              </div>
            ) : (
              <button
                type="button"
                className={`stickerTarget${itemType === "button_skin" ? " isSkin" : ""}`}
                aria-label="Hit preview target"
                data-charge={targetSkin?.reactive ? (hits >= 10 ? 10 : hits >= 5 ? 5 : 0) : undefined}
                style={targetStyle}
                onClick={() => setStageMode("trial", hits + 1)}
              >
                <ItemArt item={targetSkin} playerName={playerName} />
              </button>
            )}
          </>
        )}
        {isTrying ? (
          <span className="stickerHits" aria-live="polite">
            <span key={hits}>{hits} {hits === 1 ? "hit" : "hits"}</span>
          </span>
        ) : null}
        {isComparing ? <span className="stickerHits">Equipped</span> : null}
      </div>

      <div className="stickerInfo">
        <h2>{shownItem?.name}</h2>
        {shownItem?.description && <p className="stickerDescription">{shownItem.description}</p>}
        <div className="stickerActions">
          <button
            type="button"
            className={`stickerBuy is-${selectedItemStatus.state ?? "equipped"}`}
            aria-label={`${actionName}: ${shownItem?.name ?? "cosmetic"}`}
            onClick={handleSelectedAction}
            disabled={isActionDisabled}
          >
            {actionContent}
          </button>
          {itemType !== "profile_image" ? (
            <button
              type="button"
              className="stickerTry"
              aria-pressed={isTrying}
              onClick={() => setStageMode(isTrying ? null : "trial")}
            >
              {isTrying ? "Finish" : "Try it"}
            </button>
          ) : null}
        </div>
        <div className="stickerNotes">
          <span>{getItemKindLabel(itemType)}</span>
          {!isEquipped && equippedItem && equippedItem.id !== selectedItem?.id ? (
            <button
              type="button"
              className="stickerCompare"
              aria-pressed={isComparing}
              onClick={() => setStageMode(isComparing ? null : "compare")}
            >
              {isComparing ? "Back to preview" : "Compare equipped"}
            </button>
          ) : null}
        </div>
        {actionFeedback ? (
          <p
            className={`stickerSignal is-${actionFeedback.kind}`}
            role={actionFeedback.kind === "error" ? "alert" : "status"}
          >
            {actionFeedback.message}
          </p>
        ) : null}
      </div>
    </section>
  )
}
