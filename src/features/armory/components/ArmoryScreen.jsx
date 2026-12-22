import PageHeader from "../../../components/PageHeader.jsx"
import { useCallback, useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"

import { PowerEmblem } from "../../../components/art/GameIcons.jsx"
import {
  MODULE_SLOTS,
  buildRoundRules,
  getPassiveModuleById,
} from "../../../constants/buildcraft.js"
import { getModuleOptionPresentation } from "../../../constants/buildcraftPresentation.js"
import { FEEDBACK_EVENTS } from "../../../constants/feedbackEvents.js"
import ArmoryCompareBench from "./ArmoryCompareBench.jsx"
import ArmoryModBays from "./ArmoryModBays.jsx"
import { getSlotStatRows, getStatChange } from "../armoryModStats.js"
import ArmoryPowerEditor from "./ArmoryPowerEditor.jsx"
import ArmorySpecSheet from "./ArmorySpecSheet.jsx"
import ArmoryTestRange from "./ArmoryTestRange.jsx"
import ArmoryUnlockCeremony from "./ArmoryUnlockCeremony.jsx"
import ArmoryUnlockWall from "./ArmoryUnlockWall.jsx"
import { ArmoryFirstTouchTip } from "./ArmorySharedUiComponents.jsx"
import ArmoryWalkthroughOverlay from "./ArmoryWalkthroughOverlay.jsx"
import "../../../styles/components/armory-bays.css"
import "../../../styles/components/armory-collection.css"
import "../../../styles/components/armory-experiences.css"
import "../../../styles/components/armory-dialogs.css"
import "../../../styles/components/armory-open-bay.css"

// Matches the stacked layout in armory-open-bay.css.
const STACKED_LAYOUT = "(max-width: 940px), (max-height: 599px)"

// What the focused bay's previewed mod does to the loadout, with Install.
function ArmoryBuildSummary({
  modeLabel,
  slot,
  modules,
  installedId,
  previewId,
  otherPreviewSlots = [],
  onFocusSlot,
  currentRules,
  previewRules,
  playerLevel,
  onInstall,
  onTryPart,
  onViewStats,
  onCancel,
}) {
  const installedModule = getPassiveModuleById(installedId)
  const previewModule = previewId ? getPassiveModuleById(previewId) : null
  const shownModule = previewModule ?? installedModule
  const rows = getSlotStatRows(modules)
  const isLocked = previewModule ? playerLevel < previewModule.unlockLevel : false
  const copy = getModuleOptionPresentation(shownModule?.id)
  const summaryRef = useRef(null)
  useEffect(() => {
    if (previewId && window.matchMedia?.(STACKED_LAYOUT).matches) {
      summaryRef.current?.scrollIntoView?.({ block: "nearest" })
    }
  }, [previewId])

  return (
    <section ref={summaryRef} className={`armoryBuildSummary${previewModule ? " isPreviewing" : ""}`} aria-label={`${slot.label} summary`}>
      <div className="armoryConsole">
        <div className="armoryBuildSummaryTitle" aria-live="polite">
          <small>
            <span>{slot.label} &middot; {modeLabel}</span>
            <span className={`armorySummaryBadge ${previewModule ? "isPreview" : "isInstalled"}`}>
              {previewModule ? "Preview · not installed" : "Installed"}
            </span>
          </small>
          <strong>
            {previewModule ? (
              <>{installedModule?.label} <span aria-hidden="true">→</span><span className="armoryVisuallyHidden">to</span> {previewModule.label}</>
            ) : (installedModule?.label ?? slot.label)}
          </strong>
          <p>{copy.youGet}{previewModule ? <> <em>{copy.youGiveUp}</em></> : null}</p>
          {otherPreviewSlots.length > 0 ? (
            <div className="armoryOtherPreviews" aria-label="Other bays with previews">
              <span>Also previewing:</span>
              {otherPreviewSlots.map((otherSlot) => (
                <button
                  key={otherSlot.id}
                  type="button"
                  className="armoryOtherPreviewChip"
                  onClick={() => onFocusSlot?.(otherSlot.id)}
                >
                  {otherSlot.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <dl className="armoryBuildSummaryStats">
          {rows.map((row) => {
            const change = previewRules ? getStatChange(row, currentRules, previewRules) : "same"
            return (
              <div key={row.rule} className={`armoryBuildStat is-${change}`}>
                <dt>{row.label}</dt>
                <dd>
                  {previewRules && change !== "same" ? (
                    <><i>{row.format(currentRules[row.rule])}</i> <span aria-hidden="true">→</span><span className="armoryVisuallyHidden">to</span> <b>{row.format(previewRules[row.rule])}</b></>
                  ) : <b>{row.format(currentRules[row.rule])}</b>}
                </dd>
              </div>
            )
          })}
        </dl>

        <div className="armoryConsoleLinks">
          {previewModule ? (
            <button type="button" className="armoryTextButton" onClick={onCancel}>Keep {installedModule?.label}</button>
          ) : (
            <p className="armoryBuildSummaryHint">Pick a part in any bay to preview before installing.</p>
          )}
          <button type="button" className="armoryTextButton isAccent" onClick={onViewStats}>View full stats ›</button>
        </div>
      </div>

      {previewModule ? (
        <div className="armoryBuildSummaryActions">
          {!isLocked && (
            <button type="button" className="armoryTryButton" onClick={() => onTryPart(previewModule)}>
              Try {previewModule.label} for 10s
            </button>
          )}
          <button type="button" className="armoryActionButton" disabled={isLocked} onClick={onInstall}>
            {isLocked ? `Unlocks at Level ${previewModule.unlockLevel}` : `Install ${previewModule.label}`}
          </button>
        </div>
      ) : null}
    </section>
  )
}

// Secondary loadout tools: rename, rules mode, analysis, reset, tour.
function ArmoryMoreMenu({ loadout, savedLoadouts, selectedMode, reviewApi, machineApi, compareApi, walkthroughApi }) {
  const menuRef = useRef(null)
  const openFromMenu = (open) => {
    menuRef.current.open = false
    menuRef.current.querySelector("summary").focus({ preventScroll: true })
    open()
  }
  useEffect(() => {
    const menu = menuRef.current
    const dismissOutside = (event) => {
      if (menu.open && !menu.contains(event.target)) menu.open = false
    }
    document.addEventListener("pointerdown", dismissOutside)
    document.addEventListener("focusin", dismissOutside)
    return () => {
      document.removeEventListener("pointerdown", dismissOutside)
      document.removeEventListener("focusin", dismissOutside)
    }
  }, [])

  return (
    <details className="armoryMoreMenu" ref={menuRef} onKeyDown={(event) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        menuRef.current.open = false
        menuRef.current.querySelector("summary").focus()
      }
    }}>
      <summary aria-label="More loadout options">•••</summary>
      <div className="armoryMoreMenuPanel">
        <div className="armoryMoreMenuGroup">
          <span className="armoryMoreMenuLabel">Loadout settings</span>
          {machineApi.isEditingName ? (
            <input
              className="armoryNameInput"
              aria-label="Loadout name"
              autoFocus
              value={machineApi.nameDraft}
              maxLength={24}
              onChange={(event) => machineApi.setNameDraft(event.target.value)}
              onBlur={machineApi.commitNameEdit}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault()
                  machineApi.commitNameEdit()
                }
                if (event.key === "Escape") {
                  event.preventDefault()
                  machineApi.cancelNameEdit()
                }
              }}
            />
          ) : (
            <button type="button" className="armoryMenuButton" onClick={machineApi.startNameEdit}>
              Rename {loadout.name}
            </button>
          )}
        </div>

        <div className="armoryMoreMenuGroup" role="group" aria-label="Game mode">
          <span className="armoryMoreMenuLabel">Stats mode</span>
          <div className="armoryModeSwitch">
            {reviewApi.modes.map((mode) => (
              <button
                key={mode.id}
                type="button"
                aria-pressed={mode.id === selectedMode.id}
                onClick={() => reviewApi.onModeChange?.(mode.id)}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        <div className="armoryMoreMenuGroup">
          <span className="armoryMoreMenuLabel">Loadout analysis</span>
          <button type="button" className="armoryMenuButton" onClick={() => openFromMenu(machineApi.openSpecSheet)}>Spec sheet</button>
          <button type="button" className="armoryMenuButton" onClick={() => openFromMenu(compareApi.openModeMatrix)}>Compare modes</button>
          {savedLoadouts.filter((other) => other.id !== loadout.id).map((other) => (
            <button key={other.id} type="button" className="armoryMenuButton" onClick={() => openFromMenu(() => compareApi.openBayCompare(other.id))}>
              Compare with {other.name}
            </button>
          ))}
        </div>

        <div className="armoryMoreMenuGroup">
          <span className="armoryMoreMenuLabel">Manage loadout</span>
          {machineApi.isResetPending ? (
            <div className="armoryMenuConfirm">
              <span>Restore {loadout.name} to its starting parts and name?</span>
              <button type="button" className="armoryMenuButton" onClick={machineApi.cancelBayAction}>Keep loadout</button>
              <button type="button" className="armoryMenuButton isDanger" onClick={machineApi.confirmBayAction}>Confirm reset</button>
            </div>
          ) : (
            <button type="button" className="armoryMenuButton isDanger" onClick={machineApi.requestReset}>Reset to starter loadout</button>
          )}
        </div>

        <div className="armoryMoreMenuGroup">
          <button type="button" className="armoryMenuButton" onClick={() => openFromMenu(() => walkthroughApi.open("manual"))}>Restart walkthrough</button>
        </div>
      </div>
    </details>
  )
}

export default function ArmoryScreen({
  shellRef,
  workspaceRef,
  nameplateRef,
  machineRef,
  passiveLaneRef,
  hotbarEditorRef,
  reviewPanelRef,
  activeStepId,
  handleOpenStep,
  deepLinkedPart = null,
  clearDeepLinkedPart,
  playerLevel,
  selectedMode,
  activeLoadout,
  activePresentation,
  machineApi,
  bayApi,
  passiveApi,
  hotbarApi,
  reviewApi,
  rangeApi,
  specSheetApi,
  compareApi,
  walkthroughApi,
  firstTouchApi,
  unlockWallApi,
  ceremonyApi,
}) {
  const sceneIdentity = (activePresentation.identity.label || "Balanced").toLowerCase()
  const currentRules = activePresentation.roundRules
  const focusedSlot = passiveApi.selectedModuleSlot

  // One pending preview per bay, scoped to the loadout it was picked on.
  // Deep-linked passive parts preview in their bay without auto-installing.
  const [previewState, setPreviewState] = useState({ loadoutId: null, bySlot: {} })
  const rawPreviewBySlot = previewState.loadoutId === activeLoadout.id ? previewState.bySlot : {}
  const deepLinkModuleSlot = deepLinkedPart?.kind === "module"
    ? MODULE_SLOTS.find((slot) => slot.id === deepLinkedPart.slotId)
    : null
  const previewBySlot = deepLinkModuleSlot
    && activeLoadout.moduleIds?.[deepLinkModuleSlot.key] !== deepLinkedPart.id
    && !(deepLinkModuleSlot.key in rawPreviewBySlot)
    ? { ...rawPreviewBySlot, [deepLinkModuleSlot.key]: deepLinkedPart.id }
    : rawPreviewBySlot

  const setSlotPreview = useCallback((slotKey, moduleId) => {
    setPreviewState((state) => {
      const bySlot = state.loadoutId === activeLoadout.id ? { ...state.bySlot } : {}
      if (moduleId) bySlot[slotKey] = moduleId
      else delete bySlot[slotKey]
      return { loadoutId: activeLoadout.id, bySlot }
    })
  }, [activeLoadout.id])

  const handlePickModule = useCallback((slot, module) => {
    rangeApi.emitFeedback?.(FEEDBACK_EVENTS.ARMORY_PART_HOVER)
    passiveApi.setActiveModuleSlotId(slot.id)
    if (deepLinkedPart && deepLinkedPart.id !== module.id) clearDeepLinkedPart?.()
    if (playerLevel < module.unlockLevel) firstTouchApi.notifyLockedPart?.()
    const installedId = activeLoadout.moduleIds?.[slot.key]
    if (module.id === installedId && deepLinkedPart?.id === module.id) clearDeepLinkedPart?.()
    setSlotPreview(slot.key, module.id === installedId ? null : module.id)
  }, [activeLoadout.moduleIds, clearDeepLinkedPart, deepLinkedPart, firstTouchApi, passiveApi, playerLevel, rangeApi, setSlotPreview])

  const focusedPreviewId = previewBySlot[focusedSlot.key] ?? null
  const otherPreviewSlots = MODULE_SLOTS.filter((slot) => slot.id !== focusedSlot.id && Boolean(previewBySlot[slot.key]))
  const focusedInstalledId = activeLoadout.moduleIds?.[focusedSlot.key] ?? focusedSlot.defaultModuleId
  const focusedPreviewRules = focusedPreviewId
    ? buildRoundRules(selectedMode, {
        ...activeLoadout,
        moduleIds: { ...activeLoadout.moduleIds, [focusedSlot.key]: focusedPreviewId },
      })
    : null

  const installFocusedPreview = () => {
    if (!focusedPreviewId) return
    passiveApi.selectModule(focusedSlot.key, focusedPreviewId)
    setSlotPreview(focusedSlot.key, null)
    clearDeepLinkedPart?.()
  }

  // The power editor is the "hotbar" step; the tour spotlights the footer
  // strip instead of opening the dialog under its own overlay.
  const isPowerEditorOpen = activeStepId === "hotbar" && !walkthroughApi.currentStep && !ceremonyApi.part
  const openPowerEditor = (index) => {
    if (Number.isInteger(index)) hotbarApi.setEditingPowerSlotIndex(index)
    handleOpenStep("hotbar")
  }
  const closePowerEditor = () => {
    clearDeepLinkedPart?.()
    handleOpenStep("passives")
  }

  const otherLoadout = bayApi.savedLoadouts.find((loadout) => loadout.id !== activeLoadout.id)
  const highlightedModuleId = deepLinkedPart?.kind === "module" ? deepLinkedPart.id : null
  const highlightedPowerId = deepLinkedPart?.kind === "power" ? deepLinkedPart.id : null
  const canFocusDeepLink = !ceremonyApi.part && !walkthroughApi.currentStep

  return (
    <div className={`armoryScene armoryPage armoryBoard armoryOpenBay${focusedPreviewId ? " isPreviewing" : ""}`} data-identity={sceneIdentity} ref={shellRef}>
      <PageHeader className="armoryBoardHeader" title="Armory">
        <div className="armoryLoadoutTabs" role="group" aria-label="Saved loadouts" ref={nameplateRef}>
          {bayApi.savedLoadouts.map((loadout) => (
            <button
              key={loadout.id}
              type="button"
              aria-pressed={loadout.id === bayApi.activeLoadoutId}
              onClick={() => {
                if (loadout.id !== activeLoadout.id) {
                  setPreviewState({ loadoutId: null, bySlot: {} })
                  clearDeepLinkedPart?.()
                }
                bayApi.activateLoadout(loadout.id)
              }}
            >
              {loadout.name}
            </button>
          ))}
        </div>
        <div className="armoryBoardUtilities">
          {otherLoadout ? (
            <button type="button" className="armoryTextButton" onClick={() => compareApi.openBayCompare(otherLoadout.id)}>
              Compare loadouts
            </button>
          ) : null}
          <button type="button" className="armoryTextButton" onClick={unlockWallApi.open}>Unlocks</button>
          <ArmoryMoreMenu
            loadout={activeLoadout}
            savedLoadouts={bayApi.savedLoadouts}
            selectedMode={selectedMode}
            reviewApi={reviewApi}
            machineApi={machineApi}
            compareApi={compareApi}
            walkthroughApi={walkthroughApi}
          />
        </div>
      </PageHeader>

      <div className="armoryBoardMain" ref={workspaceRef}>
        <div ref={machineRef} aria-label="Active loadout" role="group">
          <ArmoryModBays
            loadoutId={activeLoadout.id}
            slots={MODULE_SLOTS}
            moduleOptionsBySlot={passiveApi.moduleOptionsBySlot}
            installedModuleIds={activeLoadout.moduleIds}
            previewBySlot={previewBySlot}
            focusedSlotId={focusedSlot.id}
            highlightedPartId={highlightedModuleId}
            canFocusHighlightedPart={canFocusDeepLink && !isPowerEditorOpen}
            playerLevel={playerLevel}
            onPickModule={handlePickModule}
            onFocusSlot={passiveApi.setActiveModuleSlotId}
            focusedBayRef={passiveLaneRef}
          >
            <ArmoryBuildSummary
              modeLabel={selectedMode.label}
              slot={focusedSlot}
              modules={passiveApi.moduleOptionsBySlot[focusedSlot.id] ?? []}
              installedId={focusedInstalledId}
              previewId={focusedPreviewId}
              otherPreviewSlots={otherPreviewSlots}
              onFocusSlot={passiveApi.setActiveModuleSlotId}
              currentRules={currentRules}
              previewRules={focusedPreviewRules}
              playerLevel={playerLevel}
              onInstall={installFocusedPreview}
              onTryPart={(part) => rangeApi.tryPart({ rules: focusedPreviewRules, label: part.label })}
              onViewStats={machineApi.openSpecSheet}
              onCancel={() => {
                setSlotPreview(focusedSlot.key, null)
                clearDeepLinkedPart?.()
              }}
            />
          </ArmoryModBays>
        </div>
      </div>

      <footer className="armoryBoardFooter">
        <div className="armoryPowerStrip" ref={hotbarEditorRef}>
          <span className="armoryPowerStripLabel">Powers</span>
          <div className="armoryPowerStripKeys" aria-label="Equipped powers" role="group">
            {activePresentation.powerSlots.map((powerSlot, index) => (
              <button
                key={`${powerSlot.id}-${index}`}
                type="button"
                className="armoryPowerChip"
                data-power={powerSlot.id}
                onClick={() => openPowerEditor(index)}
                title={`Key ${index + 1}: ${powerSlot.cadenceLabel}`}
              >
                <kbd>{index + 1}</kbd>
                <PowerEmblem powerupId={powerSlot.id} size={104} />
                <span>{powerSlot.label}<small aria-hidden="true">{powerSlot.cadenceLabel}</small></span>
              </button>
            ))}
          </div>
          <button type="button" className="armoryTextButton isAccent" onClick={() => openPowerEditor()}>
            Edit <span aria-hidden="true">›</span>
          </button>
        </div>
        <div className="armoryActions">
          <button type="button" className="armoryTestButton" ref={reviewPanelRef} onClick={rangeApi.open} aria-label="Start test run" aria-describedby="test-run-scope">
            Test run <small id="test-run-scope">{focusedPreviewId || otherPreviewSlots.length ? "Installed only" : "10s"}</small>
          </button>
          <Link className="armoryPlayLink" to="/game" onClick={machineApi.commitNameEdit}>Play <span aria-hidden="true">▶</span></Link>
        </div>
      </footer>

      <ArmoryPowerEditor
        isOpen={isPowerEditorOpen}
        onClose={closePowerEditor}
        loadout={activeLoadout}
        presentation={activePresentation}
        playerLevel={playerLevel}
        hotbarApi={hotbarApi}
        highlightedPartId={highlightedPowerId}
        canFocusHighlightedPart={canFocusDeepLink}
        onClearHighlightedPart={clearDeepLinkedPart}
      />

      <ArmorySpecSheet
        isOpen={specSheetApi.isOpen}
        onClose={specSheetApi.close}
        loadoutName={activeLoadout.name}
        modeLabel={selectedMode.label}
        presentation={activePresentation}
        showDetails={specSheetApi.showDetails}
        onToggleDetails={specSheetApi.setShowDetails}
        loadoutStats={specSheetApi.loadoutStats}
      />

      <ArmoryTestRange
        isOpen={rangeApi.isOpen}
        playerId={rangeApi.playerId}
        emitFeedback={rangeApi.emitFeedback}
        previewLabel={rangeApi.preview?.label}
        roundRules={rangeApi.preview?.rules ?? activePresentation.roundRules}
        modeLabel={selectedMode.label}
        loadoutName={activeLoadout.name}
        runToken={rangeApi.runToken}
        onRunAgain={rangeApi.runAgain}
        onExit={rangeApi.close}
        arenaThemeClass={rangeApi.arenaThemeClass}
        buttonSkinClass={rangeApi.buttonSkinClass}
        buttonSkinImageSrc={rangeApi.buttonSkinImageSrc}
        buttonSkinImageScale={rangeApi.buttonSkinImageScale}
      />

      <ArmoryCompareBench
        isOpen={compareApi.isOpen}
        onClose={compareApi.close}
        view={compareApi.view}
        onChangeView={compareApi.setView}
        modeLabel={selectedMode.label}
        activeLoadout={activeLoadout}
        activePresentation={activePresentation}
        ghostLoadout={compareApi.ghostLoadout}
        ghostPresentation={compareApi.ghostPresentation}
        modePresentations={compareApi.modePresentations}
      />

      <ArmoryWalkthroughOverlay
        step={walkthroughApi.currentStep}
        stepIndex={walkthroughApi.stepIndex}
        stepCount={walkthroughApi.stepCount}
        spotlightRect={walkthroughApi.spotlightRect}
        selectedModeLabel={selectedMode.label}
        isManual={walkthroughApi.source === "manual"}
        onSkip={walkthroughApi.close}
        onBack={walkthroughApi.goBack}
        onNext={walkthroughApi.goNext}
        onKeepCurrentName={walkthroughApi.keepCurrentName}
        onGoToReady={walkthroughApi.goToReady}
        onRunRange={walkthroughApi.runRange}
      />

      <ArmoryFirstTouchTip
        message={firstTouchApi.activeTipMessage}
        onDismiss={firstTouchApi.dismiss}
      />

      <ArmoryUnlockWall
        isOpen={unlockWallApi.isOpen}
        onClose={unlockWallApi.close}
        playerLevel={playerLevel}
        activeLoadout={activeLoadout}
      />

      <ArmoryUnlockCeremony
        part={ceremonyApi.part}
        parts={ceremonyApi.parts}
        remainingCount={ceremonyApi.remainingCount}
        onInstallNow={ceremonyApi.installNow}
        onRackIt={ceremonyApi.rackIt}
        onSkipAll={ceremonyApi.skipAll}
      />
    </div>
  )
}
