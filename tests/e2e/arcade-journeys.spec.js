import { expect, test } from "@playwright/test"

import { gotoRoute, prepareDeterministicPage } from "./fixtures.js"

test.beforeEach(async ({ page }) => {
  await prepareDeterministicPage(page)
})

test("Play opens the equipped skin and Shop has a route back", async ({ page }) => {
  await gotoRoute(page, { path: "/game", heading: "Enter the arena" })
  await page.getByRole("link", { name: /Change skin in Shop.*Neon Ring/ }).click()
  await expect(page.getByRole("heading", { name: "Neon Ring" })).toBeVisible()
  await page.getByRole("link", { name: "Back to Play" }).click()
  await expect(page.getByRole("heading", { name: "Enter the arena" })).toBeVisible()
})

test("a skin change during duel setup keeps the route back to the draft", async ({ page }) => {
  await gotoRoute(page, { path: "/game?recordDuel=1", heading: "Enter the arena" })
  await page.getByRole("link", { name: /Change skin in Shop/ }).click()
  await page.getByRole("link", { name: "Back to Play" }).click()
  await expect(page.getByRole("link", { name: /Back to duel draft/ })).toHaveAttribute("href", "/challenges?resumeDuel=1")
})

test("recent scores open matching rounds and lead to the exact part in Armory", async ({ page }) => {
  await gotoRoute(page, { path: "/game", heading: "Enter the arena" })
  await page.getByRole("region", { name: "Casual record" }).locator("summary").click()
  await page.getByRole("link", { name: "View Casual history" }).click()
  await expect(page.getByRole("button", { name: "Casual", exact: true })).toHaveAttribute("aria-pressed", "true")
  const part = page.getByRole("link", { name: /Inspect .* in Armory/ }).first()
  const partId = new URL(await part.getAttribute("href"), page.url()).searchParams.get("part")
  expect(partId).toBeTruthy()
  await part.click()
  const highlighted = page.locator('.armoryModTile[data-highlighted="true"]')
  await expect(highlighted).toHaveAttribute("data-part-id", partId)
  await expect(highlighted).toBeFocused()
})

for (const viewport of [{ width: 320, height: 844 }, { width: 1440, height: 1000 }]) {
  test(`Armory keeps previews separate and centers the countdown at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await gotoRoute(page, { path: "/armory", heading: "Armory" })
    await page.getByRole("button", { name: /View full stats/ }).click()
    await expect(page.getByLabel("Loadout spec sheet")).toBeVisible()
    await page.keyboard.press("Escape")
    await page.locator(".armoryModTile:not(.isInstalled):not(.isLocked)").first().click()
    const start = page.getByRole("button", { name: "Start test run" })
    await expect(start).toHaveAccessibleDescription("Installed only")
    await page.clock.install({ time: new Date("2026-07-12T16:00:00Z") })
    await page.clock.pauseAt(new Date("2026-07-12T16:00:01Z"))
    await start.click()
    const range = page.getByRole("group", { name: "Test range" })
    await expect(range.getByRole("button", { name: "Exit Range" })).toBeFocused()
    if (viewport.width > 850) {
      await expect(range.getByRole("list", { name: "Installed parts" }).getByRole("listitem")).toHaveCount(3)
      await expect(range.getByRole("listitem", { name: "Tempo" })).toBeVisible()
    }
    const arena = await range.locator(".arena").boundingBox()
    const number = await range.locator(".armoryRangeCountdownValue").boundingBox()
    expect(number.x + number.width / 2).toBeCloseTo(arena.x + arena.width / 2, 0)
    expect(number.y + number.height / 2).toBeCloseTo(arena.y + arena.height / 2, 0)
    await page.keyboard.press("Escape")
    await expect(start).toBeFocused()
    await expect(start).toHaveAccessibleDescription("Installed only")
  })
}
