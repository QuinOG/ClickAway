import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import { describe, expect, test, vi } from "vitest"

function descriptionOf(element) {
  return document.getElementById(element.getAttribute("aria-describedby"))?.textContent
}

import ShopCategoryTabs from "../src/features/shop/components/ShopCategoryTabs.jsx"
import ShopHeroHeader from "../src/features/shop/components/ShopHeroHeader.jsx"
import ShopItemCard from "../src/features/shop/components/ShopItemCard.jsx"
import ShopPage from "../src/pages/ShopPage.jsx"

vi.mock("../src/app/useFeedbackPreferences.js", () => ({ useFeedbackPreferences: () => ({ effectivePreferences: { flashes: false } }) }))
vi.mock("../src/hooks/useActionFeedback.js", () => ({ useActionFeedback: () => ({ signalAction: vi.fn() }) }))

const baseItem = {
  id: "skin_test",
  type: "button_skin",
  name: "Test Skin",
  cost: 100,
  description: "A test cosmetic.",
  imageSrc: "/button.png",
}
const equippedButton = { ...baseItem, id: "skin_button", name: "Classic", description: "Original red button.", cost: 0, builtIn: true }
const arena = { id: "theme_default", type: "arena_theme", name: "Classic Arena", effectClass: "theme-default" }

function renderCard(overrides = {}) {
  const props = {
    item: baseItem,
    coins: 0,
    ownedItemIds: [],
    equippedButtonSkinId: "skin_button",
    equippedArenaThemeId: "theme_default",
    equippedProfileImageId: "profile_default",
    ...overrides,
  }

  return render(<ShopItemCard {...props} />)
}

function renderHero(overrides = {}) {
  return render(
    <ShopHeroHeader
      coins={250}
      buttonSkin={equippedButton}
      arenaTheme={arena}
      equippedItem={equippedButton}
      selectedItem={baseItem}
      selectedItemStatus={{ state: "affordable", isOwned: false, isEquipped: false, canAfford: true }}
      {...overrides}
    />
  )
}

describe("Shop sticker state", () => {
  test.each([
    ["locked", { coins: 99 }, /Locked, 100 coins/],
    ["affordable", { coins: 100 }, /^100 coins$/],
    ["owned", { coins: 0, ownedItemIds: [baseItem.id] }, /^Owned$/],
    ["equipped", { coins: 0, ownedItemIds: [baseItem.id], equippedButtonSkinId: baseItem.id }, /^Equipped$/],
  ])("renders the %s state as data and a described status", (state, overrides, description) => {
    renderCard(overrides)
    const sticker = screen.getByRole("button", { name: "Preview Test Skin" })

    expect(sticker.dataset.shopState).toBe(state)
    expect(sticker.classList.contains(`is-${state}`)).toBe(true)
    expect(descriptionOf(sticker)).toMatch(description)
  })

  test("selection is independent from ownership state", () => {
    renderCard({ coins: 100, isSelected: true })
    const sticker = screen.getByRole("button", { name: "Preview Test Skin" })

    expect(sticker.dataset.shopState).toBe("affordable")
    expect(sticker.dataset.selected).toBe("true")
    expect(sticker.getAttribute("aria-pressed")).toBe("true")
  })
})

describe("Shop poster actions", () => {
  test("purchases the selected item from the poster action", async () => {
    const user = userEvent.setup()
    const onPurchase = vi.fn()
    renderHero({ onPurchase })

    await user.click(screen.getByRole("button", { name: "Unlock for 100 coins: Test Skin" }))
    expect(onPurchase).toHaveBeenCalledWith(baseItem)
  })

  test("names the equip action by item type", () => {
    renderHero({
      selectedItem: { id: "profile_racoon", type: "profile_image", name: "Raccoon Scout", imageSrc: "/skins/racoon.png" },
      selectedItemStatus: { state: "owned", isOwned: true },
    })
    expect(screen.getByRole("button", { name: "Equip Profile: Raccoon Scout" })).not.toBeNull()
    // Portraits have no target to try.
    expect(screen.queryByRole("button", { name: "Try it" })).toBeNull()
  })

  test("blocks the action while another item is pending and while comparing", async () => {
    const user = userEvent.setup()
    const { rerender } = renderHero({ isBusy: true })
    expect(screen.getByRole("button", { name: /Unlock for 100 coins/ }).disabled).toBe(true)

    rerender(<ShopHeroHeader coins={250} buttonSkin={equippedButton} arenaTheme={arena} equippedItem={equippedButton} selectedItem={baseItem} selectedItemStatus={{ state: "affordable", canAfford: true }} />)
    await user.click(screen.getByRole("button", { name: "Compare equipped" }))
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Classic")
    expect(screen.getByText(equippedButton.description)).not.toBeNull()
    expect(screen.queryByText(baseItem.description)).toBeNull()
    expect(screen.getByRole("button", { name: "Currently equipped: Classic" }).disabled).toBe(true)
    await user.click(screen.getByRole("button", { name: "Back to preview" }))
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Test Skin")
    expect(screen.getByText(baseItem.description)).not.toBeNull()
  })

  test("Try it runs a local trial where the target moves and counts hits", async () => {
    const user = userEvent.setup()
    renderHero()
    const tryButton = screen.getByRole("button", { name: "Try it" })
    await user.click(tryButton)
    expect(tryButton.getAttribute("aria-pressed")).toBe("true")

    const target = screen.getByRole("button", { name: "Hit preview target" })
    const before = target.style.left + target.style.top
    await user.click(target)
    await user.click(screen.getByRole("button", { name: "Hit preview target" }))
    expect(screen.getByText("2 hits")).not.toBeNull()
    expect(target.style.left + target.style.top).not.toBe(before)

    await user.click(screen.getByRole("button", { name: "Finish" }))
    expect(screen.queryByText(/hits?$/)).toBeNull()
  })

  test("shows the Fireball poster until a trial starts", async () => {
    const user = userEvent.setup()
    const fireball = { ...baseItem, id: "skin_fireball", name: "Fireball", imageSrc: "/skins/fireball.png" }
    const { container } = renderHero({ selectedItem: fireball })
    expect(container.querySelector(".stickerScene.isPoster .rackBody").getAttribute("src")).toBe("/art/shop/hero/fireball.webp")
    expect(container.querySelector(".rackHit img").getAttribute("src")).toBe("/art/shop/hero/flame.webp")
    expect(screen.queryByRole("button", { name: "Hit preview target" })).toBeNull()

    await user.click(screen.getByRole("button", { name: "Try it" }))
    expect(container.querySelector(".stickerScene.isPoster")).toBeNull()
    expect(screen.getByRole("button", { name: "Hit preview target" })).not.toBeNull()
  })
})

describe("Shop category keyboard navigation", () => {
  test("arrows wrap, Home and End select, and only the active tab is a tab stop", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const tabs = ["All", "Buttons", "Arenas"].map((label) => ({
      id: label, label, ownedCount: 0, itemCount: 3,
    }))
    const { rerender } = render(<ShopCategoryTabs tabs={tabs} activeCategoryId="All" onChange={onChange} />)
    const buttons = screen.getAllByRole("tab")
    expect(buttons.map((button) => button.tabIndex)).toEqual([0, -1, -1])
    buttons[0].focus()
    await user.keyboard("{ArrowLeft}")
    expect(document.activeElement).toBe(buttons[2])
    expect(onChange).toHaveBeenLastCalledWith("Arenas", buttons[2])
    rerender(<ShopCategoryTabs tabs={tabs} activeCategoryId="Arenas" onChange={onChange} />)
    expect(buttons.map((button) => button.tabIndex)).toEqual([-1, -1, 0])
    await user.keyboard("{ArrowRight}")
    expect(document.activeElement).toBe(buttons[0])
    await user.keyboard("{End}")
    expect(document.activeElement).toBe(buttons[2])
    await user.keyboard("{Home}{ArrowRight}")
    expect(document.activeElement).toBe(buttons[1])
    expect(onChange).toHaveBeenLastCalledWith("Buttons", buttons[1])
  })
})

describe("Sticker shop page", () => {
  test("opens on the Fireball poster with three category tabs and a focusable shelf", () => {
    render(<ShopPage coins={1850} ownedItems={["skin_neon"]} equippedButtonSkinId="skin_neon" />)

    expect(screen.getByRole("heading", { level: 1, name: "Cosmetic shop" })).not.toBeNull()
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Fireball")
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Button skins, 2 of 16 owned",
      "Arenas, 1 of 4 owned",
      "Portraits, 1 of 7 owned",
    ])
    const shelf = screen.getByRole("tabpanel")
    expect(shelf.tabIndex).toBe(0)
    expect(within(shelf).getByRole("button", { name: "Preview Fireball" }).getAttribute("aria-pressed")).toBe("true")
    expect(descriptionOf(within(shelf).getByRole("button", { name: "Preview Neon Ring" }))).toBe("Equipped")
    expect(screen.getByText("4 / 27")).not.toBeNull()
  })

  test("owned only filters the shelf and moves the poster to the equipped item", async () => {
    const user = userEvent.setup()
    render(<ShopPage coins={1850} ownedItems={["skin_neon"]} equippedButtonSkinId="skin_neon" />)

    await user.click(screen.getByRole("checkbox", { name: "Owned only" }))
    const names = within(screen.getByRole("tabpanel")).getAllByRole("button").map((button) => button.getAttribute("aria-label"))
    expect(names).toEqual(["Preview Classic", "Preview Neon Ring"])
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Neon Ring")
  })

  test("switching tabs keeps each tab's selection and clears the owned filter", async () => {
    const user = userEvent.setup()
    render(<ShopPage coins={1850} />)

    await user.click(screen.getByRole("checkbox", { name: "Owned only" }))
    await user.click(screen.getByRole("tab", { name: /Arenas/ }))
    expect(screen.getByRole("checkbox", { name: "Owned only" }).checked).toBe(false)
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Sunset Grid")
    await user.click(screen.getByRole("button", { name: "Preview Arcade Night" }))
    await user.click(screen.getByRole("tab", { name: /Button skins/ }))
    await user.click(screen.getByRole("tab", { name: /Arenas/ }))
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Arcade Night")
  })

  test("purchase reports pending, then success, through the poster", async () => {
    const user = userEvent.setup()
    let resolve
    const onPurchase = vi.fn(() => new Promise((done) => { resolve = done }))
    render(<ShopPage coins={1850} onPurchase={onPurchase} />)

    await user.click(screen.getByRole("button", { name: "Unlock for 200 coins: Fireball" }))
    expect(screen.getByRole("status").textContent).toBe("Unlocking Fireball...")
    expect(screen.getByRole("button", { name: "Unlocking...: Fireball" }).disabled).toBe(true)
    resolve({ ok: true })
    expect(await screen.findByText("Fireball unlocked. Preview held - equip when ready.")).not.toBeNull()
  })

  test("shows a contextual Back to Profile link when opened from Change portrait", () => {
    const { rerender } = render(
      <MemoryRouter initialEntries={[{ pathname: "/shop", state: { categoryId: "profile_images", returnTo: "/profile" } }]}>
        <ShopPage coins={0} />
      </MemoryRouter>
    )
    const backLink = screen.getByRole("link", { name: /Back to Profile/i })
    expect(backLink.getAttribute("href")).toBe("/profile")
    expect(screen.getByRole("tab", { name: /Portraits/ }).getAttribute("aria-selected")).toBe("true")

    rerender(<ShopPage coins={0} />)
    expect(screen.queryByRole("link", { name: /Back to Profile/i })).toBeNull()
  })

  test("portrait equip confirmation updates the profile portrait instead of mentioning live loadout", async () => {
    const user = userEvent.setup()
    const onEquip = vi.fn().mockResolvedValue({ ok: true })
    render(<ShopPage openPortraits coins={0} onEquip={onEquip} />)

    await user.click(screen.getByRole("button", { name: /^Equip Profile: Knight Pilot$/ }))
    const status = await screen.findByRole("status")
    expect(status.textContent).toBe("Knight Pilot equipped. Your profile portrait is updated.")
    expect(status.textContent).not.toMatch(/live loadout/i)
  })

  test("owned only falls back cleanly when equipped item id is unknown or unowned", async () => {
    const user = userEvent.setup()
    render(<ShopPage coins={0} ownedItems={[]} equippedButtonSkinId="skin_removed" />)

    await user.click(screen.getByRole("checkbox", { name: "Owned only" }))
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Classic")
    expect(within(screen.getByRole("tabpanel")).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual([
      "Preview Classic",
    ])
  })
})
