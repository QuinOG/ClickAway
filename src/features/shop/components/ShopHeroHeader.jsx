import { useLayoutEffect, useRef, useState } from "react"

import { ArenaStadium, CoinAmount, ItemArt } from "./shopArt.jsx"
import { swapFigure } from "../rackMotion.js"
import { formatCoins } from "../shopFormat.js"
import { getShopHero } from "../shopHeroes.js"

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

// Small fixed tilts that make the marker name look hand set.
const LETTER_TILTS = [-5, 4, -3, 6, -4, 5, -6, 3, -2, 6]

function NameLetters({ name }) {
  return Array.from(name, (letter, index) => (
    <span
      key={index}
      style={{ "--tilt": `${LETTER_TILTS[index % LETTER_TILTS.length]}deg`, "--rise": index % 2 ? 1 : -1, "--i": index }}
    >
      {letter}
    </span>
  ))
}

/*
 * The counter on the left of the shop: a large preview of the selected item,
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
  flashes = false,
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
  const isSkin = itemType === "button_skin"
  const hero = isSkin ? getShopHero(shownItem) : null
  const isPoster = Boolean(hero) && hero.bodySrc !== failedPoster && !isTrying
  const missingCoins = Math.max(0, (selectedItem?.cost ?? 0) - coins)
  const stageArena = itemType === "arena_theme" ? shownItem : arenaTheme
  const targetSkin = itemType === "button_skin" ? shownItem : buttonSkin
  const [trialLeft, trialTop] = TRIAL_SPOTS[hits % TRIAL_SPOTS.length]
  const targetStyle = isTrying
    ? { left: `${trialLeft}%`, top: `${trialTop}%` }
    : { left: "52%", top: "47%" }

  // Animate from the figure that was on the counter to the one that is there now.
  const figureRef = useRef(null)
  const ghostRef = useRef(null)
  const lastFigureRef = useRef(null)
  const shownId = shownItem?.id
  const bodySrc = isPoster ? hero.bodySrc : null
  useLayoutEffect(() => {
    const figure = figureRef.current
    const last = lastFigureRef.current
    if (last && figure && !isTrying && last.itemId !== shownId) {
      const thumb = last.itemType === itemType && !isComparing
        ? document.querySelector(`.stickerCatalog [data-shop-item-id="${shownId}"] :is(.stickerThumb, .pilotPickerArt)`)
        : null
      swapFigure({
        figure,
        previous: last.copy,
        ghostHost: ghostRef.current,
        thumb,
        // Fireball's hand sits elsewhere, so it always swaps the whole figure.
        sameBody: Boolean(bodySrc) && last.bodySrc === bodySrc && !bodySrc.includes("fireball"),
        flashes,
      })
    }
    lastFigureRef.current = { itemId: shownId, itemType, bodySrc, copy: figure?.cloneNode(true) }
  }, [shownId, itemType, bodySrc, isTrying, isComparing, flashes])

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
        data-preview-item={shownId}
      >
        <div className="rackGhost" ref={ghostRef} aria-hidden="true" inert />
        {isPoster ? (
          <div className={`rackFigure isSkin${hero.heldSrc ? " isHot" : ""}`} ref={figureRef}>
            <img
              key={hero.bodySrc}
              className="rackBody"
              src={hero.bodySrc}
              alt=""
              width="1086"
              height="814"
              decoding="async"
              draggable="false"
              onError={() => setFailedPoster(hero.bodySrc)}
            />
            <span className="rackHit" aria-hidden="true">
              {hero.heldSrc
                ? <img src={hero.heldSrc} alt="" draggable="false" />
                : <ItemArt item={shownItem} playerName={playerName} />}
            </span>
          </div>
        ) : itemType === "profile_image" ? (
          <div className="rackFigure isPortrait" ref={figureRef}>
            <span className="rackStar" aria-hidden="true" />
            <div className="rackHit stickerPass">
              <ItemArt item={shownItem} playerName={playerName} />
            </div>
          </div>
        ) : (
          <div className="rackFigure isArena" ref={figureRef}>
            <div className="rackHit">
              <ArenaStadium arena={stageArena} />
              <button
                type="button"
                className={`stickerTarget${isSkin ? " isSkin" : ""}`}
                aria-label="Hit preview target"
                data-charge={targetSkin?.reactive ? (hits >= 10 ? 10 : hits >= 5 ? 5 : 0) : undefined}
                style={targetStyle}
                onClick={() => setStageMode("trial", hits + 1)}
              >
                <ItemArt item={targetSkin} playerName={playerName} />
              </button>
            </div>
          </div>
        )}
        {isTrying ? (
          <span className="stickerHits" aria-live="polite">
            <span key={hits}>{hits} {hits === 1 ? "hit" : "hits"}</span>
          </span>
        ) : null}
        {isComparing ? <span className="stickerHits">Equipped</span> : null}
      </div>

      <div className={`stickerInfo${actionFeedback ? " hasSignal" : ""}`}>
        <div className="rackCaption">
          <div className="rackTitleSpace">
            <div className="rackName" key={shownId} style={{ "--letters": Math.max(shownItem?.name?.length ?? 1, 6) }}>
              <span className="rackNameBack" aria-hidden="true"><NameLetters name={shownItem?.name ?? ""} /></span>
              <h2 aria-label={shownItem?.name}><NameLetters name={shownItem?.name ?? ""} /></h2>
            </div>
          </div>
          {shownItem?.description && <p className="stickerDescription">{shownItem.description}</p>}
        </div>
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
