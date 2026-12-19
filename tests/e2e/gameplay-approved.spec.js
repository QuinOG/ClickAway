import { expect, test } from "@playwright/test"
import { installApiMocks } from "./fixtures.js"

async function startMode(page, mode) {
  await installApiMocks(page)
  await page.goto("/game")
  await page.getByRole("button", { name: `Select ${mode}` }).click()
  await page.getByRole("button", { name: `Start ${mode}` }).click()
  await expect(page.locator(".appShell")).toHaveClass(/isLiveRound/)
  await expect(page.locator(".clubhouseClock")).toBeVisible()
  await expect(page.locator(".roundEntranceOverlay")).toHaveCount(0)
  await expect(page.locator(".arena .bigCircleButton").first()).toBeEnabled()
}

test("Casual gameplay shows its clock, score, and power buttons", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await startMode(page, "Casual")

  await expect(page.locator(".clubhouseClock")).toContainText(/\d/)
  await expect(page.locator(".hudScoreAnchor")).toBeVisible()
  await expect(page.locator(".hudScoreAnchor")).toContainText("0")
  await expect(page.locator(".gameStatusRow")).toBeVisible()
  await expect(page.locator(".arcadePower")).toHaveCount(3)
  await expect(page.locator(".arcadePower").first()).toBeVisible()
  await expect(page.locator(".arcadePower").last()).toBeVisible()
  const time = page.locator(".arcadePower.power-time_boost")
  for (let hit = 0; hit < 5; hit++) {
    // The engine ignores clicks within 80 ms of the last hit.
    await page.locator(".arena .bigCircleButton").first().click({ delay: 110 })
  }
  await expect(time).toBeEnabled()
  await expect(time).toContainText("Ready")
  await page.keyboard.press("1")
  await expect(time).toBeDisabled()
  for (let hit = 5; hit < 8; hit++) {
    await page.locator(".arena .bigCircleButton").first().click({ delay: 110 })
  }
  const grow = page.locator(".arcadePower.power-size_boost")
  await grow.click()
  await expect(grow).toBeDisabled()
})

test("Ranked uses the round clock and updates the score on a hit", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await startMode(page, "Ranked")
  await expect(page.locator(".clubhouseMode")).toHaveText("Ranked")
  await page.locator(".arena .bigCircleButton").first().click()
  const impact = page.locator(".arena > .arenaImpact")
  await expect(impact).toHaveCSS("animation-name", "arenaImpactPop")
  await expect(impact).toHaveCSS("pointer-events", "none")
  await expect(page.locator(".scoreNumber")).not.toHaveText("0")
  await expect(page.locator(".hudStreakValue")).toHaveText("1")
})

test("a nearby touch retargeted to the button counts as a replayable miss", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await startMode(page, "Ranked")
  const target = page.locator(".arena .bigCircleButton").first()
  const box = await target.boundingBox()
  await target.dispatchEvent("pointerdown", {
    clientX: box.x + box.width + 6, clientY: box.y + box.height / 2,
    pointerType: "touch", button: 0, isPrimary: true,
  })
  await expect(page.locator(".arenaReadout")).toContainText("Miss")
  await expect(page.locator(".scoreNumber")).toHaveText("0")
  expect(await target.boundingBox()).toEqual(box)
})

for (const viewport of [
  { name: "small phone", width: 320, height: 640 },
  { name: "landscape phone", width: 844, height: 390 },
  { name: "phone", width: 390, height: 844 },
  { name: "desktop", width: 1440, height: 900 },
]) {
  test(`Casual gameplay HUD fits the ${viewport.name} viewport`, async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      reducedMotion: "reduce",
    })
    const page = await context.newPage()
    await startMode(page, "Casual")
    await expect(page.locator(".hudScoreAnchor")).toBeVisible()
    await expect(page.locator(".arcadePower").first()).toBeVisible()

    const fit = await page.evaluate(() => {
      const selectors = [".clubhouseClock", ".hudScoreAnchor", ".gameStatusRow", ".arcadePower"]
      const boxes = selectors.flatMap((selector) =>
        [...document.querySelectorAll(selector)].map((element) => {
          const rect = element.getBoundingClientRect()
          return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }
        }),
      )
      return {
        clippedLabels: [...document.querySelectorAll(".arcadePowerLabel")]
          .filter(label => label.scrollWidth > label.clientWidth + 1)
          .map(label => label.textContent),
        pageWidth: document.documentElement.scrollWidth,
        boxes,
      }
    })

    expect(fit.pageWidth).toBeLessThanOrEqual(viewport.width)
    expect(fit.clippedLabels).toEqual([])
    expect(fit.boxes.length).toBeGreaterThan(0)
    for (const box of fit.boxes) {
      expect(box.left).toBeGreaterThanOrEqual(0)
      expect(box.right).toBeLessThanOrEqual(viewport.width)
      expect(box.top).toBeGreaterThanOrEqual(0)
      expect(box.bottom).toBeLessThanOrEqual(viewport.height)
    }
    await context.close()
  })
}

test("Practice can be ended from the gameplay HUD", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await startMode(page, "Practice")

  await expect(page.locator(".clubhouseClock")).toBeVisible()
  await expect(page.locator(".clubhouseClock")).toContainText("∞")
  await expect(page.locator(".arcadePower.power-time_boost")).toContainText("No timer")
  await page.getByRole("button", { name: "End Practice" }).click()
  await expect(page.getByRole("heading", { name: "Round Complete" })).toBeVisible()
  await expect(page.locator(".appShell")).not.toHaveClass(/isLiveRound/)
})
