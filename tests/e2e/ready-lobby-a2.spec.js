import { expect, test } from "@playwright/test"
import { installApiMocks } from "./fixtures.js"

test("Armory coaching never locks the lobby to Practice or overwrites Ranked", async ({ page }) => {
  await installApiMocks(page, { progressOverrides: { buildWalkthrough: { status: "practice_pending" } } })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/game")
  const mode = label => page.getByRole("button", { name: "Select " + label })
  await mode("Practice").click()
  await expect(page.getByRole("button", { name: "Start Practice" })).toBeVisible()
  await expect(mode("Casual")).toBeEnabled()
  await mode("Ranked").click()
  await page.getByRole("link", { name: /view in Armory/ }).click()
  await page.locator(".armoryPlayLink").click()
  await expect(mode("Ranked")).toHaveAttribute("aria-pressed", "true")
  await expect(mode("Practice")).toBeEnabled()
  await mode("Casual").click()
  await expect(page.getByRole("button", { name: "Start Casual" })).toBeVisible()
})

test("A2 ready lobby starts in Casual, switches modes, and starts a Casual round", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await installApiMocks(page, {
    progressOverrides: {
      ownedItemIds: ["skin_fireball", "theme_default", "profile_default"],
      equippedButtonSkinId: "skin_fireball",
    },
  })
  await page.goto("/game")

  await expect(page.getByRole("heading", { name: "Enter the arena" })).toBeVisible()
  const casual = page.getByRole("button", { name: "Select Casual" })
  const practice = page.getByRole("button", { name: "Select Practice" })
  const ranked = page.getByRole("button", { name: "Select Ranked" })
  const height = async (card) => (await card.boundingBox()).height
  const expectExpanded = async (selected, other) => {
    await expect.poll(async () => (await height(selected)) - (await height(other))).toBeGreaterThan(0)
  }

  await expect(casual).toHaveAttribute("aria-pressed", "true")
  await expectExpanded(casual, practice)
  await expect(page.locator(".a2Ball")).toHaveAttribute("src", "/skins/fireball.png")
  await expect(page.locator(".a2HeroCharacter")).toBeVisible()
  await expect(page.getByRole("button", { name: "Start Casual" })).toBeVisible()

  await practice.click()
  await expect(practice).toHaveAttribute("aria-pressed", "true")
  await expectExpanded(practice, casual)
  await expect(page.getByRole("button", { name: "Start Practice" })).toBeVisible()

  await ranked.click()
  await expect(ranked).toHaveAttribute("aria-pressed", "true")
  await expectExpanded(ranked, practice)
  await expect(page.getByRole("button", { name: "Start Ranked" })).toBeVisible()

  await casual.click()
  await expect(casual).toHaveAttribute("aria-pressed", "true")
  await page.getByRole("button", { name: "Start Casual" }).click()
  await expect(page.locator(".appShell")).toHaveClass(/isLiveRound/)
  await expect(page.getByRole("status").filter({ hasText: "3" })).toBeVisible()
})

test("A2 ready lobby fits a phone viewport", async ({ browser }) => {
  const width = 390
  const height = 844
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce" })
  const page = await context.newPage()
  await installApiMocks(page)
  await page.goto("/game")
  await expect(page.getByRole("button", { name: "Start Casual" })).toBeVisible()

  const fit = await page.evaluate(() => {
    const start = document.querySelector(".a2Start").getBoundingClientRect()
    const dock = document.querySelector(".mobileDock")?.getBoundingClientRect()
    return {
      pageWidth: document.documentElement.scrollWidth,
      start: { left: start.left, right: start.right, top: start.top, bottom: start.bottom },
      dockTop: dock?.top ?? window.innerHeight,
    }
  })

  expect(fit.pageWidth).toBeLessThanOrEqual(width)
  expect(fit.start.left).toBeGreaterThanOrEqual(0)
  expect(fit.start.right).toBeLessThanOrEqual(width)
  expect(fit.start.bottom).toBeLessThanOrEqual(fit.dockTop)
  await context.close()
})
