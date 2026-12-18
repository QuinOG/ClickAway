import { useId, useState } from "react"
import { MODULE_SLOTS, LOADOUT_POWERUPS, PASSIVE_LOADOUT_MODULES } from "../../../constants/buildcraft.js"
import { ModuleSlotGlyph, PowerupGlyph } from "../../buildcraft/loadoutBuildcraftGlyphIcons.jsx"
import { getUnlockText } from "../armoryUtils.js"
import ArmoryStateEmblem from "./ArmoryStateEmblem.jsx"
import { PartEmblem, PowerEmblem } from "../../../components/art/GameIcons.jsx"
import { useOverlayDismiss } from "../useOverlayDismiss.js"

// A wall panel is a lane's parts sorted by level, so "what's next" reads in
// order rather than as a shuffled grid.
function ArmoryUnlockWallPanel({
  tone,
  label,
  description,
  headerGlyph,
  renderPartGlyph,
  parts,
  playerLevel,
  installedPartIds,
}) {
  const sortedParts = [...parts].sort((a, b) => a.unlockLevel - b.unlockLevel)
  const ownedCount = parts.filter((part) => playerLevel >= part.unlockLevel).length

  return (
    <section className={`acxLane tone-${tone}`} aria-label={label}>
      <header className="acxLaneHead">
        <span className="acxLaneGlyph" aria-hidden="true">{headerGlyph}</span>
        <span className="acxLaneTitles">
          <h3 className="acxLaneTitle">{label}</h3>
          <p className="acxLaneLead">{description}</p>
        </span>
        <span className="acxLaneCount">{ownedCount}/{parts.length}</span>
      </header>

      <ul className="acxLaneList">
        {sortedParts.map((part) => {
          const isOwned = playerLevel >= part.unlockLevel
          const isInstalled = installedPartIds.has(part.id)
          const visualState = isInstalled ? "installed" : isOwned ? "owned" : "locked"

          return (
            <li
              key={part.id}
              className={`armoryUnlockWallItem acxPart tone-${tone} ${isOwned ? "isOwned" : "isLocked"} ${isInstalled ? "isInstalled" : ""}`}
              data-armory-state={visualState}
            >
              <span className="acxPartStage" aria-hidden="true">{renderPartGlyph(part)}</span>
              <span className="acxPartBody">
                <strong className="acxPartLabel">{part.label}</strong>
                <span className="acxPartMeta">{part.description}</span>
              </span>
              <span className="acxPartFoot">
                <span className="acxLevel" aria-label={getUnlockText(part.unlockLevel)}>Lv {part.unlockLevel}</span>
                {isInstalled ? <ArmoryStateEmblem state="installed" label="Installed" compact />
                  : isOwned ? <ArmoryStateEmblem state="owned" compact />
                  : <ArmoryStateEmblem state="locked" compact />}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/**
 * The Unlock Wall (Phase 11): every module and power in the game in one
 * browsable collection. Owned parts show full art, locked parts show a
 * silhouette with their level requirement.
 */
const WALL_TABS = [{ id: "all", label: "All" }, ...MODULE_SLOTS.map((slot) => ({ id: slot.id, label: slot.label })), { id: "power", label: "Powers" }]

export default function ArmoryUnlockWall({ isOpen, onClose, playerLevel, activeLoadout }) {
  const [activeTab, setActiveTab] = useState("all")
  const dialogRef = useOverlayDismiss(isOpen, onClose)
  const tabsId = useId()
  function handleTabKeyDown(event) {
    const index = WALL_TABS.findIndex((tab) => tab.id === activeTab)
    const nextIndex = { ArrowRight: (index + 1) % WALL_TABS.length, ArrowLeft: (index + WALL_TABS.length - 1) % WALL_TABS.length, Home: 0, End: WALL_TABS.length - 1 }[event.key]
    if (nextIndex === undefined) return
    event.preventDefault()
    setActiveTab(WALL_TABS[nextIndex].id)
    event.currentTarget.parentElement.querySelectorAll('[role="tab"]')[nextIndex].focus()
  }
  if (!isOpen) return null

  const allParts = [...PASSIVE_LOADOUT_MODULES, ...LOADOUT_POWERUPS]
  const ownedCount = allParts.filter((part) => playerLevel >= part.unlockLevel).length
  const collectionPercent = allParts.length > 0 ? Math.round((ownedCount / allParts.length) * 100) : 0
  const nextUnlock = allParts
    .filter((part) => playerLevel < part.unlockLevel)
    .sort((a, b) => a.unlockLevel - b.unlockLevel)[0] ?? null
  const installedPartIds = new Set([
    ...Object.values(activeLoadout?.moduleIds ?? {}),
    ...(activeLoadout?.powerupIds ?? []),
  ])

  return (
    <>
      <div className="armoryUnlockWallScrim" onClick={onClose} aria-hidden="true" />
      <section className="armoryUnlockWall" ref={dialogRef} tabIndex={-1} aria-modal="true" role="dialog" aria-label="Unlock wall">
        <header className="armoryUnlockWallHeader">
          <div>
            <p className="armoryUnlockWallEyebrow">Unlock Wall</p>
            <h2 className="armoryUnlockWallTitle">Every part in the workshop</h2>
          </div>
          <button type="button" className="secondaryButton" onClick={onClose}>
            Close
          </button>
        </header>

        <div className="acx acxWall">
          <div className="acxWallTop">
            <section className="acxCollection" aria-label="Parts collection summary">
              <span className="acxKicker">Workshop collection</span>
              <div className="acxCollectionCount">
                <strong>{collectionPercent}%</strong>
                <span>{ownedCount} of {allParts.length} parts collected</span>
              </div>
              <div
                className="acxBar isLarge"
                role="progressbar"
                aria-label="Parts collected"
                aria-valuemin="0"
                aria-valuemax={allParts.length}
                aria-valuenow={ownedCount}
              >
                <i style={{ width: `${collectionPercent}%` }} />
              </div>
              <div className="acxLegend" aria-label="Part state legend">
                <ArmoryStateEmblem state="installed" compact />
                <ArmoryStateEmblem state="owned" compact />
                <ArmoryStateEmblem state="locked" compact />
              </div>
            </section>

            {nextUnlock ? (
              <section className="acxNext" aria-label="Next unlock">
                <span className="acxNextStage" aria-hidden="true">
                  {LOADOUT_POWERUPS.includes(nextUnlock)
                    ? <PowerEmblem powerupId={nextUnlock.id} size={112} />
                    : <PartEmblem partId={nextUnlock.id} slotId={nextUnlock.slotId} size={112} />}
                </span>
                <span className="acxNextCopy">
                  <span className="acxKicker">Next unlock · Level {nextUnlock.unlockLevel}</span>
                  <strong>{nextUnlock.label}</strong>
                  <span>{nextUnlock.description}</span>
                </span>
                <span className="acxNextGap">
                  <b>{Math.max(1, nextUnlock.unlockLevel - playerLevel)}</b>
                  <small>{nextUnlock.unlockLevel - playerLevel === 1 ? "level away" : "levels away"}</small>
                </span>
              </section>
            ) : (
              <section className="acxNext isComplete" aria-label="Next unlock">
                <span className="acxNextCopy">
                  <span className="acxKicker">Collection complete</span>
                  <strong>Every part is unlocked.</strong>
                </span>
              </section>
            )}
          </div>

          <div className="acxTabs" role="tablist" aria-label="Part categories">
            {WALL_TABS.map((tab) => (
              <button key={tab.id} type="button" role="tab" id={`${tabsId}-${tab.id}`} aria-controls={`${tabsId}-panel`} tabIndex={activeTab === tab.id ? 0 : -1} onKeyDown={handleTabKeyDown} aria-selected={activeTab === tab.id} className={`acxTab tone-${tab.id} ${activeTab === tab.id ? "isActive" : ""}`} onClick={() => setActiveTab(tab.id)}>
                {tab.label}
              </button>
            ))}
          </div>

          <div className={`acxLanes tab-${activeTab}`} role="tabpanel" id={`${tabsId}-panel`} aria-labelledby={`${tabsId}-${activeTab}`}>
            {MODULE_SLOTS.filter((slot) => activeTab === "all" || activeTab === slot.id).map((slot) => (
              <ArmoryUnlockWallPanel
                key={slot.id}
                tone={slot.id}
                label={slot.label}
                description={slot.description}
                headerGlyph={<ModuleSlotGlyph slotId={slot.id} />}
                renderPartGlyph={(part) => <PartEmblem partId={part.id} slotId={slot.id} size={80} />}
                parts={PASSIVE_LOADOUT_MODULES.filter((module) => module.slotId === slot.id)}
                playerLevel={playerLevel}
                installedPartIds={installedPartIds}
              />
            ))}

            {activeTab === "all" || activeTab === "power" ? <ArmoryUnlockWallPanel
              tone="power"
              label="Powers"
              description="Powers you can equip to keys 1, 2, and 3."
              headerGlyph={<PowerupGlyph powerupId="" />}
              renderPartGlyph={(part) => <PowerEmblem powerupId={part.id} size={80} />}
              parts={LOADOUT_POWERUPS}
              playerLevel={playerLevel}
              installedPartIds={installedPartIds}
            /> : null}
          </div>
        </div>
      </section>
    </>
  )
}
