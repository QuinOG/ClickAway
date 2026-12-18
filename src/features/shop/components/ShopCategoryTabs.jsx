/*
 * Pill tabs above the sticker shelf. Arrow keys wrap, Home and End jump, and
 * only the active tab is a tab stop.
 */
export default function ShopCategoryTabs({
  tabs = [],
  activeCategoryId,
  panelId,
  onChange,
}) {
  function handleKeyDown(event, index) {
    const nextIndex = event.key === "ArrowRight" ? (index + 1) % tabs.length
      : event.key === "ArrowLeft" ? (index - 1 + tabs.length) % tabs.length
        : event.key === "Home" ? 0
          : event.key === "End" ? tabs.length - 1 : null
    if (nextIndex === null) return
    event.preventDefault()
    const nextTab = event.currentTarget.parentElement.querySelectorAll('[role="tab"]')[nextIndex]
    nextTab.focus()
    onChange?.(tabs[nextIndex].id, nextTab)
  }

  return (
    <div className="stickerTabs" role="tablist" aria-label="Shop categories">
      {tabs.map((tab, index) => {
        const isActive = tab.id === activeCategoryId

        return (
          <button
            key={tab.id}
            id={`shop-tab-${tab.id}`}
            role="tab"
            type="button"
            className={isActive ? "isActive" : undefined}
            aria-selected={isActive}
            aria-controls={isActive ? panelId : undefined}
            tabIndex={isActive ? 0 : -1}
            onKeyDown={(event) => handleKeyDown(event, index)}
            onClick={(event) => onChange?.(tab.id, event.currentTarget)}
          >
            {tab.label}
            <span className="uiVisuallyHidden">, {tab.ownedCount} of {tab.itemCount} owned</span>
          </button>
        )
      })}
    </div>
  )
}
