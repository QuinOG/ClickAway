import { useState } from "react"

import { PowerEmblem } from "../../../components/art/GameIcons.jsx"
import { LOADOUT_POWERUPS, getPowerupById } from "../../../constants/buildcraft.js"
import { getPowerupOptionPresentation } from "../../../constants/buildcraftPresentation.js"
import { getPowerupExactChips } from "../armoryUtils.js"
import { useOverlayDismiss } from "../useOverlayDismiss.js"
import ArmoryCadenceTimeline from "./ArmoryCadenceTimeline.jsx"
import ArmoryPartsGallery from "./ArmoryPartsGallery.jsx"
import { ArmoryDetailPanel, ArmoryHotbarButton } from "./ArmorySharedUiComponents.jsx"

// Powerup editor: the three hotbar keys and the powerup gallery for the
// key being edited, opened from the Armory footer.
export default function ArmoryPowerEditor({
  isOpen,
  onClose,
  loadout,
  presentation,
  playerLevel,
  hotbarApi,
  highlightedPartId = null,
  canFocusHighlightedPart = true,
  onClearHighlightedPart = null,
}) {
  const dialogRef = useOverlayDismiss(isOpen, onClose)
  const [draggedKeyIndex, setDraggedKeyIndex] = useState(null)

  if (!isOpen) return null

  const editingIndex = hotbarApi.editingPowerSlotIndex
  function selectKey(index) {
    if (index !== editingIndex) onClearHighlightedPart?.()
    hotbarApi.setEditingPowerSlotIndex(index)
  }

  function handleKeyNavigation(event) {
    const tabs = event.currentTarget.querySelectorAll('[role="tab"]')
    const next = event.key === "ArrowRight" ? (editingIndex + 1) % tabs.length
      : event.key === "ArrowLeft" ? (editingIndex + tabs.length - 1) % tabs.length
        : event.key === "Home" ? 0
          : event.key === "End" ? tabs.length - 1 : null
    if (next === null) return
    event.preventDefault()
    selectKey(next)
    tabs[next].focus()
  }

  const inspectedPower = getPowerupById(hotbarApi.selectedPowerupId)
  const inspectedPowerCopy = getPowerupOptionPresentation(hotbarApi.selectedPowerupId)
  const editingSlot = presentation.powerSlots?.[editingIndex] ?? null

  // Powers racked on another key stay live in the gallery and install as a swap.
  const powerParts = LOADOUT_POWERUPS.map((powerup) => {
    const rackedIndex = loadout.powerupIds.indexOf(powerup.id)
    return {
      ...powerup,
      rackedOnKey: rackedIndex !== -1 && rackedIndex !== editingIndex ? rackedIndex + 1 : null,
    }
  })

  return (
    <div className="armoryPowerEditorBackdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div
        className="armoryPowerEditor"
        role="dialog"
        aria-modal="true"
        aria-labelledby="armory-power-editor-title"
        ref={dialogRef}
        tabIndex={-1}
      >
        <header className="armoryPowerEditorHeader">
          <div>
            <p className="armoryPowerEditorEyebrow">Loadout hotbar</p>
            <h2 id="armory-power-editor-title">Powers</h2>
          </div>
          <button type="button" className="primaryButton" onClick={onClose}>Done</button>
        </header>

        <div className="armoryHotbarTabs" role="tablist" aria-label="Power keys" onKeyDown={handleKeyNavigation}>
          {presentation.powerSlots.map((powerSlot, index) => (
            <ArmoryHotbarButton
              key={`${powerSlot.id}-${index + 1}`}
              powerupId={powerSlot.id}
              index={index}
              cadenceLabel={powerSlot.cadenceLabel}
              isActive={editingIndex === index}
              isDragging={draggedKeyIndex === index}
              onClick={() => selectKey(index)}
              dragProps={{
                draggable: true,
                onDragStart: (event) => {
                  setDraggedKeyIndex(index)
                  event.dataTransfer.setData("application/x-clickaway-power-slot", String(index))
                  event.dataTransfer.effectAllowed = "move"
                },
                onDragEnd: () => setDraggedKeyIndex(null),
                onDragOver: (event) => event.preventDefault(),
                onDrop: (event) => {
                  event.preventDefault()
                  setDraggedKeyIndex(null)
                  const sourceSlot = event.dataTransfer.getData("application/x-clickaway-power-slot")
                  const fromIndex = /^[0-2]$/.test(sourceSlot) ? Number(sourceSlot) : -1
                  if (fromIndex >= 0) hotbarApi.swapPowerSlots(fromIndex, index)
                },
              }}
            />
          ))}
        </div>
        <p className="armoryHotbarEditingHint">
          <kbd>{editingIndex + 1}</kbd>
          Editing key {editingIndex + 1}. Pick a key above, or drag one onto another to swap.
        </p>

        <ArmoryPartsGallery
          key={`${loadout.id}:power:${editingIndex}`}
          tone="power"
          tabId={`power-key-${editingIndex}`}
          parts={powerParts}
          playerLevel={playerLevel}
          installedPartId={hotbarApi.selectedPowerupId}
          highlightedPartId={highlightedPartId}
          canFocusHighlightedPart={canFocusHighlightedPart}
          onClearHighlightedPart={onClearHighlightedPart}
          renderPartGlyph={(part, className) => <PowerEmblem powerupId={part.id} className={className} size={30} />}
          onInstallPart={hotbarApi.installPower}
          chargeMultiplier={presentation.roundRules?.powerupAwardMultiplier ?? 1}
          footer={(
            <>
              <ArmoryCadenceTimeline
                powerSlots={presentation.powerSlots}
                startingCharges={presentation.roundRules.startingPowerupCharges}
              />
              <ArmoryDetailPanel
                eyebrow={`Key ${editingIndex + 1}`}
                title={inspectedPower?.label ?? "Choose a power"}
                lead={inspectedPowerCopy.youGet}
                rows={[
                  { label: "Tradeoff", value: inspectedPowerCopy.youGiveUp },
                  { label: "Best in", value: inspectedPowerCopy.bestIn },
                ]}
                exactChips={getPowerupExactChips(
                  inspectedPower,
                  editingSlot?.awardEvery ?? inspectedPower?.awardEvery ?? 0
                )}
              />
            </>
          )}
        />
      </div>
    </div>
  )
}
