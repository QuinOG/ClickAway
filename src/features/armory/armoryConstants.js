export const ARMORY_STEPS = [
  { id: "passives", label: "Mods", lead: "Pick perks for your loadout." },
  { id: "hotbar", label: "Powers", lead: "Choose powers for keys 1, 2, and 3." },
  { id: "review", label: "Test Run", lead: "Try your loadout for 10 seconds." },
]

export const ARMORY_STEP_IDS = new Set(ARMORY_STEPS.map((step) => step.id))

export const DEFAULT_ARMORY_STEP_ID = ARMORY_STEPS[0].id

// Old deep links keep landing somewhere sensible: the "slot" step's content now
// lives on the machine and the bay wall, which are always on stage.
export const LEGACY_ARMORY_STEP_ALIASES = {
  slot: DEFAULT_ARMORY_STEP_ID,
}

// Phase 12: 5 steps, down from 9 — one path through the machine instead of
// a step per lane. Each step teaches the pattern once; the other two lanes
// and keys work identically, so nothing here re-explains them.
export const WALKTHROUGH_STEPS = [
  {
    id: "welcome",
    title: "Loadouts live here",
    instruction: "Armory edits your active loadout. Play launches whatever loadout is active here.",
    note: "This walkthrough edits the real loadout on your account, and every change saves instantly.",
  },
  {
    id: "machine",
    targetId: "machine",
    title: "This is your loadout",
    instruction: "Each bay holds one mod: Tempo Core, Streak Lens, and Power Rig. Your powers sit along the bottom.",
    note: "Rename your loadout from the ••• menu. Play launches this exact loadout next round.",
  },
  {
    id: "module",
    armoryStepId: "passives",
    targetId: "passives",
    moduleSlotId: "tempoCore",
    title: "Install one part",
    instruction: "Click a part to preview its stats, then press Install.",
    note: "Streak Lens and Power Rig work the same way.",
  },
  {
    id: "rack",
    armoryStepId: "hotbar",
    targetId: "hotbar",
    powerSlotIndex: 0,
    title: "Equip a power",
    instruction: "Click a power or Edit to change keys 1, 2, and 3. A power already on another key swaps places.",
    note: "Keys 2 and 3 work exactly the same way.",
  },
  {
    id: "range",
    armoryStepId: "review",
    targetId: "review",
    title: "Feel it before you trust it",
    instruction: "Run a live 10-second sample with this exact loadout, then decide.",
    note: "No XP, no coins, no rank — nothing is saved.",
  },
]
