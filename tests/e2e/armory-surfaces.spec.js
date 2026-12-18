import { expect, test } from "@playwright/test"
import { AUTHENTICATED_ROUTES, getOverflowReport, gotoRoute, installApiMocks } from "./fixtures.js"

const armory = AUTHENTICATED_ROUTES.find((route) => route.id === "armory")
const viewports = [
  { name: "phone", width: 390, height: 844 },
  { name: "desktop", width: 1920, height: 910 },
]

async function capture(page, testInfo, name) {
  await page.screenshot({ path: testInfo.outputPath(`${name}.png`), fullPage: true, animations: "disabled" })
}

async function expectNoHorizontalOverflow(page) {
  const report = await getOverflowReport(page)
  expect(report.scrollWidth, `document width at ${report.viewportWidth}px`).toBeLessThanOrEqual(report.viewportWidth + 1)
}

async function prepareSurfacesPage(page) {
  await installApiMocks(page)
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" })
  await page.addInitScript(() => {
    localStorage.setItem("clickaway.feedback-preferences.v1", JSON.stringify({
      masterVolume: 0.7,
      sfxVolume: 0.75,
      muted: true,
      reduceMotion: true,
      screenShake: false,
      flashes: false,
      haptics: false,
      feedbackIntensity: "standard",
    }))
  })
}

for (const viewport of viewports) {
  test(`Armory secondary surfaces work and fit on ${viewport.name}`, async ({ page }, testInfo) => {
    test.setTimeout(120_000)
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    await prepareSurfacesPage(page)
    await gotoRoute(page, armory)
    await expectNoHorizontalOverflow(page)
    await capture(page, testInfo, `${viewport.name}-01-armory`)

    // More menu, rename and mode selection.
    const menu = page.locator(".armoryMoreMenu")
    await menu.locator("summary").click()
    await expect(menu.getByRole("group", { name: "Game mode" })).toBeVisible()
    await menu.getByRole("button", { name: /^Rename / }).click()
    const nameInput = menu.getByRole("textbox", { name: "Loadout name" })
    await nameInput.fill("Surface Test")
    await nameInput.press("Enter")
    await expect(menu).toContainText("Rename Surface Test")
    await menu.getByRole("button", { name: "Ranked" }).click()
    await expect(menu.getByRole("button", { name: "Ranked" })).toHaveAttribute("aria-pressed", "true")
    await capture(page, testInfo, `${viewport.name}-02-more-menu`)

    // Spec sheet and its detail toggle.
    await menu.getByRole("button", { name: "Spec sheet" }).click()
    const spec = page.getByRole("dialog", { name: "Loadout spec sheet" })
    await expect(spec).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await capture(page, testInfo, `${viewport.name}-03-spec-sheet`)
    const details = spec.getByRole("button", { name: /details/i })
    if (await details.count()) {
      await details.click()
      await expect(spec).toContainText(/field|record|round/i)
    }
    await spec.getByRole("button", { name: "Close" }).click()
    await expect(spec).toHaveCount(0)

    // Bay comparison and mode matrix share one dialog with two functional tabs.
    await page.getByRole("button", { name: "Compare loadouts" }).click()
    const compare = page.getByRole("dialog", { name: "Compare bench" })
    await expect(compare).toBeVisible()
    await expect(compare.getByRole("tab", { name: "Loadout vs. Loadout" })).toHaveAttribute("aria-selected", "true")
    await capture(page, testInfo, `${viewport.name}-04-compare-builds`)
    await compare.getByRole("tab", { name: "Mode Matrix" }).click()
    await expect(compare.getByRole("tab", { name: "Mode Matrix" })).toHaveAttribute("aria-selected", "true")
    await expect(compare.getByRole("tabpanel")).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await capture(page, testInfo, `${viewport.name}-05-mode-matrix`)
    await compare.getByRole("button", { name: "Close" }).click()
    await expect(compare).toHaveCount(0)

    // Powerup editor, active key selection and install preview state.
    await page.getByRole("button", { name: "Edit", exact: false }).click()
    const powers = page.getByRole("dialog", { name: "Powers" })
    await expect(powers).toBeVisible()
    await powers.getByRole("tablist", { name: "Power keys" }).getByRole("tab").nth(1).click()
    await expect(powers).toContainText("Editing key 2")
    await expectNoHorizontalOverflow(page)
    await capture(page, testInfo, `${viewport.name}-06-powerup-editor`)
    await powers.press("Escape")
    await expect(powers).toHaveCount(0)

    // Unlock collection has category tabs and a close action.
    await page.locator(".armoryBoardUtilities").getByRole("button", { name: "Unlocks", exact: true }).click()
    const unlocks = page.getByRole("dialog", { name: "Unlock wall" })
    await expect(unlocks).toBeVisible()
    await expect(unlocks.getByRole("tablist", { name: "Part categories" })).toBeVisible()
    await capture(page, testInfo, `${viewport.name}-07-unlock-wall`)
    const categoryTabs = unlocks.getByRole("tab")
    if (await categoryTabs.count() > 1) {
      await categoryTabs.nth(1).click()
      await expect(categoryTabs.nth(1)).toHaveAttribute("aria-selected", "true")
    }
    await expectNoHorizontalOverflow(page)
    await unlocks.getByRole("button", { name: "Close" }).click()
    await expect(unlocks).toHaveCount(0)

    // Reset confirmation supports both cancel and confirm, and reset persists through the UI.
    await menu.locator("summary").click()
    await menu.getByRole("button", { name: "Reset to starter loadout" }).click()
    await expect(menu).toContainText(/Restore .* to its starting parts and name/)
    await capture(page, testInfo, `${viewport.name}-08-reset-confirmation`)
    await menu.getByRole("button", { name: "Keep loadout" }).click()
    await expect(menu.getByRole("button", { name: "Reset to starter loadout" })).toBeVisible()
    await menu.getByRole("button", { name: "Reset to starter loadout" }).click()
    await menu.getByRole("button", { name: "Confirm reset" }).click()
    await expect(menu).toContainText(/Rename Loadout 1/)

    // The test range can start, report results, replay and exit.
    await page.getByRole("button", { name: "Start test run" }).click()
    const range = page.getByRole("group", { name: "Test range" })
    await expect(range).toBeVisible()
    await expect(range.getByRole("button", { name: /exit/i })).toBeVisible()
    await capture(page, testInfo, `${viewport.name}-09-test-range`)
    const results = page.getByRole("dialog", { name: "Range results" })
    await expect(results).toBeVisible({ timeout: 20_000 })
    await expect(results.getByRole("table", { name: "Latest run versus previous run" })).toBeVisible()
    await capture(page, testInfo, `${viewport.name}-10-range-results`)
    await results.getByRole("button", { name: "Run it again" }).click()
    await expect(range).toBeVisible()
    await range.getByRole("button", { name: /exit/i }).click()
    await expect(range).toHaveCount(0)

    // Manual walkthrough can advance, return and dismiss.
    await menu.locator("summary").click()
    await menu.getByRole("button", { name: "Restart walkthrough" }).click()
    const walkthrough = page.locator(".armoryWalkthroughOverlay")
    await expect(walkthrough).toBeVisible()
    await capture(page, testInfo, `${viewport.name}-11-walkthrough`)
    const next = walkthrough.getByRole("button", { name: /start walkthrough|continue/i }).first()
    if (await next.count()) await next.click()
    await walkthrough.getByRole("button", { name: /skip|close/i }).click()
    await expectNoHorizontalOverflow(page)

    // Keep the build bay selector reachable and verify it switches active build.
    const bays = page.getByRole("group", { name: "Saved loadouts" })
    const bayButtons = bays.getByRole("button")
    await bayButtons.nth(1).click()
    await expect(bayButtons.nth(1)).toHaveAttribute("aria-pressed", "true")
    await capture(page, testInfo, `${viewport.name}-12-second-build`)
  })
}
