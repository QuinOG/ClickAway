import PageHeader from "../components/PageHeader.jsx"
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { Link, useInRouterContext, useLocation } from "react-router-dom"
import toast from "react-hot-toast"
import { useFeedbackPreferences } from "../app/useFeedbackPreferences.js"
import { PILOT_PORTRAIT_ITEM_ID, SHOP_CATEGORIES, SHOP_ITEMS_BY_ID, isShopShelfItem } from "../constants/shopCatalog.js"
import { canAnimateRack, clearRackEffects, dropRackItems, playEquip, playUnlock, turnRack } from "../features/shop/rackMotion.js"
import { celebrateShopEquip, celebrateShopPurchase } from "../features/shop/shopPurchaseEquipCelebration.js"
import ShopCategoryTabs from "../features/shop/components/ShopCategoryTabs.jsx"
import ShopHeroHeader from "../features/shop/components/ShopHeroHeader.jsx"
import ShopItemCard from "../features/shop/components/ShopItemCard.jsx"
import ShopPilotPicker from "../features/shop/components/ShopPilotPicker.jsx"
import { getShopItemStatus, isShopItemOwned } from "../utils/shopUtils.js"
import { FEEDBACK_EVENTS } from "../constants/feedbackEvents.js"
import { useActionFeedback } from "../hooks/useActionFeedback.js"
import "../features/shop/rackShop.css"

const SHOP_ITEMS = SHOP_CATEGORIES.flatMap((category) => category.items)
// The five pilot picks sit inside the Pilot Portrait card, so they are not stickers of their own.
function getShelves(ownedIds) {
  return Object.fromEntries(SHOP_CATEGORIES.map(category => [
    category.id, category.items.filter(item => isShopShelfItem(item, ownedIds)),
  ]))
}
const TAB_LABELS = {
  button_skins: "Button skins",
  arena_themes: "Arenas",
  profile_images: "Portraits",
}
// Fireball opens the shop on the poster; the other tabs open on their first paid item.
const INITIAL_SELECTION = {
  button_skins: "skin_fireball",
  arena_themes: "theme_sunset",
  profile_images: "profile_pilot_knight",
}
const CATEGORY_BY_TYPE = {
  button_skin: "button_skins",
  arena_theme: "arena_themes",
  profile_image: "profile_images",
}
const PANEL_ID = "shop-catalog-panel"

function getOwnedCount(items, ownedItemIds) {
  return items.filter((item) => isShopItemOwned(item, ownedItemIds)).length
}

function getEquipConfirmationMessage(item) {
  if (item?.type === "profile_image") {
    return `${item.name} equipped. Your profile portrait is updated.`
  }
  return `${item.name} equipped. Your live loadout is updated.`
}

function ShopReturnLink({ to, className, children }) {
  const isInRouter = useInRouterContext()
  if (isInRouter) return <Link to={to} className={className}>{children}</Link>
  return <a href={to} className={className}>{children}</a>
}

function ShopPageContent({
  openPortraits = false,
  locationState = null,
  playerName = "Player",
  coins = 0,
  ownedItems = [],
  onPurchase,
  onEquip,
  equippedButtonSkinId = "skin_button",
  equippedArenaThemeId = "theme_default",
  equippedProfileImageId = "profile_default",
}) {
  const { effectivePreferences } = useFeedbackPreferences()
  const { signalAction } = useActionFeedback()
  const openedForPortraits = Boolean(openPortraits || locationState?.categoryId === "profile_images")
  const fromPlay = locationState?.returnTo === "/game" && !openedForPortraits
  const playRoute = locationState?.recordingDuel ? "/game?recordDuel=1" : "/game"
  const showReturn = fromPlay || openedForPortraits || locationState?.returnTo === "/profile"
  const shelves = useMemo(() => getShelves(ownedItems), [ownedItems])
  const shelfCount = Object.values(shelves).reduce((sum, items) => sum + items.length, 0)
  const reward = SHOP_ITEMS_BY_ID[locationState?.rewardId]
  const rewardCategory = reward?.achievementId && ownedItems.includes(reward.id) ? CATEGORY_BY_TYPE[reward.type] : null
  const [activeCategoryId, setActiveCategoryId] = useState(rewardCategory ?? (openedForPortraits ? "profile_images" : "button_skins"))
  const [selectedIds, setSelectedIds] = useState(() => {
    if (rewardCategory) return { ...INITIAL_SELECTION, [rewardCategory]: reward.id }
    return fromPlay ? { ...INITIAL_SELECTION, button_skins: equippedButtonSkinId } : INITIAL_SELECTION
  })
  const [ownedOnly, setOwnedOnly] = useState(false)
  const [pendingItemId, setPendingItemId] = useState(null)
  const [actionFeedback, setActionFeedback] = useState(null)
  // The face that is turning away. It is only mounted while the rack turns.
  const [leavingCategoryId, setLeavingCategoryId] = useState(null)
  const catalogRef = useRef(null)
  const stageRef = useRef(null)
  const prismRef = useRef(null)
  const activeIndex = SHOP_CATEGORIES.findIndex(category => category.id === activeCategoryId)
  const previousIndex = useRef(activeIndex)
  const previousFilter = useRef(ownedOnly)

  const equippedIds = {
    button_skins: equippedButtonSkinId,
    arena_themes: equippedArenaThemeId,
    profile_images: equippedProfileImageId,
  }
  const activeCategory = SHOP_CATEGORIES[activeIndex] ?? SHOP_CATEGORIES[0]
  const rawEquippedItem = SHOP_ITEMS_BY_ID[equippedIds[activeCategory.id]] ?? null
  const equippedItem = (rawEquippedItem && CATEGORY_BY_TYPE[rawEquippedItem.type] === activeCategory.id)
    ? rawEquippedItem
    : activeCategory.items.find((item) => isShopItemOwned(item, ownedItems)) ?? activeCategory.items[0] ?? null
  const rawSelectedItem = SHOP_ITEMS_BY_ID[selectedIds[activeCategory.id]] ?? null
  const selectedItem = (rawSelectedItem && CATEGORY_BY_TYPE[rawSelectedItem.type] === activeCategory.id)
    ? rawSelectedItem
    : equippedItem
  const selectedItemStatus = getShopItemStatus({
    item: selectedItem,
    coins,
    ownedItemIds: ownedItems,
    equippedButtonSkinId,
    equippedArenaThemeId,
    equippedProfileImageId,
  })

  const categoryOwnedCounts = useMemo(
    () => Object.fromEntries(SHOP_CATEGORIES.map((category) => [category.id, getOwnedCount(shelves[category.id], ownedItems)])),
    [ownedItems, shelves]
  )
  const totalOwnedCount = Object.values(categoryOwnedCounts).reduce((sum, count) => sum + count, 0)
  const tabs = SHOP_CATEGORIES.map((category) => ({
    id: category.id,
    label: TAB_LABELS[category.id] ?? category.title,
    itemCount: shelves[category.id].length,
    ownedCount: categoryOwnedCounts[category.id] ?? 0,
  }))
  const visibleItems = shelves[activeCategory.id].filter((item) => !ownedOnly || isShopItemOwned(item, ownedItems))

  // Bring the chosen sticker into the shelf's own scroll area without moving the page.
  useLayoutEffect(() => {
    const shelf = catalogRef.current
    const chosen = shelf?.querySelector(".stickerTile.isChosen")
    if (!chosen) return
    const top = chosen.offsetTop // the catalog is the offset parent (position: relative)
    if (top < shelf.scrollTop || top + chosen.offsetHeight > shelf.scrollTop + shelf.clientHeight) {
      shelf.scrollTop = Math.max(0, top - shelf.clientHeight / 3)
    }
  }, [activeCategoryId, ownedOnly, selectedItem?.id])

  // A filter change during a turn must not cancel removal of the outgoing face.
  useLayoutEffect(() => {
    const last = previousIndex.current
    previousIndex.current = activeIndex
    if (last === activeIndex || !canAnimateRack()) return undefined
    const step = ((activeIndex - last + 4) % 3) - 1
    const turn = turnRack(prismRef.current, step, () => setLeavingCategoryId(null))
    return () => turn.cancel()
  }, [activeIndex])

  useLayoutEffect(() => {
    if (previousFilter.current !== ownedOnly && !leavingCategoryId) dropRackItems(catalogRef.current)
    previousFilter.current = ownedOnly
  }, [leavingCategoryId, ownedOnly])

  useEffect(() => clearRackEffects, [])

  // Only animate a confirmed action while its item is still on the counter.
  function playConfirmed(animate, item, button) {
    const stage = stageRef.current
    if (!stage?.querySelector(`[data-shop-preview="${item.id}"]`)) return
    animate({ stage, item, button, flashes: effectivePreferences.flashes })
  }

  function selectItem(item) {
    if (!item) return
    const categoryId = CATEGORY_BY_TYPE[item.type ?? SHOP_ITEMS_BY_ID[item.id]?.type]
    if (categoryId) setSelectedIds((ids) => ({ ...ids, [categoryId]: item.id }))
  }

  function handleShelfSelect(item, source) {
    selectItem(item)
    setActionFeedback(null)
    signalAction(source, {
      eventName: FEEDBACK_EVENTS.SELECTION,
      eventId: `shop-select-${item.id}`,
    })
  }

  function handleOwnedOnlyChange(event) {
    const nextOwnedOnly = event.target.checked
    setOwnedOnly(nextOwnedOnly)
    // Keep the poster on something the filtered shelf still shows.
    if (nextOwnedOnly && !selectedItemStatus.isOwned) {
      const nextVisibleItems = shelves[activeCategory.id].filter((item) => isShopItemOwned(item, ownedItems))
      const fallbackOwnedItem = (equippedItem && isShopItemOwned(equippedItem, ownedItems))
        ? equippedItem
        : nextVisibleItems[0] ?? null
      if (fallbackOwnedItem) selectItem(fallbackOwnedItem)
    }
    signalAction(event.currentTarget, {
      eventName: FEEDBACK_EVENTS.FILTER,
      eventId: `shop-owned-only-${nextOwnedOnly ? "on" : "off"}`,
    })
  }

  async function handlePurchase(item, source) {
    if (pendingItemId) return false

    selectItem(item)
    setPendingItemId(item.id)
    setActionFeedback({ kind: "pending", message: `Unlocking ${item.name}...` })
    signalAction(source, { state: "pending", silent: true })

    try {
      const purchaseResult = await onPurchase?.(item)
      if (purchaseResult?.discarded) {
        setActionFeedback(null)
        signalAction(source, { state: "idle", silent: true })
        return false
      }
      if (purchaseResult?.ok) {
        celebrateShopPurchase({ enabled: effectivePreferences.flashes })
        playConfirmed(playUnlock, item, source)
        setActionFeedback({ kind: "success", message: `${item.name} unlocked. Preview held - equip when ready.` })
        signalAction(source, {
          eventName: FEEDBACK_EVENTS.PURCHASE,
          eventId: `purchase-${item.id}`,
        })
        return true
      }

      const message = purchaseResult?.error || `Could not unlock ${item.name}.`
      setActionFeedback({ kind: "error", message })
      signalAction(source, { state: "denied", eventName: FEEDBACK_EVENTS.ACTION_DENY })
      toast.error(message)
      return false
    } catch (error) {
      const message = error?.message || `Could not unlock ${item.name}.`
      setActionFeedback({ kind: "error", message })
      signalAction(source, { state: "denied", eventName: FEEDBACK_EVENTS.ACTION_DENY })
      toast.error(message)
      return false
    } finally {
      setPendingItemId(null)
    }
  }

  async function handleEquip(item, source) {
    if (pendingItemId) return false

    selectItem(item)
    setPendingItemId(item.id)
    setActionFeedback({ kind: "pending", message: `Equipping ${item.name}...` })
    signalAction(source, { state: "pending", silent: true })

    try {
      const equipResult = await onEquip?.(item)
      if (equipResult?.discarded) {
        setActionFeedback(null)
        signalAction(source, { state: "idle", silent: true })
        return false
      }
      if (equipResult?.ok) {
        celebrateShopEquip({ enabled: effectivePreferences.flashes })
        playConfirmed(playEquip, item, source)
        setActionFeedback({ kind: "success", message: getEquipConfirmationMessage(item) })
        signalAction(source, {
          eventName: FEEDBACK_EVENTS.EQUIP,
          eventId: `equip-${item.id}`,
        })
        return true
      }

      const message = equipResult?.error || `Could not equip ${item.name}.`
      setActionFeedback({ kind: "error", message })
      signalAction(source, { state: "denied", eventName: FEEDBACK_EVENTS.ACTION_DENY })
      toast.error(message)
      return false
    } catch (error) {
      const message = error?.message || `Could not equip ${item.name}.`
      setActionFeedback({ kind: "error", message })
      signalAction(source, { state: "denied", eventName: FEEDBACK_EVENTS.ACTION_DENY })
      toast.error(message)
      return false
    } finally {
      setPendingItemId(null)
    }
  }

  function renderItems(categoryId, items) {
    return items.map((item) => (
      <Fragment key={item.id}>
        <ShopItemCard
          item={item}
          coins={coins}
          ownedItemIds={ownedItems}
          isSelected={item.id === (categoryId === activeCategory.id ? selectedItem?.id : selectedIds[categoryId])}
          equippedButtonSkinId={equippedButtonSkinId}
          equippedArenaThemeId={equippedArenaThemeId}
          equippedProfileImageId={equippedProfileImageId}
          playerName={playerName}
          onSelect={handleShelfSelect}
          actionSourceAware
        />
        {item.id === PILOT_PORTRAIT_ITEM_ID ? (
          <ShopPilotPicker
            selectedItemId={selectedItem?.id ?? ""}
            equippedProfileImageId={equippedProfileImageId}
            onSelect={handleShelfSelect}
          />
        ) : null}
      </Fragment>
    ))
  }

  return (
    <div className="rackShop" ref={stageRef}>
      <PageHeader title={<><span className="uiVisuallyHidden">Cosmetic</span> shop</>} id="shop-title">
        {showReturn ? (
          <ShopReturnLink to={fromPlay ? playRoute : "/profile"} className="stickerReturnLink">
            <span aria-hidden="true">{"←"}</span> Back to {fromPlay ? "Play" : "Profile"}
          </ShopReturnLink>
        ) : null}
        <div className="stickerProgress">
          <span><b>{totalOwnedCount} / {shelfCount}</b> owned</span>
          <label className="stickerFilter">
            <input type="checkbox" checked={ownedOnly} onChange={handleOwnedOnlyChange} />
            <i aria-hidden="true" />
            Owned only
          </label>
        </div>
      </PageHeader>
      <div className="rackRoom" aria-hidden="true" />
      <div className="rackStage">
        <div className="rackSlash" aria-hidden="true" />
        <div className="rackCounter" aria-hidden="true" />
        <ShopHeroHeader
          playerName={playerName}
          coins={coins}
          selectedItem={selectedItem}
          selectedItemStatus={selectedItemStatus}
          equippedItem={equippedItem}
          buttonSkin={SHOP_ITEMS_BY_ID[equippedButtonSkinId] ?? SHOP_ITEMS[0]}
          arenaTheme={SHOP_ITEMS_BY_ID[equippedArenaThemeId] ?? null}
          isSubmitting={pendingItemId === selectedItem?.id}
          isBusy={Boolean(pendingItemId) && pendingItemId !== selectedItem?.id}
          onPurchase={handlePurchase}
          onEquip={handleEquip}
          actionFeedback={actionFeedback}
          actionSourceAware
          flashes={effectivePreferences.flashes}
        />

        <section className="stickerShelf" aria-labelledby="shop-title">
          <div className="rackBar">
            <ShopCategoryTabs
              tabs={tabs}
              activeCategoryId={activeCategory.id}
              panelId={PANEL_ID}
              onChange={(categoryId, source) => {
                if (categoryId !== activeCategory.id && canAnimateRack()) setLeavingCategoryId(activeCategory.id)
                setActiveCategoryId(categoryId)
                setActionFeedback(null)
                setOwnedOnly(false)
                signalAction(source, {
                  eventName: FEEDBACK_EVENTS.FILTER,
                  eventId: `shop-filter-${categoryId}`,
                })
              }}
            />
          </div>

          <div className="rackView">
            <span className="rackDisc" aria-hidden="true" />
            <div
              className="rackPrism"
              ref={prismRef}
              data-angle={activeIndex * -120}
              style={{ rotate: `y ${activeIndex * -120}deg` }}
            >
              {leavingCategoryId && leavingCategoryId !== activeCategory.id ? (
                <div
                  className="rackFace"
                  style={{ "--face": `${SHOP_CATEGORIES.findIndex((category) => category.id === leavingCategoryId) * 120}deg` }}
                  aria-hidden="true"
                  inert
                >
                  <div className="rackList" data-shop-family={leavingCategoryId}>
                    {renderItems(leavingCategoryId, shelves[leavingCategoryId])}
                  </div>
                </div>
              ) : null}
              <div className="rackFace" style={{ "--face": `${activeIndex * 120}deg` }}>
                <div
                  key={`${activeCategory.id}-${ownedOnly}`}
                  ref={catalogRef}
                  id={PANEL_ID}
                  className="rackList stickerCatalog"
                  role="tabpanel"
                  aria-labelledby={`shop-tab-${activeCategory.id}`}
                  tabIndex={0}
                  data-shop-family={activeCategory.id}
                >
                  {visibleItems.length === 0 ? (
                    <div className="stickerEmpty" role="status">
                      <p>No owned items in {activeCategory.title.toLowerCase()} yet.</p>
                      {ownedOnly ? (
                        <button
                          type="button"
                          className="stickerEmptyReset"
                          onClick={() => setOwnedOnly(false)}
                        >
                          Show all items
                        </button>
                      ) : null}
                    </div>
                  ) : renderItems(activeCategory.id, visibleItems)}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}

function ShopPageWithRouter(props) {
  const location = useLocation()
  return <ShopPageContent {...props} locationState={location.state} />
}

export default function ShopPage(props) {
  const isInRouter = useInRouterContext()
  if (isInRouter) return <ShopPageWithRouter {...props} />
  return <ShopPageContent {...props} locationState={null} />
}
