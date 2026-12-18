import { expect, test } from "@playwright/test"
import { AUTHENTICATED_ROUTES, gotoRoute, prepareDeterministicPage } from "./fixtures.js"

const help = AUTHENTICATED_ROUTES.find(route => route.id === "help")

for (const [width, height] of [[320, 640], [390, 844], [1366, 768]]) {
  test.describe(`Field Guide at ${width}px`, () => {
    test.use({ viewport: { width, height }, hasTouch: width < 600 })

    test("practice scores the inner third and keeps hits local", async ({ page }) => {
      const rounds = []
      page.on("request", request => {
        if (/\/round\//.test(request.url())) rounds.push(request.url())
      })
      await prepareDeterministicPage(page)
      await gotoRoute(page, help)
      const target = page.getByRole("button", { name: /practice target/i })
      await expect(target).toBeInViewport({ ratio: 1 })
      const box = await target.boundingBox()
      const hit = fraction => {
        const position = { x: box.width * fraction, y: box.height / 2 }
        return width < 600 ? target.tap({ position }) : target.click({ position })
      }

      await hit(0.72)
      await expect(page.getByTestId("help-lesson-flash")).toHaveText("1× Outer ring")
      await hit(0.61)
      await expect(page.getByTestId("help-lesson-flash")).toHaveText("2× Bullseye!")
      await expect(page.getByText(/1\s*\/\s*3 bullseyes/i)).toBeVisible()
      await hit(0.5)
      await target.press("Enter")
      await expect(page.getByText(/3\s*\/\s*3 complete/i)).toBeVisible()
      await page.getByRole("button", { name: /build a combo/i }).click()
      await expect(page.getByRole("heading", { name: /build a combo/i })).toBeVisible()
      const progress = page.getByTestId("help-lesson-progress")
      await target.click()
      const comboTarget = await target.boundingBox()
      await page.mouse.click(comboTarget.x - 20, comboTarget.y + comboTarget.height / 2)
      await expect(progress).toHaveText("0 / 5 streak")
      for (let i = 0; i < 5; i++) await target.click()
      await expect(page.getByTestId("help-lesson-flash")).toHaveText("2× Combo!")
      await page.getByTestId("help-lesson-next").click()
      const power = page.getByTestId("help-power-key")
      await expect(power).toBeDisabled()
      for (let i = 0; i < 5; i++) await target.click()
      await expect(power).toBeEnabled()
      if (width < 600) await power.tap()
      else await page.keyboard.press("1")
      await expect(progress).toHaveText("Power fired!")
      await expect(page.getByTestId("help-lesson-readout")).toContainText("32s")
      await page.getByTestId("help-lesson-replay").click()
      await expect(progress).toHaveText("Charge 0 / 5")
      expect(rounds).toEqual([])
    })
  })
}

test("phone chapters fit and the guide opens the selected power in Armory", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await prepareDeterministicPage(page)
  await gotoRoute(page, help)
  for (const summary of await page.locator(".helpRulebook summary").all()) await summary.click()
  const clipped = await page.locator(".helpGroupTitle, .helpTopicGroup, .helpTableSection").evaluateAll(elements =>
    elements.filter(element => element.scrollWidth > element.clientWidth + 1 ||
      element.getBoundingClientRect().right > window.innerWidth).map(element => element.innerText.slice(0, 50)))
  expect(clipped).toEqual([])

  await page.getByRole("link", { name: "Preview Magnet Center in Armory" }).click()
  const editor = page.getByRole("dialog", { name: "Powers" })
  await expect(editor.locator('[data-highlighted="true"]')).toBeInViewport()
  await expect(editor.getByRole("button", { name: "Install Magnet Center" })).toBeVisible()
})

test("the topic index reaches the full gameplay rules and FAQ", async ({ page }) => {
  await prepareDeterministicPage(page)
  await gotoRoute(page, help)
  await page.getByText("Aim & powers", { exact: true }).first().click()
  await expect(page.locator("#core")).toBeInViewport()
  await page.locator("#core summary").first().click()
  await expect(page.getByRole("heading", { name: "Scoring and Combo" })).toBeVisible()
  await page.getByText("Quick answers", { exact: true }).first().click()
  await expect(page.locator("#faq")).toBeInViewport()
  await expect(page.locator("#faq .faqAnswer").first()).toBeVisible()
})
