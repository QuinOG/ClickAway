import { act, fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, describe, expect, test, vi } from "vitest"

import { DEFAULT_SAVED_LOADOUTS, MODULE_SLOTS, getPassiveModuleById } from "../src/constants/buildcraft.js"
import { buildLoadoutPresentation } from "../src/constants/buildcraftPresentation.js"
import { BUILD_WALKTHROUGH_STATUS } from "../src/constants/buildWalkthrough.js"
import { DIFFICULTIES } from "../src/constants/gameModesConfig.js"
import ArmoryPage from "../src/pages/ArmoryPage.jsx"
import { getUnseenUnlockedParts } from "../src/utils/unlockWallUtils.js"

function renderArmory({ url = "/armory", ...overrides } = {}) {
  const props = {
    modes: DIFFICULTIES,
    selectedModeId: "normal",
    onModeChange: vi.fn(),
    playerLevel: 5,
    // Standard visits have no pending unlock dialog. Ceremony tests opt in with an empty list.
    seenUnlockPartIds: getUnseenUnlockedParts(overrides.playerLevel ?? 5).map((part) => part.id),
    savedLoadouts: DEFAULT_SAVED_LOADOUTS,
    activeLoadoutId: "loadout_1",
    onLoadoutStateChange: vi.fn(),
    buildWalkthrough: { status: BUILD_WALKTHROUGH_STATUS.DISMISSED },
    onBuildWalkthroughChange: vi.fn(),
    ...overrides,
  }

  render(
    <MemoryRouter initialEntries={[url]}>
      <ArmoryPage {...props} />
    </MemoryRouter>
  )

  return props
}

function lastLoadoutState(props) {
  return props.onLoadoutStateChange.mock.calls.at(-1)[0]
}

function getSavedLoadout(props, loadoutId = "loadout_1") {
  return lastLoadoutState(props).savedLoadouts.find((loadout) => loadout.id === loadoutId)
}

// The header's loadout tabs ("Saved loadouts" group).
function getLoadoutTabs() {
  return screen.getByLabelText("Saved loadouts")
}

function getBays() {
  return document.querySelectorAll(".armoryModBay")
}

function getBay(slotLabel) {
  return screen.getByRole("heading", { name: slotLabel }).closest(".armoryModBay")
}

// Mod tiles are labelled "<part>, <state>".
function getModTile(partLabel) {
  return screen.getByRole("button", { name: new RegExp(`^${partLabel},`) })
}

function getSummary(slotLabel = "Tempo Core") {
  return screen.getByRole("region", { name: `${slotLabel} summary` })
}

function getSummaryStat(statLabel, slotLabel) {
  return within(getSummary(slotLabel)).getByText(statLabel).closest(".armoryBuildStat")
}

async function previewAndInstall(user, partLabel) {
  await user.click(getModTile(partLabel))
  await user.click(screen.getByRole("button", { name: `Install ${partLabel}` }))
}

function getPowerStrip() {
  return screen.getByLabelText("Equipped powers")
}

async function openPowerEditor(user) {
  await user.click(screen.getByRole("button", { name: "Edit" }))
  return screen.getByRole("dialog", { name: "Powers" })
}

function getMoreMenu() {
  return document.querySelector(".armoryMoreMenu")
}

async function openMoreMenu(user) {
  await user.click(screen.getByLabelText("More loadout options"))
  return getMoreMenu()
}

// Power labels also appear on the hotbar keys, cadence timeline, and footer
// strip, so scope queries to the actual gallery part card.
function getPartCard(name) {
  return screen
    .getAllByRole("button", { name })
    .find((button) => button.className.includes("armoryPartCard"))
}

async function equipPart(user, card) {
  await user.click(card)
  await user.click(document.querySelector(".armoryPartFeatureInstall"))
}

describe("Armory screen baseline", () => {
  test("renders the three mod bays with the Tempo Core summary in focus and no editor open", () => {
    renderArmory()

    expect(getBays()).toHaveLength(3)
    MODULE_SLOTS.forEach((slot) => {
      expect(screen.getByRole("heading", { name: slot.label })).not.toBeNull()
    })
    expect(getBay("Tempo Core").className).toContain("isFocused")
    expect(getSummary("Tempo Core")).not.toBeNull()

    expect(screen.queryByRole("dialog", { name: "Powers" })).toBeNull()
    expect(screen.queryByLabelText("Loadout name")).toBeNull()
    expect(screen.queryByRole("button", { name: "Reset This Slot" })).toBeNull()

    const tabs = getLoadoutTabs()
    expect(within(tabs).getAllByRole("button")).toHaveLength(3)
    expect(within(tabs).getByText("Loadout 1")).not.toBeNull()
    expect(within(tabs).getByText("Loadout 2")).not.toBeNull()
    expect(within(tabs).getByText("Loadout 3")).not.toBeNull()
    expect(within(tabs).queryByText(/^Bay [123]$/)).toBeNull()
    expect(within(tabs).queryByRole("button", { name: "Copy active build here" })).toBeNull()
    expect(within(tabs).queryByRole("button", { name: "Blueprint code" })).toBeNull()
  })

  test("separates build switching in the header from the bays, power strip, and launch actions", () => {
    renderArmory()

    const header = document.querySelector(".armoryBoardHeader")
    const tabs = getLoadoutTabs()
    expect(header.contains(tabs)).toBe(true)
    expect(within(tabs).getByRole("button", { name: "Loadout 1" }).getAttribute("aria-pressed")).toBe("true")
    expect(within(tabs).getByRole("button", { name: "Loadout 2" }).getAttribute("aria-pressed")).toBe("false")

    expect(within(header).getByRole("button", { name: "Start test run" })).not.toBeNull()
    expect(within(header).getByRole("link", { name: "Play" }).getAttribute("href")).toBe("/game")

    const main = document.querySelector(".armoryBoardMain")
    expect(main.contains(screen.getByLabelText("Active loadout"))).toBe(true)
    expect(main.contains(getSummary())).toBe(true)

    const footer = document.querySelector(".armoryBoardFooter")
    expect(footer.contains(getPowerStrip())).toBe(true)
    expect(header.contains(getPowerStrip())).toBe(false)
  })

  test("activating another bay persists the new active id", async () => {
    const user = userEvent.setup()
    const props = renderArmory()

    await user.click(within(getLoadoutTabs()).getByRole("button", { name: /Loadout 2/ }))

    expect(lastLoadoutState(props).activeLoadoutId).toBe("loadout_2")
  })

  test("selecting a passive module persists it on the active build", async () => {
    const user = userEvent.setup()
    const props = renderArmory()

    await previewAndInstall(user, "Anchor")

    expect(lastLoadoutState(props).activeLoadoutId).toBe("loadout_1")
    expect(getSavedLoadout(props).moduleIds.tempoCoreId).toBe("tempo_anchor")
  })

  test("locked mods preview but cannot install; locked powers are disabled with unlock hints", async () => {
    const user = userEvent.setup()
    const props = renderArmory({ playerLevel: 5 })

    const flashpoint = getModTile("Flashpoint")
    expect(flashpoint.getAttribute("aria-label")).toBe("Flashpoint, Unlocks at Level 21")
    expect(flashpoint.className).toContain("isLocked")
    await user.click(flashpoint)
    const lockedInstall = within(getSummary()).getByRole("button", { name: "Unlocks at Level 21" })
    expect(lockedInstall.disabled).toBe(true)
    await user.click(lockedInstall)
    expect(props.onLoadoutStateChange).not.toHaveBeenCalled()

    await openPowerEditor(user)

    const comboSurge = getPartCard(/Combo Surge/)
    expect(comboSurge.disabled).toBe(true)
    expect(within(comboSurge).getByText("Unlocks at Level 7")).not.toBeNull()

    const guardCharge = getPartCard(/Guard Charge/)
    expect(guardCharge.disabled).toBe(true)
    expect(within(guardCharge).getByText("Unlocks at Level 11")).not.toBeNull()
  })

  test("a power racked on another key stays live and installs as a one-action swap", async () => {
    const user = userEvent.setup()
    const props = renderArmory()

    // Editing key 1 while Grow +10 sits on key 2 and Freeze 1s on key 3.
    await openPowerEditor(user)

    // No longer a dead disabled card: it shows its key and offers a swap.
    const growCard = getPartCard(/Grow \+10/)
    expect(growCard.disabled).toBe(false)
    expect(within(growCard).getByText("On key 2")).not.toBeNull()

    // Installing swaps it onto key 1 and moves the displaced powerup to key 2.
    await equipPart(user, growCard)

    expect(getSavedLoadout(props).powerupIds).toEqual(["size_boost", "time_boost", "freeze_movement"])
  })

  test("selecting an unlocked, unequipped power persists it on the edited key", async () => {
    const user = userEvent.setup()
    const props = renderArmory({ playerLevel: 5 })

    await openPowerEditor(user)
    await equipPart(user, getPartCard(/Magnet Center/))

    expect(getSavedLoadout(props).powerupIds).toEqual(["magnet_center", "size_boost", "freeze_movement"])
  })

  test("clicking a power strip chip opens the editor on that key", async () => {
    const user = userEvent.setup()
    renderArmory()

    const chips = getPowerStrip().querySelectorAll(".armoryPowerChip")
    await user.click(chips[2])

    const editor = screen.getByRole("dialog", { name: "Powers" })
    const activeKey = within(editor).getByLabelText("Power keys").querySelector(".armoryHotbarButton.isActive .armoryHotbarKey")
    expect(activeKey?.textContent).toBe("3")

    await user.click(within(editor).getByRole("button", { name: "Done" }))
    expect(screen.queryByRole("dialog", { name: "Powers" })).toBeNull()
  })

  test("renaming the build from the more menu commits a normalized name on Enter", async () => {
    const user = userEvent.setup()
    const props = renderArmory()

    const menu = await openMoreMenu(user)
    await user.click(within(menu).getByRole("button", { name: "Rename Loadout 1" }))

    const nameInput = screen.getByLabelText("Loadout name")
    await user.clear(nameInput)
    await user.type(nameInput, "  Fast   Fingers  {Enter}")

    expect(getSavedLoadout(props).name).toBe("Fast Fingers")
  })

  test("reset requires a two-step confirm and restores the starter loadout", async () => {
    const user = userEvent.setup()
    const props = renderArmory()

    await previewAndInstall(user, "Anchor")

    const menu = await openMoreMenu(user)
    await user.click(within(menu).getByRole("button", { name: "Reset to starter loadout" }))
    expect(within(menu).getByText("Restore Loadout 1 to its starting parts and name?")).not.toBeNull()

    await user.click(within(menu).getByRole("button", { name: "Confirm reset" }))

    const resetLoadout = getSavedLoadout(props)
    expect(resetLoadout.name).toBe("Loadout 1")
    expect(resetLoadout.moduleIds.tempoCoreId).toBe("tempo_balanced")
    expect(resetLoadout.powerupIds).toEqual(["time_boost", "size_boost", "freeze_movement"])
  })

  test("?step=slot deep link aliases to the default passive stage", () => {
    renderArmory({ url: "/armory?step=slot" })

    expect(getBay("Tempo Core").className).toContain("isFocused")
    expect(getSummary("Tempo Core")).not.toBeNull()
    expect(screen.queryByRole("dialog", { name: "Powers" })).toBeNull()
    expect(screen.queryByLabelText("Loadout name")).toBeNull()
  })

  test("?step=hotbar&powerSlot=2 deep link opens the hotbar editor on key 2", () => {
    renderArmory({ url: "/armory?step=hotbar&powerSlot=2" })

    expect(screen.getByRole("dialog", { name: "Powers" })).not.toBeNull()
    const hotbarTabs = screen.getByLabelText("Power keys")
    // Key 2 is the selected editing slot: its tab is active and the detail panel shows it.
    const activeTab = hotbarTabs.querySelector(".armoryHotbarButton.isActive .armoryHotbarKey")
    expect(activeTab?.textContent).toBe("2")
    expect(screen.getAllByText("Key 2").length).toBeGreaterThan(0)
  })

  test("?step=passives&lane=powerRig deep link focuses the Power Rig bay", () => {
    renderArmory({ url: "/armory?step=passives&lane=powerRig" })

    expect(getBay("Power Rig").className).toContain("isFocused")
    expect(getBay("Tempo Core").className).not.toContain("isFocused")
    expect(getSummary("Power Rig")).not.toBeNull()
  })
})

describe("Armory scene shell", () => {
  test("renders as a full-bleed scene with a semantic h1, not a card page", () => {
    renderArmory()

    expect(screen.getByRole("heading", { level: 1, name: "Armory" })).not.toBeNull()
    expect(document.querySelector(".armoryScene")).not.toBeNull()
    expect(document.querySelector(".pageCenter")).toBeNull()
    expect(document.querySelector(".cardWide")).toBeNull()
  })

  test("scene lighting identity follows the active build", async () => {
    const user = userEvent.setup()
    renderArmory()

    const normalMode = DIFFICULTIES.find((mode) => mode.id === "normal")
    const expectedIdentityFor = (loadoutId) => buildLoadoutPresentation(
      normalMode,
      DEFAULT_SAVED_LOADOUTS.find((loadout) => loadout.id === loadoutId)
    ).identity.label.toLowerCase()

    const scene = document.querySelector(".armoryScene")
    expect(scene.dataset.identity).toBe(expectedIdentityFor("loadout_1"))

    await user.click(within(getLoadoutTabs()).getByRole("button", { name: /Loadout 3/ }))

    const glassCannonIdentity = expectedIdentityFor("loadout_3")
    expect(scene.dataset.identity).toBe(glassCannonIdentity)
    expect(glassCannonIdentity).not.toBe(expectedIdentityFor("loadout_1"))
  })
})

describe("Armory mod bays", () => {
  test("shows the build's body: one bay per lane with its installed part, and the keyed power strip", () => {
    renderArmory()

    const machine = screen.getByLabelText("Active loadout")
    const bayNames = [...machine.querySelectorAll(".armoryModBayName")].map((node) => node.textContent)
    expect(bayNames).toEqual(["Tempo", "Balanced Streak", "Balanced Rig"])
    machine.querySelectorAll(".armoryModBay").forEach((bay) => {
      expect(within(bay).getByText("Installed")).not.toBeNull()
    })

    // The strip mirrors the in-game tray: three keyed powerups.
    const strip = getPowerStrip()
    expect(within(strip).getByText("Time +2s")).not.toBeNull()
    expect(within(strip).getByText("Grow +10")).not.toBeNull()
    expect(within(strip).getByText("Freeze 1s")).not.toBeNull()
    expect([...strip.querySelectorAll("kbd")].map((key) => key.textContent)).toEqual(["1", "2", "3"])
  })

  test("target size in the summary tracks the build's computed initial button size", async () => {
    const user = userEvent.setup()
    renderArmory()

    const normalMode = DIFFICULTIES.find((mode) => mode.id === "normal")
    const allRounder = DEFAULT_SAVED_LOADOUTS.find((loadout) => loadout.id === "loadout_1")
    const sizeFor = (loadout) => `${Math.round(buildLoadoutPresentation(normalMode, loadout).roundRules.initialButtonSize)}px`

    expect(sizeFor(allRounder)).toBe("100px")
    expect(getSummaryStat("Target size").querySelector("dd").textContent).toBe("100px")

    // Installing Anchor (bigger targets) grows the build's target.
    await previewAndInstall(user, "Anchor")

    const anchorSize = sizeFor({ ...allRounder, moduleIds: { ...allRounder.moduleIds, tempoCoreId: "tempo_anchor" } })
    expect(anchorSize).toBe("112px")
    expect(getSummaryStat("Target size").querySelector("dd").textContent).toBe(anchorSize)
  })

  test("clicking a mod previews it; Install equips it on the focused bay", () => {
    const props = renderArmory()
    const tempoBay = getBay("Tempo Core")

    expect(tempoBay.className).toContain("isFocused")
    expect(getModTile("Tempo").getAttribute("aria-label")).toBe("Tempo, Installed")
    expect(getModTile("Tempo").getAttribute("aria-pressed")).toBe("true")
    expect(within(getSummary()).getByText("Pick a part in any bay to preview before installing.")).not.toBeNull()
    expect(within(getSummary()).getByText("Installed")).not.toBeNull()

    const targetSize = () => getSummaryStat("Target size")
    expect(targetSize().querySelector("dd").textContent).toBe("100px")
    fireEvent.mouseEnter(getModTile("Anchor"))
    expect(targetSize().querySelector("dd").textContent).toBe("100px")

    fireEvent.click(getModTile("Anchor"))
    // The preview shows in the bay and summary, but the installed part is unchanged.
    expect(within(tempoBay).getByText("Preview")).not.toBeNull()
    expect(tempoBay.querySelector(".armoryModBayName").textContent).toBe("Anchor")
    expect(getModTile("Anchor").getAttribute("aria-pressed")).toBe("true")
    expect(getModTile("Tempo").getAttribute("aria-label")).toBe("Tempo, Installed")
    expect(targetSize().className).toContain("is-gain")
    expect(targetSize().querySelector("i").textContent).toBe("100px")
    expect(targetSize().querySelector("b").textContent).toBe("112px")
    expect(props.onLoadoutStateChange).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole("button", { name: "Install Anchor" }))

    expect(props.onLoadoutStateChange).toHaveBeenCalledOnce()
    expect(getSavedLoadout(props).moduleIds.tempoCoreId).toBe("tempo_anchor")
    expect(within(tempoBay).getByText("Installed")).not.toBeNull()
    expect(getModTile("Anchor").getAttribute("aria-label")).toBe("Anchor, Installed")
    expect(screen.queryByRole("button", { name: "Install Anchor" })).toBeNull()
  })

  test("trying one part leaves installed parts and the preview intact", () => {
    const props = renderArmory()
    fireEvent.click(getModTile("Anchor"))
    fireEvent.click(screen.getByRole("button", { name: "Try Anchor for 10s" }))
    const parts = screen.getByRole("list", { name: "Trial parts" })
    expect(within(parts).getByRole("listitem", { name: "Anchor" })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Exit Range" }))
    expect(getModTile("Tempo").getAttribute("aria-label")).toBe("Tempo, Installed")
    expect(screen.getByRole("button", { name: "Install Anchor" })).toBeTruthy()
    expect(props.onLoadoutStateChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Start test run" }))
    expect(within(screen.getByRole("list", { name: "Installed parts" })).getByRole("listitem", { name: "Tempo" })).toBeTruthy()
  })

  test("Keep cancels a preview without persisting", async () => {
    const user = userEvent.setup()
    const props = renderArmory()

    await user.click(getModTile("Anchor"))
    await user.click(screen.getByRole("button", { name: "Keep Tempo" }))

    expect(props.onLoadoutStateChange).not.toHaveBeenCalled()
    expect(within(getBay("Tempo Core")).getByText("Installed")).not.toBeNull()
    expect(getBay("Tempo Core").querySelector(".armoryModBayName").textContent).toBe("Tempo")
    expect(screen.queryByRole("button", { name: "Install Anchor" })).toBeNull()
  })

  test("clicking the installed part again clears its bay preview", async () => {
    const user = userEvent.setup()
    renderArmory()

    await user.click(getModTile("Anchor"))
    expect(screen.getByRole("button", { name: "Install Anchor" })).not.toBeNull()
    await user.click(getModTile("Tempo"))

    expect(screen.queryByRole("button", { name: "Install Anchor" })).toBeNull()
    expect(within(getBay("Tempo Core")).getByText("Installed")).not.toBeNull()
  })

  test("clicking a bay's header focuses that bay's summary", async () => {
    const user = userEvent.setup()
    renderArmory()

    await user.click(within(getBay("Power Rig")).getByRole("button", { name: /Power Rig/ }))

    expect(getBay("Power Rig").className).toContain("isFocused")
    expect(getSummary("Power Rig")).not.toBeNull()
    expect(screen.queryByRole("region", { name: "Tempo Core summary" })).toBeNull()
  })

  test("previews are kept per bay and dropped when the build changes", async () => {
    const user = userEvent.setup()
    renderArmory()

    await user.click(getModTile("Anchor"))
    await user.click(within(getBay("Power Rig")).getByRole("button", { name: /Power Rig/ }))
    // Tempo Core keeps its preview while another bay is focused.
    expect(within(getBay("Tempo Core")).getByText("Preview")).not.toBeNull()
    await user.click(within(getBay("Tempo Core")).getByRole("button", { name: /Tempo Core/ }))
    expect(screen.getByRole("button", { name: "Install Anchor" })).not.toBeNull()

    await user.click(within(getLoadoutTabs()).getByRole("button", { name: "Loadout 3" }))
    expect(screen.queryByText("Preview")).toBeNull()
  })

  test("the shop-equipped image skin dresses the test range target", async () => {
    vi.useFakeTimers()
    renderArmory({
      buttonSkinImageSrc: "/skins/cd.png",
      buttonSkinImageScale: 120,
    })

    fireEvent.click(screen.getByRole("button", { name: "Start test run" }))
    await act(async () => { vi.advanceTimersByTime(4000) })

    const target = screen.getByLabelText("Test range").querySelector(".bigCircleButton")
    expect(target.className).toContain("hasImage")
    expect(target.style.backgroundImage).toContain("/skins/cd.png")
    expect(target.style.backgroundSize).toBe("120%")
  })

  test("a class-based skin applies its effect class to the test range target when no image is set", async () => {
    vi.useFakeTimers()
    renderArmory({ buttonSkinClass: "skin-cd" })

    fireEvent.click(screen.getByRole("button", { name: "Start test run" }))
    await act(async () => { vi.advanceTimersByTime(4000) })

    const target = screen.getByLabelText("Test range").querySelector(".bigCircleButton")
    expect(target.className).toContain("skin-cd")
    expect(target.className).not.toContain("hasImage")
  })

  afterEach(() => {
    vi.useRealTimers()
  })
})

describe("Armory build summary", () => {
  test("stat rows replace the old instrument dials and show the focused lane's exact rules", () => {
    renderArmory()

    const stats = getSummary().querySelector(".armoryBuildSummaryStats")
    expect(stats.querySelectorAll(".armoryBuildStat").length).toBeGreaterThan(0)
    expect(document.querySelector(".armoryInstrument")).toBeNull()
    expect(document.querySelector(".armoryMetricCard")).toBeNull()
    expect(within(stats).getByText("Target size")).not.toBeNull()
    expect(within(stats).getByText("100px")).not.toBeNull()
    expect(within(stats).getByText("Shrink per hit")).not.toBeNull()
    expect(within(stats).getAllByText(/^\d+(\.\d+)?%$/).length).toBeGreaterThan(0)
    // Nothing is previewed yet, so no row reads as a gain or cost.
    expect(stats.querySelector(".is-gain, .is-cost")).toBeNull()
  })

  test("mod tiles expose installed, preview, and locked states", async () => {
    const user = userEvent.setup()
    const props = renderArmory({ playerLevel: 5 })

    const balancedTile = getModTile("Tempo")
    const anchorTile = getModTile("Anchor")
    const lockedTile = getModTile("Flashpoint")

    expect(balancedTile.className).toContain("isInstalled")
    expect(balancedTile.getAttribute("aria-label")).toBe("Tempo, Installed")
    expect(within(balancedTile).getByText("✓")).not.toBeNull()
    expect(anchorTile.getAttribute("aria-label")).toBe("Anchor, Preview")
    expect(anchorTile.className).not.toContain("isLocked")
    expect(lockedTile.className).toContain("isLocked")
    expect(within(lockedTile).getByText("Lv 21")).not.toBeNull()

    await previewAndInstall(user, "Anchor")
    expect(props.onLoadoutStateChange).toHaveBeenCalledOnce()
  })

  test("keyboard: Enter previews a mod and Enter on Install commits", async () => {
    const user = userEvent.setup()
    const props = renderArmory()

    getModTile("Anchor").focus()
    await user.keyboard("{Enter}")
    expect(props.onLoadoutStateChange).not.toHaveBeenCalled()

    screen.getByRole("button", { name: "Install Anchor" }).focus()
    await user.keyboard("{Enter}")
    expect(props.onLoadoutStateChange).toHaveBeenCalledOnce()
    expect(getSavedLoadout(props).moduleIds.tempoCoreId).toBe("tempo_anchor")
  })

  test("a bare tap previews without installing", () => {
    const props = renderArmory()

    fireEvent.click(getModTile("Anchor"))

    expect(props.onLoadoutStateChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Install Anchor" }))
    expect(props.onLoadoutStateChange).toHaveBeenCalledOnce()
    expect(getSavedLoadout(props).moduleIds.tempoCoreId).toBe("tempo_anchor")
  })
})

describe("Armory power editor", () => {
  test("the cadence timeline marks each racked tool's charge streaks", async () => {
    const user = userEvent.setup()
    renderArmory()

    await openPowerEditor(user)

    const timeline = screen.getByLabelText("Charge cadence timeline")
    const rows = timeline.querySelectorAll(".armoryCadenceRow")
    expect(rows).toHaveLength(3)

    // All-Rounder in normal mode: Time +2s every 5 in a row → charges at 5,10,15,20.
    const timeRow = within(timeline).getByText("Time +2s").closest(".armoryCadenceRow")
    expect(timeRow.querySelectorAll(".armoryCadenceTick")).toHaveLength(20)
    expect(timeRow.querySelectorAll(".armoryCadenceTick.isCharge")).toHaveLength(4)

    // Freeze 1s every 12 in a row → a single charge marker inside the ruler.
    const freezeRow = within(timeline).getByText("Freeze 1s").closest(".armoryCadenceRow")
    expect(freezeRow.querySelectorAll(".armoryCadenceTick.isCharge")).toHaveLength(1)
  })

  test("keyboard: arrows rove the powerup gallery", async () => {
    const user = userEvent.setup()
    renderArmory()

    await openPowerEditor(user)
    const magnetCard = getPartCard(/Magnet Center/)
    magnetCard.focus()

    await user.keyboard("{ArrowRight}")
    expect(document.activeElement.className).toContain("armoryPartCard")
    expect(document.activeElement).not.toBe(magnetCard)

    await user.keyboard("{ArrowLeft}")
    expect(document.activeElement).toBe(magnetCard)
  })

  test("Mods previews require a click and survive pointer movement", async () => {
    const user = userEvent.setup()
    const props = renderArmory({ playerLevel: 5 })
    const summaryText = () => getSummary().textContent
    const initial = summaryText()

    await user.hover(getModTile("Overdrive"))
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(summaryText()).toBe(initial)

    await user.click(getModTile("Overdrive"))
    const clicked = summaryText()
    expect(clicked).not.toBe(initial)
    expect(props.onLoadoutStateChange).not.toHaveBeenCalled()

    await user.hover(getModTile("Anchor"))
    await new Promise((resolve) => setTimeout(resolve, 200))
    await user.unhover(getModTile("Anchor"))
    expect(summaryText()).toBe(clicked)

    await user.click(screen.getByRole("button", { name: "Install Overdrive" }))
    expect(props.onLoadoutStateChange).toHaveBeenCalledOnce()
    const installed = summaryText()
    expect(installed).toContain("Pick a part in any bay to preview before installing.")

    await user.hover(getModTile("Anchor"))
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(summaryText()).toBe(installed)
  })

  test("Powerups previews require a click and survive pointer movement", async () => {
    const user = userEvent.setup()
    const props = renderArmory({ playerLevel: 5 })
    await openPowerEditor(user)
    const selected = getPartCard(/Magnet Center/)
    const other = getPartCard(/Grow \+10/)
    const feature = () => document.querySelector(".armoryPartFeature").textContent
    const initial = feature()
    await user.hover(selected)
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(feature()).toBe(initial)
    await user.click(selected)
    const clicked = feature()
    expect(clicked).not.toBe(initial)
    expect(props.onLoadoutStateChange).not.toHaveBeenCalled()
    await user.hover(other)
    await new Promise((resolve) => setTimeout(resolve, 200))
    await user.unhover(other)
    expect(feature()).toBe(clicked)
    await user.click(document.querySelector(".armoryPartFeatureInstall"))
    expect(props.onLoadoutStateChange).toHaveBeenCalledOnce()
    const installed = feature()
    expect(document.querySelector(".armoryPartFeature.isConfirmed")).not.toBeNull()
    await user.hover(other)
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(feature()).toBe(installed)
  })

  test("unrelated drops do not rearrange the powerup keys", async () => {
    const props = renderArmory()
    await openPowerEditor(userEvent.setup())
    const targets = [
      getPowerStrip().querySelectorAll(".armoryPowerChip")[2],
      screen.getByLabelText("Power keys").querySelectorAll(".armoryHotbarButton")[2],
    ]
    for (const target of targets) {
      for (const text of ["", "0", "1", "unrelated text"]) {
        fireEvent.drop(target, { dataTransfer: { getData: (type) => type === "text/plain" ? text : "" } })
      }
    }
    expect(props.onLoadoutStateChange).not.toHaveBeenCalled()
  })

  test("dragging a rack key onto another swaps the two tools", async () => {
    const user = userEvent.setup()
    const props = renderArmory()

    await openPowerEditor(user)
    const keyButtons = screen.getByLabelText("Power keys").querySelectorAll(".armoryHotbarButton")

    const dataTransfer = {
      store: {},
      setData(type, value) { this.store[type] = String(value) },
      getData(type) { return this.store[type] ?? "" },
    }

    // Drag key 1 (Time +2s) onto key 3 (Freeze 1s): the two swap.
    fireEvent.dragStart(keyButtons[0], { dataTransfer })
    fireEvent.drop(keyButtons[2], { dataTransfer })

    expect(getSavedLoadout(props).powerupIds).toEqual(["freeze_movement", "size_boost", "time_boost"])
  })
})

describe("Armory test range", () => {
  test("the header launches the range and the more menu changes stats mode locally without altering player mode", async () => {
    const user = userEvent.setup()
    const props = renderArmory()

    expect(screen.getByRole("button", { name: "Start test run" })).not.toBeNull()
    // The old review readout is not on the board (it lives in the spec sheet).
    expect(screen.queryByText("Strengths")).toBeNull()

    const menu = await openMoreMenu(user)
    const modeRow = within(menu).getByRole("group", { name: "Game mode" })
    expect(within(modeRow).getByRole("button", { name: "Casual" }).getAttribute("aria-pressed")).toBe("true")
    expect(within(modeRow).getByRole("button", { name: "Ranked" }).getAttribute("aria-pressed")).toBe("false")

    await user.click(within(modeRow).getByRole("button", { name: "Ranked" }))
    expect(within(modeRow).getByRole("button", { name: "Ranked" }).getAttribute("aria-pressed")).toBe("true")
    expect(within(getSummary()).getByText(/Ranked/)).not.toBeNull()
    expect(props.onModeChange).not.toHaveBeenCalled()
  })

  test("?step=review deep link keeps the range launcher available", () => {
    renderArmory({ url: "/armory?step=review" })

    expect(screen.getByRole("button", { name: "Start test run" })).not.toBeNull()
    expect(screen.queryByLabelText("Test range")).toBeNull()
  })

  test("running the range opens an ephemeral, unrewarded live sample", async () => {
    const user = userEvent.setup()
    const props = renderArmory()

    await user.click(screen.getByRole("button", { name: "Start test run" }))

    const range = screen.getByLabelText("Test range")
    // It runs the real arena, and it writes nothing to persistence.
    expect(range.querySelector(".arena")).not.toBeNull()
    expect(within(range).getByText("Loadout 1 · Casual")).not.toBeNull()
    expect(props.onLoadoutStateChange).not.toHaveBeenCalled()

    // Exiting returns to the bench.
    await user.click(within(range).getByRole("button", { name: "Exit Range" }))
    expect(screen.queryByLabelText("Test range")).toBeNull()
  })

  test("the spec sheet carries the review readout with a rated performance profile", async () => {
    const user = userEvent.setup()
    const props = renderArmory()

    const menu = await openMoreMenu(user)
    await user.click(within(menu).getByRole("button", { name: "Spec sheet" }))

    const specSheet = screen.getByLabelText("Loadout spec sheet")
    expect(within(specSheet).getByText("Strengths & tradeoffs")).not.toBeNull()

    // Every rule reads as a rated bar with its exact value beside it.
    const profile = within(specSheet).getByLabelText("Performance profile")
    expect(within(profile).getByText("Target size")).not.toBeNull()
    expect(within(profile).getByText("Miss forgiveness")).not.toBeNull()

    // Purely presentational: no persistence.
    expect(props.onLoadoutStateChange).not.toHaveBeenCalled()
  })
})

describe("Armory collection flow (Phase D2b)", () => {
  test("the unlock wall summarizes collection progress and distinguishes installed parts", async () => {
    const user = userEvent.setup()
    renderArmory({ playerLevel: 5 })

    await user.click(screen.getByRole("button", { name: "Unlocks" }))
    const wall = screen.getByRole("dialog", { name: "Unlock wall" })
    const progress = within(wall).getByRole("progressbar", { name: "Parts collected" })
    expect(Number(progress.getAttribute("aria-valuenow"))).toBeGreaterThan(0)
    expect(Number(progress.getAttribute("aria-valuenow"))).toBeLessThan(
      Number(progress.getAttribute("aria-valuemax"))
    )

    const installedPart = within(wall).getByText("Tempo").closest(".armoryUnlockWallItem")
    const collectedPart = within(wall).getByText("Anchor").closest(".armoryUnlockWallItem")
    const lockedPart = within(wall).getByText("Flashpoint").closest(".armoryUnlockWallItem")
    expect(installedPart.dataset.armoryState).toBe("installed")
    expect(collectedPart.dataset.armoryState).toBe("owned")
    expect(lockedPart.dataset.armoryState).toBe("locked")
  })

  test("an unlock batch is marked seen when presented and can be dismissed in one action", async () => {
    const user = userEvent.setup()
    const onSeenUnlockPartIdsChange = vi.fn()
    renderArmory({
      playerLevel: 5,
      seenUnlockPartIds: [],
      onSeenUnlockPartIdsChange,
    })

    const ceremony = screen.getByRole("dialog", { name: "Part unlocked" })
    expect(within(ceremony).getByText(/Collection drop/)).not.toBeNull()
    expect(within(ceremony).getByText("Added to collection")).not.toBeNull()
    expect(onSeenUnlockPartIdsChange).toHaveBeenCalledTimes(1)
    expect(onSeenUnlockPartIdsChange.mock.calls[0][0].length).toBeGreaterThan(1)

    await user.click(within(ceremony).getByRole("button", { name: /Keep all .* parts in collection/ }))

    expect(screen.queryByRole("dialog", { name: "Part unlocked" })).toBeNull()
    expect(onSeenUnlockPartIdsChange).toHaveBeenCalledTimes(1)
  })

  test("a first-time visitor gets the build tour first; earned parts are announced after it", async () => {
    const user = userEvent.setup()
    const onSeenUnlockPartIdsChange = vi.fn()
    // Holds the tour status the way App does, so closing the tour updates it.
    function FirstVisit() {
      const [buildWalkthrough, setBuildWalkthrough] = useState({ status: BUILD_WALKTHROUGH_STATUS.NOT_STARTED })
      return (
        <ArmoryPage
          modes={DIFFICULTIES}
          selectedModeId="normal"
          onModeChange={vi.fn()}
          playerLevel={5}
          savedLoadouts={DEFAULT_SAVED_LOADOUTS}
          activeLoadoutId="loadout_1"
          onLoadoutStateChange={vi.fn()}
          buildWalkthrough={buildWalkthrough}
          onBuildWalkthroughChange={setBuildWalkthrough}
          seenUnlockPartIds={[]}
          onSeenUnlockPartIdsChange={onSeenUnlockPartIdsChange}
        />
      )
    }
    render(<MemoryRouter initialEntries={["/armory"]}><FirstVisit /></MemoryRouter>)

    // Results only shows the highest part a round reached, so nothing is marked
    // seen while the tour holds the dialog back.
    expect(screen.queryByRole("dialog", { name: "Part unlocked" })).toBeNull()
    expect(onSeenUnlockPartIdsChange).not.toHaveBeenCalled()

    await user.click(screen.getByRole("button", { name: /skip/i }))

    const ceremony = await screen.findByRole("dialog", { name: "Part unlocked" })
    expect(within(ceremony).getByText(/Collection drop/)).not.toBeNull()
    expect(onSeenUnlockPartIdsChange).toHaveBeenCalledWith(["magnet_center", "tempo_bastion"])
  })

  test("the starter kit alone doesn't open the unlock dialog", () => {
    renderArmory({ playerLevel: 1, seenUnlockPartIds: [] })
    expect(screen.queryByRole("dialog", { name: "Part unlocked" })).toBeNull()
  })
})

describe("Armory build switching and compare entry points", () => {
  test("each loadout tab dresses the bays with that build's equipped parts", async () => {
    const user = userEvent.setup()
    renderArmory()

    for (const loadout of DEFAULT_SAVED_LOADOUTS) {
      await user.click(within(getLoadoutTabs()).getByRole("button", { name: loadout.name }))
      const bayNames = [...document.querySelectorAll(".armoryModBayName")].map((node) => node.textContent)
      expect(bayNames).toEqual(MODULE_SLOTS.map((slot) => getPassiveModuleById(loadout.moduleIds[slot.key]).label))
    }
  })

  test("inactive builds only offer comparison", async () => {
    const user = userEvent.setup()
    renderArmory()

    const menu = await openMoreMenu(user)
    expect(within(menu).getByRole("button", { name: "Compare with Loadout 2" })).not.toBeNull()
    expect(within(menu).getByRole("button", { name: "Compare with Loadout 3" })).not.toBeNull()
    expect(within(menu).queryByRole("button", { name: "Compare with Loadout 1" })).toBeNull()
    expect(screen.getAllByRole("button", { name: "Compare loadouts" })).toHaveLength(1)
    expect(screen.queryByRole("button", { name: "Copy active build here" })).toBeNull()
  })
})

describe("Armory compare bench (Phase 8)", () => {
  test("compares starting charges separately from power cadence", async () => {
    const user = userEvent.setup()
    const savedLoadouts = DEFAULT_SAVED_LOADOUTS.map((loadout, index) => ({
      ...loadout,
      moduleIds: { ...loadout.moduleIds, powerRigId: index === 1 ? "power_reserve" : "power_balanced" },
    }))
    renderArmory({ savedLoadouts })
    await user.click(screen.getByRole("button", { name: "Compare loadouts" }))
    const bench = screen.getByRole("dialog", { name: "Compare bench" })
    const row = within(bench).getByText("Starting Charges").closest(".armoryCompareInstrument")
    expect(within(row).getByText("0 per power")).not.toBeNull()
    expect(within(row).getByText("1 per power")).not.toBeNull()
    expect(row.querySelector(".armoryCompareInstrumentDelta").textContent).toBe("+1 per power")
    expect(row.querySelector(".armoryCompareInstrumentDelta").className).toContain("is-gain")
  })

  test("comparing a loadout against the active loadout avoids Ghost terminology and shows paired instruments", async () => {
    const user = userEvent.setup()
    renderArmory()

    const otherLoadout = DEFAULT_SAVED_LOADOUTS.find((loadout) => loadout.id !== "loadout_1")
    await user.click(screen.getByRole("button", { name: "Compare loadouts" }))

    const bench = screen.getByRole("dialog", { name: "Compare bench" })
    expect(within(bench).getAllByText("Loadout 1").length).toBeGreaterThan(0)
    expect(within(bench).getAllByText(otherLoadout.name).length).toBeGreaterThan(0)
    expect(bench.querySelectorAll(".armoryCompareMachine")).toHaveLength(2)
    expect(within(bench).queryByText(/ghost/i)).toBeNull()
    expect(within(bench).getByLabelText("Exact rules, active versus compared loadout").querySelectorAll(".armoryCompareInstrument").length).toBe(8)
  })

  test("the more menu compares against a specific build", async () => {
    const user = userEvent.setup()
    renderArmory()

    const menu = await openMoreMenu(user)
    await user.click(within(menu).getByRole("button", { name: "Compare with Loadout 3" }))

    const bench = screen.getByRole("dialog", { name: "Compare bench" })
    expect(within(bench).getAllByText("Loadout 3").length).toBeGreaterThan(0)
    expect(within(bench).queryAllByText("Loadout 2")).toHaveLength(0)
  })

  test("closing the compare bench hides it", async () => {
    const user = userEvent.setup()
    renderArmory()

    await user.click(screen.getByRole("button", { name: "Compare loadouts" }))
    expect(screen.getByRole("dialog", { name: "Compare bench" })).not.toBeNull()

    await user.click(screen.getByRole("button", { name: "Close" }))
    expect(screen.queryByRole("dialog", { name: "Compare bench" })).toBeNull()
  })

  test("Compare modes opens the mode matrix with one column per mode", async () => {
    const user = userEvent.setup()
    renderArmory()

    const menu = await openMoreMenu(user)
    await user.click(within(menu).getByRole("button", { name: "Compare modes" }))

    const bench = screen.getByRole("dialog", { name: "Compare bench" })
    expect(within(bench).getByRole("tab", { name: "Mode Matrix", selected: true })).not.toBeNull()

    const manifest = within(bench).getByLabelText("Mode manifest")
    expect(manifest.querySelectorAll(".armoryModeManifestColumn")).toHaveLength(DIFFICULTIES.length)
    DIFFICULTIES.forEach((mode) => {
      expect(within(manifest).getByText(mode.label)).not.toBeNull()
    })
  })

  test("switching bays closes an open compare bench", async () => {
    const user = userEvent.setup()
    renderArmory()

    const menu = await openMoreMenu(user)
    await user.click(within(menu).getByRole("button", { name: "Compare modes" }))
    expect(screen.getByRole("dialog", { name: "Compare bench" })).not.toBeNull()

    await user.click(within(getLoadoutTabs()).getByRole("button", { name: "Loadout 2" }))

    expect(screen.queryByRole("dialog", { name: "Compare bench" })).toBeNull()
  })
})

describe("Armory unlock deep links, preview clarity, and Play return", () => {
  const originalScroll = HTMLElement.prototype.scrollIntoView
  afterEach(() => {
    if (originalScroll) HTMLElement.prototype.scrollIntoView = originalScroll
    else delete HTMLElement.prototype.scrollIntoView
  })

  test("?step=passives&lane=powerRig&part=power_overcharge focuses, scrolls, highlights, and previews without installing", () => {
    const scrollIntoView = vi.fn()
    HTMLElement.prototype.scrollIntoView = scrollIntoView

    const props = renderArmory({
      url: "/armory?step=passives&lane=powerRig&part=power_overcharge",
      playerLevel: 15,
    })

    const rigBay = getBay("Power Rig")
    expect(rigBay.className).toContain("isFocused")
    expect(rigBay.className).toContain("hasPreview")

    const tile = getModTile("Overcharge Rig")
    expect(tile.dataset.highlighted).toBe("true")
    expect(tile.className).toContain("isHighlighted")
    expect(document.activeElement).toBe(tile)
    expect(scrollIntoView).toHaveBeenCalled()

    const summary = getSummary("Power Rig")
    expect(within(summary).getByText("Preview · not installed")).not.toBeNull()
    expect(within(summary).getByRole("button", { name: "Install Overcharge Rig" })).not.toBeNull()
    expect(props.onLoadoutStateChange).not.toHaveBeenCalled()
  })

  test("?step=hotbar&powerSlot=1&part=magnet_center opens Powers, highlights, scrolls, focuses, and previews without installing", () => {
    const scrollIntoView = vi.fn()
    HTMLElement.prototype.scrollIntoView = scrollIntoView

    const props = renderArmory({
      url: "/armory?step=hotbar&powerSlot=1&part=magnet_center",
      playerLevel: 5,
    })

    const editor = screen.getByRole("dialog", { name: "Powers" })
    const magnetCard = getPartCard(/Magnet Center/)
    expect(magnetCard.dataset.highlighted).toBe("true")
    expect(magnetCard.className).toContain("isHighlighted")
    expect(document.activeElement).toBe(magnetCard)
    expect(scrollIntoView).toHaveBeenCalled()
    expect(within(editor).getByRole("button", { name: "Install Magnet Center" })).not.toBeNull()
    expect(props.onLoadoutStateChange).not.toHaveBeenCalled()
  })

  test("a first visit from results shows one unlock dialog, then the requested power without dismissing the tour", async () => {
    const user = userEvent.setup()
    const props = renderArmory({
      url: "/armory?part=magnet_center",
      playerLevel: 2,
      buildWalkthrough: { status: BUILD_WALKTHROUGH_STATUS.NOT_STARTED },
      seenUnlockPartIds: [],
    })
    expect(screen.getAllByRole("dialog")).toHaveLength(1)
    const unlock = screen.getByRole("dialog", { name: "Part unlocked" })
    await user.click(within(unlock).getByRole("button", { name: "Keep for later" }))
    expect(screen.getByRole("dialog", { name: "Powers" })).toBeTruthy()
    expect(getPartCard(/Magnet Center/).dataset.highlighted).toBe("true")
    expect(props.onBuildWalkthroughChange).not.toHaveBeenCalled()
  })

  test("invalid ?part= query parameter is silently ignored", () => {
    const props = renderArmory({
      url: "/armory?step=passives&lane=powerRig&part=not_a_real_part",
      playerLevel: 15,
    })

    expect(getBay("Power Rig").className).toContain("isFocused")
    expect(document.querySelector('[data-highlighted="true"]')).toBeNull()
    expect(props.onLoadoutStateChange).not.toHaveBeenCalled()
  })

  test("summary surfaces other bays that still have pending previews and jumps back to them", async () => {
    const user = userEvent.setup()
    renderArmory()

    await user.click(getModTile("Anchor"))
    await user.click(within(getBay("Power Rig")).getByRole("button", { name: /Power Rig/ }))

    const rigSummary = getSummary("Power Rig")
    expect(within(rigSummary).getByText("Installed")).not.toBeNull()
    const jumpChip = within(rigSummary).getByRole("button", { name: "Tempo Core" })
    await user.click(jumpChip)

    expect(getBay("Tempo Core").className).toContain("isFocused")
    expect(within(getSummary("Tempo Core")).getByText("Preview · not installed")).not.toBeNull()
    expect(screen.getByRole("button", { name: "Install Anchor" })).not.toBeNull()
  })

  test("Play link commits pending rename and keeps player mode unchanged", async () => {
    const user = userEvent.setup()
    const props = renderArmory({
      selectedModeId: "hard",
    })

    const menu = await openMoreMenu(user)
    await user.click(within(menu).getByRole("button", { name: "Casual" }))
    expect(props.onModeChange).not.toHaveBeenCalled()

    await user.click(within(menu).getByRole("button", { name: "Rename Loadout 1" }))
    const nameInput = screen.getByLabelText("Loadout name")
    await user.clear(nameInput)
    await user.type(nameInput, "Ranked Ace")

    const playLink = screen.getByRole("link", { name: "Play" })
    expect(playLink.getAttribute("href")).toBe("/game")
    await user.click(playLink)

    expect(getSavedLoadout(props).name).toBe("Ranked Ace")
    expect(props.onModeChange).not.toHaveBeenCalled()
  })

  test("standardizes powers and streak copy across footer strip and unlock wall", async () => {
    const user = userEvent.setup()
    renderArmory()

    const strip = getPowerStrip()
    expect(strip.textContent).toContain("Every 5 in a row")
    expect(strip.textContent).not.toContain("hits")

    await user.click(screen.getByRole("button", { name: "Unlocks" }))
    const wall = screen.getByRole("dialog", { name: "Unlock wall" })
    expect(within(wall).getByRole("tab", { name: "Powers" })).not.toBeNull()
    expect(within(wall).queryByRole("tab", { name: "Power Tools" })).toBeNull()
  })
})
