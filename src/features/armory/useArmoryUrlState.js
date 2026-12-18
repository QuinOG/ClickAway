import { useLayoutEffect, useRef, useEffect, useState } from "react"
import { useSearchParams } from "react-router-dom"

import { BUILD_WALKTHROUGH_STATUS } from "../../constants/buildWalkthrough.js"
import { getPassiveModuleById, getPowerupById } from "../../constants/buildcraft.js"
import { ARMORY_STEP_IDS, LEGACY_ARMORY_STEP_ALIASES } from "./armoryConstants.js"

const LANE_IDS = new Set(["tempoCore", "streakLens", "powerRig"])

function parsePowerSlot(raw) {
  if (raw === "1" || raw === "2" || raw === "3") return Number(raw) - 1
  return null
}

function resolvePart(id) {
  const passive = getPassiveModuleById(id)
  if (passive) return { kind: "module", id, slotId: passive.slotId }
  return getPowerupById(id) ? { kind: "power", id } : null
}

/**
 * Reads ?step= & ?lane= & ?powerSlot= & ?bay= & ?part= once URL init is allowed; then keeps the query string in sync (replace).
 * On a first visit, an explicit unlock preview takes priority over the automatic tour for this visit only.
 * `?bay=<loadoutId>` focuses a loadout — validated against the player's saved loadouts, silently ignored otherwise.
 * `?part=<partId>` focuses and highlights an exact valid passive module or power for preview without installing it.
 */
export function useArmoryUrlState({
  buildWalkthroughStatus,
  isWalkthroughVisible,
  activeStepId,
  setActiveStepId,
  activeModuleSlotId,
  setActiveModuleSlotId,
  editingPowerSlotIndex,
  setEditingPowerSlotIndex,
  savedLoadoutIds = [],
  activateLoadout,
}) {
  const [searchParams, setSearchParams] = useSearchParams()
  const urlInitDone = useRef(false)
  const [initialPart] = useState(() => resolvePart(searchParams.get("part")))

  useLayoutEffect(() => {
    if (urlInitDone.current) return

    if (!initialPart && buildWalkthroughStatus === BUILD_WALKTHROUGH_STATUS.NOT_STARTED) {
      if (!isWalkthroughVisible) return
      urlInitDone.current = true
      return
    }

    const rawStep = searchParams.get("step")
    const step = LEGACY_ARMORY_STEP_ALIASES[rawStep] ?? rawStep
    if (step && ARMORY_STEP_IDS.has(step)) setActiveStepId(step)

    const lane = searchParams.get("lane")
    if (lane && LANE_IDS.has(lane)) setActiveModuleSlotId(lane)

    // Activate first: switching loadouts resets the power slot before the URL selects it.
    const bay = searchParams.get("bay")
    if (bay && savedLoadoutIds.includes(bay)) activateLoadout?.(bay)

    const ps = searchParams.get("powerSlot")
    const idx = parsePowerSlot(ps)
    if (idx !== null) setEditingPowerSlotIndex(idx)

    if (initialPart?.kind === "module") {
      setActiveStepId("passives")
      setActiveModuleSlotId(initialPart.slotId)
    } else if (initialPart?.kind === "power") {
      setActiveStepId("hotbar")
      if (idx === null) setEditingPowerSlotIndex(0)
    }

    urlInitDone.current = true
  }, [
    activateLoadout,
    buildWalkthroughStatus,
    isWalkthroughVisible,
    initialPart,
    savedLoadoutIds,
    searchParams,
    setActiveStepId,
    setActiveModuleSlotId,
    setEditingPowerSlotIndex,
  ])

  useEffect(() => {
    if (!urlInitDone.current) return

    const next = new URLSearchParams(searchParams)
    next.set("step", activeStepId)

    if (activeStepId === "passives") {
      next.set("lane", activeModuleSlotId)
    } else {
      next.delete("lane")
    }

    if (activeStepId === "hotbar") {
      next.set("powerSlot", String(editingPowerSlotIndex + 1))
    } else {
      next.delete("powerSlot")
    }

    // `?bay=` and `?part=` are one-shot focus deep links; drop them once consumed
    // so they do not linger as stale params.
    next.delete("bay")
    next.delete("part")

    const same =
      searchParams.get("step") === next.get("step")
      && (searchParams.get("lane") ?? "") === (next.get("lane") ?? "")
      && (searchParams.get("powerSlot") ?? "") === (next.get("powerSlot") ?? "")
      && !searchParams.get("bay")
      && !searchParams.get("part")

    if (same) return

    setSearchParams(next, { replace: true })
  }, [
    activeModuleSlotId,
    activeStepId,
    editingPowerSlotIndex,
    searchParams,
    setSearchParams,
  ])

  return initialPart
}
