import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, test, vi } from "vitest"

import PlayerPortrait from "../src/components/art/PlayerPortrait.jsx"
import ShopPage from "../src/pages/ShopPage.jsx"

vi.mock("../src/app/useFeedbackPreferences.js", () => ({ useFeedbackPreferences: () => ({ effectivePreferences: { flashes: false } }) }))
vi.mock("../src/hooks/useActionFeedback.js", () => ({ useActionFeedback: () => ({ signalAction: vi.fn() }) }))

async function openPortraits(user) {
  await user.click(screen.getByRole("tab", { name: /Portraits/ }))
  return screen.getByRole("group", { name: /Pick your pilot/ })
}

describe("Pilot Portrait picker", () => {
  test("shows the five pilots inside Pilot Portrait, not as their own stickers", async () => {
    const user = userEvent.setup()
    render(<ShopPage coins={0} playerName="Vector" />)
    const picker = await openPortraits(user)

    expect(within(picker).getByRole("button", { name: "Preview Knight Pilot" }).getAttribute("aria-pressed")).toBe("true")

    expect(within(picker).getAllByRole("button").map((tile) => tile.textContent)).toEqual([
      "Helmet", "Goggles", "Hood", "Knight", "Headset",
    ])
    // The picker follows the Pilot Portrait sticker, and paid characters stay on the shelf.
    const shelf = screen.getByRole("tabpanel")
    const stickers = within(shelf).getAllByRole("button").filter((button) => button.classList.contains("stickerTile"))
    expect(stickers.map((sticker) => sticker.getAttribute("aria-label"))).toEqual([
      "Preview Pilot Portrait",
      "Preview Raccoon Scout",
      "Preview Brick",
      "Preview Riot",
      "Preview Hex",
      "Preview Volt",
      "Preview Lumen",
    ])
    expect(stickers[0].nextElementSibling).toBe(picker)
    expect(screen.getByRole("tab", { name: /Portraits/ }).textContent).toBe("Portraits, 1 of 7 owned")
    // Built-in defaults count as owned; the five pilots add nothing to the total.
    expect(screen.getByText("3 / 27")).not.toBeNull()
  })

  test("a pilot previews on the poster and equips for free", async () => {
    const user = userEvent.setup()
    const onEquip = vi.fn().mockResolvedValue({ ok: true })
    render(<ShopPage coins={0} onEquip={onEquip} />)
    const picker = await openPortraits(user)

    const knight = within(picker).getByRole("button", { name: "Preview Knight Pilot" })
    await user.click(knight)
    expect(knight.getAttribute("aria-pressed")).toBe("true")
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Knight Pilot")
    expect(document.querySelector(".stickerPass .playerPortrait").dataset.pilotPortrait).toBe("knight")

    await user.click(screen.getByRole("button", { name: /^Equip .*: Knight Pilot$/ }))
    expect(onEquip).toHaveBeenCalledTimes(1)
    expect(onEquip.mock.calls[0][0]).toMatchObject({ id: "profile_pilot_knight", cost: 0, builtIn: true })
  })

  test("marks the equipped pilot separately from the selected one", async () => {
    const user = userEvent.setup()
    render(<ShopPage coins={0} equippedProfileImageId="profile_pilot_hood" />)
    const picker = await openPortraits(user)

    const hood = within(picker).getByRole("button", { name: "Preview Hood Pilot, equipped" })
    expect(hood.dataset.shopState).toBe("equipped")
    expect(hood.getAttribute("aria-pressed")).toBe("false")
    expect(within(picker).getAllByRole("button").filter((tile) => tile.dataset.shopState === "equipped")).toHaveLength(1)

    await user.click(hood)
    expect(hood.getAttribute("aria-pressed")).toBe("true")
    expect(screen.getByRole("button", { name: /^Currently equipped: Hood Pilot$/ }).disabled).toBe(true)
    // Pilot Portrait itself (the username match) is no longer the equipped one.
    expect(screen.getByRole("button", { name: "Preview Pilot Portrait" }).dataset.shopState).toBe("owned")
  })

  test("stays visible with Owned only, since every pilot is free", async () => {
    const user = userEvent.setup()
    render(<ShopPage coins={0} />)
    await openPortraits(user)
    await user.click(screen.getByRole("checkbox", { name: "Owned only" }))

    expect(within(screen.getByRole("group", { name: /Pick your pilot/ })).getAllByRole("button")).toHaveLength(5)
  })
})

describe("PlayerPortrait", () => {
  test("Knight is the default, a picked pilot overrides it, and an unknown key falls back", () => {
    const { container, rerender } = render(<PlayerPortrait name="Player" />)
    const portrait = () => container.querySelector("img")

    expect(portrait().getAttribute("src")).toBe("/art/portraits/knight.png")
    rerender(<PlayerPortrait name="Player" portrait="headset" />)
    expect(portrait().getAttribute("src")).toBe("/art/portraits/headset.png")
    rerender(<PlayerPortrait name="Player" portrait="../../secret" />)
    expect(portrait().getAttribute("src")).toBe("/art/portraits/knight.png")
  })
})
