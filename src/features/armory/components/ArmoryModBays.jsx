import { useEffect, useRef } from "react"

import { PartEmblem } from "../../../components/art/GameIcons.jsx"
import { getPassiveModuleById } from "../../../constants/buildcraft.js"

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

  return (
    <section
      className={`armoryModBay tone-${slot.id}${isFocused ? " isFocused" : ""}${previewId ? " hasPreview" : ""}`}
      aria-labelledby={`armory-bay-${slot.id}`}
      ref={bayRef}
    >
      <button type="button" className="armoryModBayBar" onClick={onFocus}>
        <h2 id={`armory-bay-${slot.id}`}>{slot.label}</h2>
        <small className={previewId ? "isPreview" : ""}>{previewId ? "Preview" : "Installed"}</small>
      </button>
      <div className="armoryModBayArt" aria-hidden="true">
        <span className="armoryModBayRays" />
        <span className="armoryModBayBlast" />
        {/* Keyed by part so a new pick visibly seats into the bay. */}
        <PartEmblem key={shownId} partId={shownId} slotId={slot.id} size={160} className="armoryModBayPart" />
      </div>
      <p className="armoryModBayName">{shownModule?.label ?? slot.label}</p>
      <div className="armoryModBayTiles" role="group" aria-label={`${slot.label} parts`}>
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
  gridRef,
  children,
}) {
  const tileRefs = useRef({})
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
    <div className="armoryModBays" ref={gridRef}>
      {slots.map((slot) => (
        <ModBay
          key={slot.id}
          slot={slot}
          modules={moduleOptionsBySlot[slot.id] ?? []}
          installedId={installedModuleIds?.[slot.key] ?? slot.defaultModuleId}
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
