import { useEffect, useRef } from "react"

import { PartEmblem } from "../../../components/art/GameIcons.jsx"
import { getPassiveModuleById } from "../../../constants/buildcraft.js"
import { useArmoryBayMotion } from "../armoryBayMotion.js"

// Balanced parts share their slot's art, as in PartEmblem.
const SLOT_ART = { tempoCore: "slot-tempo", streakLens: "slot-streak", powerRig: "slot-power" }

function getBayArtSrc(partId, slotId) {
  const name = !partId || partId.endsWith("_balanced") ? SLOT_ART[slotId] : partId
  return `/art/parts/large/${name}.webp`
}

function ModTile({ module, slotId, isInstalled, isShown, isLocked, isHighlighted, tileRef, onPick }) {
  const isPreviewing = isShown && !isInstalled
  const stateText = isLocked
    ? `Unlocks at Level ${module.unlockLevel}`
    : isInstalled
      ? "Installed"
      : isPreviewing
        ? "Previewing"
        : "Preview"

  return (
    <button
      ref={tileRef}
      type="button"
      data-part-id={module.id}
      data-highlighted={isHighlighted ? "true" : undefined}
      className={`armoryModTile${isShown ? " isShown" : ""}${isPreviewing ? " isPreviewing" : ""}${isInstalled ? " isInstalled" : ""}${isLocked ? " isLocked" : ""}${isHighlighted ? " isHighlighted" : ""}`}
      aria-pressed={isShown}
      aria-label={`${module.label}, ${stateText}`}
      title={`${module.label}: ${module.description}`}
      onClick={() => onPick(module)}
    >
      <PartEmblem partId={module.id} slotId={slotId} size={56} />
      <span className="armoryTileCaption">{module.label.replace(/ (Rig|Streak)$/, "")}</span>
      {isInstalled ? <em aria-hidden="true">✓</em> : null}
      {isLocked ? <em aria-hidden="true">Lv {module.unlockLevel}</em> : null}
    </button>
  )
}

function ModBay({ slot, modules, installedId, previewId, isFocused, highlightedPartId, registerTileRef, playerLevel, onPick, onFocus, bayRef }) {
  const shownId = previewId || installedId
  const shownModule = getPassiveModuleById(shownId)

  const isLocked = Boolean(previewId && shownModule && playerLevel < shownModule.unlockLevel)
  const stateLabel = isLocked ? "Locked" : previewId ? "Preview" : "Installed"

  return (
    <section
      className={`armoryModBay tone-${slot.id}${isFocused ? " isFocused" : ""}${previewId ? " hasPreview" : ""}${isLocked ? " isLockedPreview" : ""}`}
      aria-labelledby={`armory-bay-${slot.id}`}
      ref={bayRef}
    >
      <div className="armoryBayFrame">
        <div className="armoryBayRoom" aria-hidden="true">
          <span className="armoryBayBack" />
          <span className="armoryBayCeiling" />
          <span className="armoryBayFloor" />
          <span className="armoryBayWallLeft" />
          <span className="armoryBayWallRight" />
          <span className="armoryBayShutter" />
        </div>
        <div className="armoryModBayArt" aria-hidden="true">
          <span className="armoryBayStar" />
          <span className="armoryBayFoot" />
          <img className="armoryModBayPart" src={getBayArtSrc(shownId, slot.id)} alt="" draggable="false" />
        </div>
        <p className="armoryModBayName">{shownModule?.label ?? slot.label}</p>
        {/* Covers a closed bay, so the whole bay opens it. */}
        <button type="button" className="armoryModBayBar" aria-expanded={isFocused} aria-controls={`parts-${slot.id}`} onClick={onFocus}>
          <h2 id={`armory-bay-${slot.id}`}>{slot.label}</h2>
          <small className={previewId ? "isPreview" : ""}>{stateLabel}</small>
        </button>
      </div>
      <div id={`parts-${slot.id}`} className="armoryModBayTiles" role="group" aria-label={`${slot.label} parts`}>
        {modules.map((module) => (
          <ModTile
            key={module.id}
            module={module}
            slotId={slot.id}
            isInstalled={module.id === installedId}
            isShown={module.id === shownId}
            isLocked={playerLevel < module.unlockLevel}
            isHighlighted={module.id === highlightedPartId}
            tileRef={(node) => registerTileRef(module.id, node)}
            onPick={onPick}
          />
        ))}
      </div>
    </section>
  )
}

export default function ArmoryModBays({
  loadoutId,
  slots,
  moduleOptionsBySlot,
  installedModuleIds,
  previewBySlot,
  focusedSlotId,
  highlightedPartId = null,
  canFocusHighlightedPart = true,
  playerLevel,
  onPickModule,
  onFocusSlot,
  focusedBayRef,
  children,
}) {
  const gridRef = useRef(null)
  const tileRefs = useRef({})
  const focusIndex = slots.findIndex((slot) => slot.id === focusedSlotId)
  const installedIds = slots.map((slot) => installedModuleIds?.[slot.key] ?? slot.defaultModuleId)
  const shownIds = slots.map((slot, index) => previewBySlot[slot.key] ?? installedIds[index])
  useArmoryBayMotion(gridRef, { loadoutId, focusIndex, shownIds, installedIds })
  const registerTileRef = (moduleId, node) => {
    if (node) tileRefs.current[moduleId] = node
    else delete tileRefs.current[moduleId]
  }

  useEffect(() => {
    if (!highlightedPartId || !canFocusHighlightedPart) return
    const tile = tileRefs.current[highlightedPartId]
    if (!tile) return
    tile.scrollIntoView?.({ behavior: "smooth", block: "center", inline: "nearest" })
    tile.focus?.({ preventScroll: true })
  }, [canFocusHighlightedPart, highlightedPartId])

  return (
    <div className="armoryModBays" data-focus={focusIndex} ref={gridRef}>
      {slots.map((slot, index) => (
        <ModBay
          key={slot.id}
          slot={slot}
          modules={moduleOptionsBySlot[slot.id] ?? []}
          installedId={installedIds[index]}
          previewId={previewBySlot[slot.key] ?? null}
          isFocused={slot.id === focusedSlotId}
          highlightedPartId={highlightedPartId}
          registerTileRef={registerTileRef}
          playerLevel={playerLevel}
          onPick={(module) => onPickModule(slot, module)}
          onFocus={() => onFocusSlot(slot.id)}
          bayRef={slot.id === focusedSlotId ? focusedBayRef : undefined}
        />
      ))}
      {children}
    </div>
  )
}
