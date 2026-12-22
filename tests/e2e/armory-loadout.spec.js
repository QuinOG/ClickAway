import { expect, test } from "@playwright/test"
import { gotoRoute, prepareDeterministicPage } from "./fixtures.js"

for (const width of [390, 1366]) {
  test(`Armory previews a mod and saves it only after installation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 768 })
    await prepareDeterministicPage(page)
    const savedCores = []
    page.on("request", request => {
      if (request.method() !== "PUT" || !request.url().endsWith("/progress")) return
      const loadouts = request.postDataJSON().savedLoadouts
      if (loadouts) savedCores.push(loadouts[0].moduleIds.tempoCoreId)
    })
    const armory = { path: "/armory", heading: "Armory" }
    await gotoRoute(page, armory)
    await expect(page.getByRole("button", { name: /^Anchor,/ })).toBeVisible()
    await page.getByRole("button", { name: /^Power Rig/ }).click()
    await expect(page.getByRole("button", { name: /^Surge Rig,/ })).toBeVisible()
    await page.getByRole("button", { name: /^Streak Lens/ }).click()
    await page.getByRole("button", { name: /^Momentum/i }).click()
    await expect(page.getByRole("button", { name: /Install Momentum/i })).toBeEnabled()
    await page.getByRole("button", { name: /^Tempo Core/ }).click()
    await page.getByRole("button", { name: /^Anchor/i }).click()
    const install = page.getByRole("button", { name: /Install Anchor/i })
    await expect(install).toBeEnabled()
    expect(savedCores).not.toContain("tempo_anchor")
    await install.click()
    await expect.poll(() => savedCores).toContain("tempo_anchor")
    await gotoRoute(page, armory)
    await expect(page.getByRole("button", { name: /^Anchor/i })).toHaveAttribute("aria-pressed", "true")
  })
}


test("Wide Armory keeps the stats in the open bay and returns focus after analysis", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 910 })
  await prepareDeterministicPage(page)
  await gotoRoute(page, { path: "/armory", heading: "Armory" })
  await page.evaluate(() => document.fonts.ready)
  const summary = await page.locator(".armoryBuildSummary").boundingBox()
  const footer = await page.locator(".armoryBoardFooter").boundingBox()
  const bay = await page.locator(".armoryModBay.isFocused").boundingBox()
  expect(summary.x).toBeGreaterThan(bay.x)
  expect(summary.x + summary.width).toBeLessThanOrEqual(bay.x + bay.width)
  expect(summary.y + summary.height).toBeLessThanOrEqual(footer.y)
  expect(footer.y + footer.height).toBeLessThanOrEqual(911)
  const menu = page.getByLabel("More loadout options")
  await menu.click()
  await page.getByRole("button", { name: "Spec sheet" }).click()
  await expect(page.getByRole("dialog", { name: "Loadout spec sheet" })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(menu).toBeFocused()
  await expect(page.getByRole("button", { name: "Spec sheet" })).toBeHidden()
  await menu.click()
  await page.getByRole("heading", { name: "Armory" }).click()
  await expect(page.getByRole("button", { name: "Spec sheet" })).toBeHidden()
})

for (const width of [360, 1440]) {
  test(`Armory reveals new parts and explains locked previews at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 820 })
    await prepareDeterministicPage(page, { progressOverrides: { seenUnlockPartIds: [] } })
    await gotoRoute(page, { path: "/armory", heading: "Armory" })
    const ceremony = page.getByRole("dialog", { name: "Part unlocked" })
    await expect(ceremony).toBeVisible()
    await expect(ceremony.getByRole("button", { name: "Keep for later" })).toBeInViewport()
    await page.screenshot({ path: testInfo.outputPath("ceremony.png"), animations: "disabled" })
    await ceremony.getByRole("button", { name: "Keep for later" }).click()
    await ceremony.getByRole("button", { name: /^Keep all/ }).click()
    await expect(ceremony).toBeHidden()
    await page.getByRole("button", { name: /^Flashpoint,/ }).click()
    await expect(page.getByRole("button", { name: "Unlocks at Level 21", exact: true })).toBeDisabled()
    const dismiss = page.getByRole("button", { name: "Dismiss tip" })
    await expect(dismiss).toBeInViewport()
    await page.screenshot({ path: testInfo.outputPath("locked.png"), animations: "disabled" })
    await dismiss.click()
    await expect(dismiss).toBeHidden()
  })
}

test("Armory range reaches results and can replay without saving progress", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await prepareDeterministicPage(page)
  await gotoRoute(page, { path: "/armory", heading: "Armory" })
  await page.clock.install({ time: new Date("2026-07-12T16:00:00Z") })
  await page.clock.pauseAt(new Date("2026-07-12T16:00:01Z"))
  const saves = []
  page.on("request", request => {
    if (request.method() === "PUT" && request.url().endsWith("/progress")) saves.push(request.url())
  })
  await page.getByRole("button", { name: "Start test run" }).click()
  await page.clock.runFor(4000)
  await page.screenshot({ path: testInfo.outputPath("range-active.png"), animations: "disabled" })
  await page.clock.runFor(11000)
  const results = page.getByRole("dialog", { name: "Range results" })
  await expect(results).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath("range-results.png"), animations: "disabled" })
  await results.getByRole("button", { name: "Run it again" }).click()
  await expect(results).toBeHidden()
  await page.getByRole("button", { name: "Exit Range" }).click()
  await expect(page.getByRole("group", { name: "Test range" })).toBeHidden()
  expect(saves).toEqual([])
})
