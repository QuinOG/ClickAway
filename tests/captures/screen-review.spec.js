import { test, expect } from "@playwright/test"
import { AUTHENTICATED_ROUTES, prepareDeterministicPage, sessionFixture } from "../e2e/fixtures.js"

// Run with playwright.captures.config.js. Keep originals outside the runner's outputDir.
const root = process.env.REVIEW_DIR || "test-results/screen-review"
test.describe.configure({ mode: "parallel" })
const pages = [
  { id: "guest", path: "/guest", selector: ".guestBrand" },
  { id: "login", path: "/login", selector: ".authStubFooter" },
  { id: "signup", path: "/signup", selector: ".guestAuthNote" },
  ...AUTHENTICATED_ROUTES,
]
for (const [device, width, height] of [["desktop", 1919, 911], ["mobile", 390, 844]]) {
  test.describe(device, () => {
    test.use({ viewport: { width, height }, isMobile: device === "mobile", hasTouch: device === "mobile" })
    for (const route of pages) {
      test(route.id, async ({ page }) => {
        await prepareDeterministicPage(page, { authenticated: !route.selector })
        if (route.id === "signup") {
          await page.route("**/api/auth/me", request => request.fulfill({ json: {
            ...sessionFixture, user: { id: 9, role: "guest", username: "Guest" },
          } }))
        }
        await page.goto(route.path)
        await expect(page.locator(route.selector || ".shellIdentityButton")).toBeVisible()
        if (route.heading) await expect(page.getByRole("heading", { name: route.heading, exact: true }).first()).toBeVisible()
        if (route.id === "signup") {
          await page.getByLabel("Username", { exact: true }).focus()
          await page.keyboard.press("Tab")
          await expect(page.getByText("Choose a username.", { exact: true })).toBeVisible()
        }
        await expect(page.locator(".routeFallback, .sessionArrival")).toHaveCount(0)
        const shot = async (id) => {
          await page.evaluate(async () => {
            await document.fonts.ready
            await Promise.all([...document.images].filter(img => img.loading !== "lazy").map(img => img.decode().catch(() => {})))
            window.scrollTo(0, 0)
          })
          await page.waitForTimeout(350)
          await page.screenshot({ path: root + "/" + device + "/" + id + ".png", fullPage: true, animations: "disabled", caret: "hide" })
        }
        await shot(route.id)
        const scrollers = await page.evaluate(() => Array.from(document.querySelectorAll("body *"))
          .filter(el => el.clientHeight && el.scrollHeight > el.clientHeight + 2 && /scroll|auto/.test(getComputedStyle(el).overflowY))
          .map(el => [el.className, el.clientHeight, el.scrollHeight]))
        console.log(device, route.id, JSON.stringify(scrollers))
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
        if (route.id === "play") {
          await page.locator(".shellIdentityButton").click()
          await expect(page.locator(".shellIdentityPopover")).toBeVisible()
          await shot("player")
        }
        if (scrollers.length && route.id !== "play") {
          // Expand the scrolling region for a second capture. Keep the real viewport above.
          const expanded = await page.addStyleTag({content: `
            * { content-visibility: visible !important }
            .appShell { height:auto !important; min-height:100dvh }
            .appShell .mainContent { flex: none; overflow:visible; min-height:calc(100dvh - 64px) }
            .appShell .mobileDock { position:absolute !important; bottom:0 }
            .appShell { position:relative }
            .stickerCatalog, .armoryScene.armoryBoard { height:auto !important; overflow:visible !important }
            .appShell[data-scene=shop] .routeOutlet, .stickerShop { height:auto !important }
          `})
          await shot("full-" + route.id)
          await expanded.evaluate(el => el.remove())
        }
        if (route.id === "armory") {
          await page.locator(".armoryModTile:not(.isInstalled):not(.isLocked)").first().click()
          const trial = page.getByRole("button", { name: /Try .+ for 10s/ })
          if (device === "mobile") {
            const dock = await page.locator(".mobileDock").boundingBox()
            await expect.poll(async () => trial.evaluate(el => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(dock.y)
          }
          await shot("preview")
          await page.clock.install({ time: new Date("2026-07-12T16:00:00Z") })
          await page.clock.pauseAt(new Date("2026-07-12T16:00:01Z"))
          await trial.click()
          await expect(page.locator(".armoryRangeEyebrow")).toContainText("Not installed")
          for (const hits of [3, 12]) {
            await expect(page.locator(".armoryRangeCountdownValue")).toBeVisible()
            for (let tick = 0; tick < 5 && await page.locator(".armoryRangeCountdownValue").count(); tick++) {
              await page.clock.runFor(1000)
            }
            await page.clock.runFor(300)
            for (let i = 0; i < hits; i++) {
              const target = await page.locator(".arena .bigCircleButton").first().boundingBox()
              await page.mouse.click(target.x + target.width / 2, target.y + target.height / 2)
              await page.clock.runFor(580)
            }
            if (hits === 3) await shot("range")
            await page.clock.runFor(11000)
            await expect(page.getByRole("dialog", { name: "Range results" })).toBeVisible()
            if (hits === 3) await page.getByRole("button", { name: "Run it again" }).click()
          }
          await expect(page.getByText(/New session best/)).toBeVisible()
          await shot("range-results")
        }
      })
    }
  })
}
