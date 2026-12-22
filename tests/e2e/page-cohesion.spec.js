import { expect, test } from "@playwright/test"
import { AUTHENTICATED_ROUTES, gotoRoute, prepareDeterministicPage } from "./fixtures.js"

for (const [width, height] of [[320, 640], [390, 844], [1919, 911]]) {
  test(`menu headings align and the shop stays usable at ${width}x${height}`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width, height })
    await prepareDeterministicPage(page)
    let origin
    // Play and Profile open on a full stage and have no shared page header.
    for (const route of AUTHENTICATED_ROUTES.filter(route => !["play", "profile"].includes(route.id))) {
      await gotoRoute(page, route)
      const header = page.locator(".arcadeHeader")
      await expect(header.locator("h1")).toBeInViewport()
      const box = await header.boundingBox()
      origin ??= box
      for (const key of ["x", "y", "width"]) {
        expect.soft(Math.abs(box[key] - origin[key]), route.id + " header " + key).toBeLessThan(2)
      }
      if (route.id === "shop" || route.id === "duels") {
        const tab = page.locator('.stickerTabs [aria-selected="true"], .duelTabs [aria-selected="true"]')
        await expect(tab).toHaveCSS("color", "rgb(18, 6, 29)")
        await expect(tab).toHaveCSS("background-image", /linear-gradient/)
      }
      if (route.id === "shop") {
        const lastItem = page.locator(".stickerCatalog .stickerTile").last()
        await lastItem.click()
        await expect(lastItem).toHaveClass(/isChosen/)
      }
    }
  })
}
