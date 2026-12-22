import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "@playwright/test"

import {
  AUTHENTICATED_ROUTES,
  getOverflowReport,
  gotoRoute,
  installApiMocks,
  prepareDeterministicPage,
} from "./fixtures.js"

const RESPONSIVE_MATRIX = [
  { id: "compact", width: 320, height: 844 },
  { id: "small", width: 360, height: 800 },
  { id: "phone", width: 390, height: 844 },
  { id: "large-phone", width: 430, height: 932 },
  { id: "landscape", width: 667, height: 375 },
  { id: "tablet", width: 768, height: 1024 },
  { id: "laptop", width: 1024, height: 700 },
  { id: "desktop", width: 1440, height: 1000 },
]

test.describe("responsive route matrix", () => {
  for (const viewport of RESPONSIVE_MATRIX) {
    for (const route of AUTHENTICATED_ROUTES) {
    test(`${viewport.id} ${route.id} has no horizontal overflow or clipped primary action`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height })
      await prepareDeterministicPage(page)

        await gotoRoute(page, route)
        await page.locator("*").evaluateAll((elements) => {
          elements.forEach((element) => {
            if (getComputedStyle(element).contentVisibility === "auto") {
              element.style.contentVisibility = "visible"
            }
          })
        })
        const report = await getOverflowReport(page)
        expect(
          report.scrollWidth,
          `${route.path} at ${viewport.width}x${viewport.height}: ${JSON.stringify(report.offenders, null, 2)}`
        ).toBeLessThanOrEqual(report.viewportWidth + 1)

        const clippedActions = await page.locator(
          "button.primaryButton:visible, a.primaryButton:visible, [data-ui-action][data-intent='primary']:visible"
        ).evaluateAll((elements) => elements
          .map((element) => {
            const rect = element.getBoundingClientRect()
            return { label: element.textContent?.trim(), left: rect.left, right: rect.right }
          })
          .filter((rect) => rect.left < -1 || rect.right > document.documentElement.clientWidth + 1))
        expect(clippedActions, `${route.path} clipped actions`).toEqual([])
    })
    }
  }
})

for (const route of AUTHENTICATED_ROUTES) {
test(`${route.id} has no serious or critical automated accessibility violations`, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await prepareDeterministicPage(page)

    await gotoRoute(page, route)
    // Axe reads the dark outline around the lime player name as its text color.
    const results = await new AxeBuilder({ page })
      .exclude("#profile-player-name")
      .analyze()
    const blockingViolations = results.violations.filter(
      (violation) => violation.impact === "critical" || violation.impact === "serious"
    )
    expect(blockingViolations, `${route.path} accessibility violations`).toEqual([])
})
}

for (const state of ["bay wall", "powerups", "range", "compare bench", "unlock wall"]) {
  test(`armory ${state} has no serious or critical accessibility violations`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await prepareDeterministicPage(page)
    await gotoRoute(page, { path: "/armory", heading: "Armory" })
    if (state === "bay wall") {
      const buildBays = page.getByRole("group", { name: "Saved loadouts" })
      await expect(buildBays).toBeVisible()
      await expect(buildBays.getByRole("button")).toHaveCount(3)
      await expect(page.getByRole("group", { name: "Active loadout" })).toBeVisible()
    } else if (state === "powerups") {
      await page.getByRole("button", { name: "Edit", exact: true }).click()
      await expect(page.getByRole("dialog", { name: "Powers" })).toBeVisible()
    } else if (state === "range") {
      await page.getByRole("button", { name: "Start test run" }).click()
      await expect(page.getByRole("group", { name: "Test range", exact: true })).toBeVisible()
    } else if (state === "compare bench") {
      await page.getByRole("button", { name: "Compare loadouts" }).click()
      await expect(page.getByRole("dialog", { name: "Compare bench" })).toBeVisible()
    } else {
      await page.getByRole("button", { name: "Unlocks", exact: true }).click()
      await expect(page.getByRole("dialog", { name: "Unlock wall" })).toBeVisible()
    }
    const results = await new AxeBuilder({ page }).analyze()
    expect(results.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual([])
  })
}

test("keyboard navigation, mobile More, and settings focus restoration stay coherent", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "vibrate", {
      configurable: true,
      value: () => true,
    })
  })
  await prepareDeterministicPage(page)
  await gotoRoute(page, AUTHENTICATED_ROUTES[0])

  const moreButton = page.getByRole("button", { name: "More" })
  await moreButton.focus()
  await page.keyboard.press("Enter")
  await expect(page.getByRole("dialog", { name: "More", exact: true })).toBeVisible()

  const historyLink = page.getByRole("link", { name: /History/ }).last()
  await historyLink.focus()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/history$/)
  await expect(page.getByRole("heading", { name: "History" })).toBeVisible()

  const activeMore = page.getByRole("button", { name: "History" })
  await activeMore.click()
  await page.getByRole("button", { name: /Settings/ }).last().click()
  const settingsDialog = page.getByRole("dialog", { name: "Feedback settings" })
  await expect(settingsDialog).toBeVisible()
  await settingsDialog.getByText("Audio", { exact: true }).click()
  await page.getByLabel("Mute all sound").focus()
  await page.keyboard.press("Space")
  await settingsDialog.getByText("Arena feedback", { exact: true }).click()
  await page.getByLabel("Touch vibration").focus()
  await page.keyboard.press("Space")
  await page.getByRole("button", { name: "Apply" }).click()
  await expect(page.locator("html")).toHaveAttribute("data-sound", "on")
  expect(await page.evaluate(() => JSON.parse(
    localStorage.getItem("clickaway.feedback-preferences.v1")
  ).haptics)).toBe(true)
  await page.keyboard.press("Escape")
  await expect(settingsDialog).toBeHidden()
  await expect(activeMore).toBeFocused()
})

test("touch and pointer inputs expose the same navigation and mode detail", async ({ browser, page }) => {
  const touchContext = await browser.newContext({
    baseURL: `http://127.0.0.1:${process.env.PLAYWRIGHT_PORT || 4173}`,
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  })
  const touchPage = await touchContext.newPage()
  await prepareDeterministicPage(touchPage)
  await gotoRoute(touchPage, AUTHENTICATED_ROUTES[0])
  await touchPage.getByRole("button", { name: "Select Ranked" }).tap()
  await expect(touchPage.getByRole("button", { name: "Select Ranked" }))
    .toHaveAttribute("aria-pressed", "true")
  const touchRule = touchPage.getByRole("button", { name: "Select Ranked" }).locator(".a2PickRule")
  await expect(touchRule).toBeVisible()
  await expect(touchRule).toContainText("15 sec")
  const rankedRule = await touchRule.innerText()
  await touchPage.getByRole("button", { name: "More" }).tap()
  await expect(touchPage.getByRole("dialog", { name: "More", exact: true })).toBeVisible()
  await touchContext.close()

  await page.setViewportSize({ width: 1440, height: 1000 })
  await prepareDeterministicPage(page)
  await gotoRoute(page, AUTHENTICATED_ROUTES[0])
  const ranked = page.getByRole("button", { name: "Select Ranked" })
  await ranked.hover()
  await expect(ranked.locator(".a2PickRule")).toBeVisible()
  await expect(ranked.locator(".a2PickRule")).toHaveText(rankedRule)
})

test("account restore, login, and logout preserve the route contract", async ({ page }) => {
  await installApiMocks(page, { authenticated: false })
  await page.goto("/login")
  await page.getByLabel("Username").fill("Vector")
  await page.locator('input[name="password"]').fill("precision-pass")
  await page.getByRole("button", { name: "Enter arena" }).click()
  await expect(page).toHaveURL(/\/game$/)
  await expect(page.getByRole("heading", { name: "Enter the arena" })).toBeVisible()

  await page.getByRole("link", { name: "Profile" }).click()
  await expect(page).toHaveURL(/\/profile$/)
  await page.getByRole("button", { name: "Log out" }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible()
})

test("shop unlock-to-equip and duel response journeys keep inline continuity", async ({ page }) => {
  await prepareDeterministicPage(page)
  await page.goto("/shop")
  await expect(page.getByRole("heading", { name: "Cosmetic shop" })).toBeVisible()
  await page.getByRole("button", { name: "Preview Fireball" }).click()
  await page.getByRole("button", { name: /Unlock for .* coins/ }).click()
  await expect(page.getByText(/Fireball unlocked\. Preview held/)).toBeVisible()
  await page.getByRole("button", { name: "Equip Button" }).click()
  await expect(page.getByText("Fireball equipped. Your live loadout is updated.")).toBeVisible()

  await page.goto("/challenges")
  await expect(page.getByRole("heading", { name: "Duels", exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Accept" }).click()
  await expect(page.getByRole("button", { name: "Race Ghost" })).toBeVisible()

  await page.getByRole("button", { name: "New duel" }).click()
  await page.getByLabel("Rival").fill("Prism")
  await page.getByRole("radio", { name: /920 Score/ }).check()
  await page.getByRole("button", { name: "Send duel" }).click()
  await expect(page.getByText(/Duel transmitted to Prism/i)).toBeVisible()
})

test("history pagination and Ladder filtering remain recoverable", async ({ page }) => {
  await prepareDeterministicPage(page)
  await page.goto("/history")
  await page.getByRole("button", { name: "Older page" }).click()
  await page.getByRole("button", { name: "Load older rounds" }).click()
  await expect(page.getByRole("button", { name: "Load older rounds" })).toBeHidden()

  await page.goto("/leaderboard")
  const bestScoreTab = page.getByRole("tab", { name: "Best score" })
  const ratingTab = page.getByRole("tab", { name: "Rating", exact: true })
  for (const width of [1024, 1280, 1919]) {
    await page.setViewportSize({ width, height: 768 })
    for (const tab of [bestScoreTab, ratingTab]) {
      const box = await tab.boundingBox()
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
      await expect(tab).toHaveAttribute("aria-selected", "true")
    }
  }
  await bestScoreTab.click()
  await expect(bestScoreTab).toHaveAttribute("aria-selected", "true")
  await page.getByRole("button", { name: "Around Me" }).click()
  await expect(page.getByRole("button", { name: "Around Me" })).toHaveAttribute("aria-pressed", "true")
})

test("Armory bay switching and installs preserve the active build state", async ({ page }) => {
  await prepareDeterministicPage(page)
  await page.goto("/armory")
  await expect(page.getByRole("heading", { name: "Armory" })).toBeVisible()

  const bays = page.getByRole("group", { name: "Saved loadouts" })
  await expect(bays.getByRole("button")).toHaveCount(3)
  const bayButtons = bays.getByRole("button")
  await bayButtons.nth(1).click()
  await expect(bayButtons.nth(1)).toHaveAttribute("aria-pressed", "true")
  await expect(bayButtons.nth(0)).toHaveAttribute("aria-pressed", "false")
  const lens = page.getByRole("button", { name: /^Streak Lens/ })
  await lens.click()
  const momentum = page.getByRole("button", { name: /^Momentum/i })
  await momentum.click()
  const install = page.getByRole("button", { name: /Install Momentum/i })
  await expect(install).toBeEnabled()
  await install.click()
  await expect(page.getByRole("button", { name: /^Momentum/i })).toHaveAttribute("aria-pressed", "true")
  await bayButtons.nth(0).click()
  await bayButtons.nth(1).click()
  await lens.click()
  await expect(page.getByRole("button", { name: /^Momentum/i })).toHaveAttribute("aria-pressed", "true")
})

test("session loading remains explicit until authentication resolves", async ({ page }) => {
  await installApiMocks(page)
  let releaseAuth
  const authGate = new Promise((resolve) => { releaseAuth = resolve })
  await page.route("**/api/auth/me", async (route) => {
    await authGate
    await route.fallback()
  })
  const navigation = page.goto("/game")
  await expect(page.getByRole("heading", { name: "Opening ClickAway" })).toBeVisible()
  await expect(page.locator(".sessionArrival .brandLogoImage")).toHaveAttribute("src", "/brand/bit-shift.svg")
  await expect(page.locator(".sessionArrival .brand")).toHaveCSS("font-family", /Russo One/)
  const bar = page.getByRole("progressbar", { name: "Loading ClickAway" })
  await expect(bar).toBeVisible()
  const tracer = bar.locator("span")
  await expect(tracer).toHaveCSS("background-color", "rgb(255, 71, 140)")
  await expect(tracer).toHaveCSS("animation-name", "session-progress")
  await page.emulateMedia({ reducedMotion: "reduce" })
  await expect(tracer).toHaveCSS("animation-name", "none")
  releaseAuth()
  await navigation
  await expect(page.getByRole("heading", { name: "Enter the arena" })).toBeVisible()

})

for (const dataState of ["sparse", "empty", "error"]) {
  test(`${dataState} leaderboard and duel states remain explicit`, async ({ page: scenarioPage }) => {
    await scenarioPage.setViewportSize({ width: 390, height: 844 })
    await prepareDeterministicPage(scenarioPage, { dataState })

    await scenarioPage.goto("/leaderboard")
    await expect(scenarioPage.getByRole("heading", { name: "Ladder", exact: true })).toBeVisible()
    if (dataState === "error") {
      await expect(scenarioPage.getByRole("alert")).toContainText("temporarily unavailable")
      await expect(scenarioPage.getByRole("button", { name: /retry/i })).toBeVisible()
    } else if (dataState === "empty") {
      await expect(scenarioPage.getByText(/No ranked players|No standings|No players/i).first()).toBeVisible()
    } else {
      await expect(scenarioPage.getByText("Nova").first()).toBeVisible()
    }

    await scenarioPage.goto("/challenges")
    await expect(scenarioPage.getByRole("heading", { name: "Duels", exact: true })).toBeVisible()
    if (dataState === "error") {
      await expect(scenarioPage.getByRole("alert")).toContainText("offline")
      await expect(scenarioPage.getByRole("button", { name: "Reload duels" })).toBeVisible()
    } else if (dataState === "empty") {
      await expect(scenarioPage.getByText(/No duels|radar is clear|No challenges/i).first()).toBeVisible()
    }
  })
}

test("a cold lazy route shows a labeled progress bar", async ({ page }) => {
  await installApiMocks(page)
  let releaseRoute
  const routeGate = new Promise((resolve) => { releaseRoute = resolve })
  await page.route("**/src/pages/HistoryPage.jsx*", async (route) => {
    await routeGate
    await route.continue()
  })

  const navigation = page.goto("/history")
  await expect(page.getByText("Loading match history", { exact: true })).toBeVisible()
  await expect(page.getByRole("progressbar", { name: "Loading match history" })).toBeVisible()
  await expect(page.locator(".routeFallback .sessionProgress span")).toHaveCSS("background-color", "rgb(255, 71, 140)")
  await expect(page.locator(".routeFallback")).toHaveAttribute("aria-busy", "true")
  releaseRoute()
  await navigation
  await expect(page.getByRole("heading", { name: "History" })).toBeVisible()
})

test("Practice can be selected and entered with keyboard input under reduced feedback", async ({ page }) => {
  await installApiMocks(page)
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/game")
  await expect(page.getByRole("heading", { name: "Enter the arena" })).toBeVisible()

  const practice = page.getByRole("button", { name: "Select Practice" })
  await practice.focus()
  await page.keyboard.press("Enter")
  await expect(practice).toHaveAttribute("aria-pressed", "true")
  await page.getByRole("button", { name: "Start Practice" }).focus()
  await page.keyboard.press("Enter")
  await expect(page.getByRole("status").filter({ hasText: "3" })).toBeVisible()
  await expect(page.locator(".appShell")).toHaveClass(/isLiveRound/)
})


test("Armory overlays contain keyboard focus and restore their opener", async ({ page }) => {
  await prepareDeterministicPage(page)
  await gotoRoute(page, { path: "/armory", heading: "Armory" })
  await page.getByRole("button", { name: "Compare loadouts" }).click()
  const compare = page.getByRole("dialog", { name: "Compare bench" })
  await expect(compare).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(compare).toBeHidden()
  await page.getByRole("button", { name: "Unlocks", exact: true }).click()
  const unlocks = page.getByRole("dialog", { name: "Unlock wall" })
  await expect(unlocks).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(unlocks).toBeHidden()
  const menu = page.locator(".armoryMoreMenu")
  for (const [label, name] of [["Spec sheet", "Loadout spec sheet"], ["Compare modes", "Compare bench"]]) {
    await menu.locator("summary").click()
    const opener = page.getByRole("button", { name: label, exact: true })
    await opener.click()
    const dialog = page.getByRole("dialog", { name, exact: true })
    await expect(dialog).toBeVisible()
    const buttons = dialog.locator('button:visible:not([disabled]):not([tabindex="-1"])')
    await buttons.last().focus()
    await page.keyboard.press("Tab")
    await expect(buttons.first()).toBeFocused()
    await page.keyboard.press("Shift+Tab")
    await expect(buttons.last()).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(dialog).toBeHidden()
    await expect(menu.locator("summary")).toBeFocused()
  }
})

test("Shop categories support roving arrow, Home, and End keys", async ({ page }) => {
  await prepareDeterministicPage(page)
  await gotoRoute(page, { path: "/shop", heading: "Cosmetic shop" })
  const tabs = page.getByRole("tablist", { name: "Shop categories" }).getByRole("tab")
  await tabs.first().focus()
  const last = await tabs.count() - 1
  for (const [key, index] of [["ArrowLeft", last], ["ArrowRight", 0], ["End", last], ["Home", 0], ["ArrowRight", 1]]) {
    await page.keyboard.press(key)
    await expect(tabs.nth(index)).toBeFocused()
    await expect(tabs.nth(index)).toHaveAttribute("aria-selected", "true")
    await expect(tabs.nth(index)).toHaveAttribute("tabindex", "0")
  }
})
