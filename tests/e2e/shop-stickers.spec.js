import { expect, test } from "@playwright/test"
import { gotoRoute, installApiMocks, prepareDeterministicPage } from "./fixtures.js"

test("the arena description leaves the whole name visible on a laptop", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await prepareDeterministicPage(page)
  await gotoRoute(page, { path: "/shop", heading: "Cosmetic shop" })
  await page.getByRole("tab", { name: /^Arenas/ }).click()
  await page.getByRole("button", { name: "Preview Sunset Grid" }).click()
  const title = await page.getByRole("heading", { name: "Sunset Grid" }).boundingBox()
  expect(title.x + title.width).toBeLessThan((await page.locator(".stickerDescription").boundingBox()).x)
})

test("filtering during a rack turn leaves only the active shelf", async ({ page }) => {
  await installApiMocks(page)
  await gotoRoute(page, { path: "/shop", heading: "Cosmetic shop" })
  await page.getByRole("tab", { name: /^Arenas/ }).click()
  await expect(page.locator(".rackFace[inert]")).toHaveCount(1)
  await page.getByRole("checkbox", { name: "Owned only" }).check()
  await expect(page.locator(".rackFace")).toHaveCount(1)
  await expect(page.getByRole("tabpanel")).toHaveAttribute("data-shop-family", "arena_themes")
  await page.getByRole("tab", { name: /^Portraits/ }).click()
  await expect(page.locator(".rackFace")).toHaveCount(1)
  await expect(page.getByRole("group", { name: /Pick your pilot/i })).toBeVisible()
})

for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [1440, 900]]) {
  test(`shop preview and trial at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await prepareDeterministicPage(page)
    await gotoRoute(page, { path: "/shop", heading: "Cosmetic shop" })
    const button = (name) => page.getByRole("button", { name, exact: true })
    const shopRequests = []
    page.on("request", (request) => {
      if (/\/shop\/(purchase|equip)/.test(request.url())) shopRequests.push(request.url())
    })
    await expect(button("Try it")).toBeInViewport({ ratio: 1 })
    await expect(button("Preview Fireball")).toBeInViewport()
    if (width === 320) await expect(button("Preview Fireball").locator(".stickerMeta")).toBeInViewport({ ratio: 1 })
    await button("Try it").click()
    for (let i = 0; i < 6; i++) await button("Hit preview target").click()
    await expect(page.getByText("6 hits")).toBeVisible()
    await button("Preview Classic").click()
    await button("Preview Fireball").click()
    await expect(button("Try it")).toBeVisible()
    await button("Compare equipped").click()
    await expect(page.getByRole("heading", { name: "Neon Ring" })).toBeVisible()
    await button("Back to preview").click()
    await page.getByRole("checkbox", { name: "Owned only" }).check()
    await expect(button("Preview Fireball")).toHaveCount(0)
    await expect(button("Preview Neon Ring")).toHaveAttribute("aria-pressed", "true")
    expect(shopRequests).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  })
}
