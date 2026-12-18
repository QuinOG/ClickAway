// History's live score trend must fit the available width on phones and desktops.
import { expect, test } from "@playwright/test"
import { AUTHENTICATED_ROUTES, gotoRoute, installApiMocks } from "./fixtures.js"

const history = AUTHENTICATED_ROUTES.find((route) => route.id === "history")

for (const [width, height] of [[320, 740], [390, 844], [768, 1024], [1024, 768], [1440, 900]]) {
  test(`History chart is readable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await installApiMocks(page)
    await gotoRoute(page, history)

    await page.getByRole("button", { name: "Trends", exact: true }).click()
    const chart = page.locator(".historyHub-chart")
    await expect(chart).toBeVisible()
    const report = await chart.evaluate((element) => {
      const bounds = element.getBoundingClientRect()
      const box = (el) => el.getBoundingClientRect()
      const labels = [...element.querySelectorAll("h2, header span, button span, small")].map(box).filter(rect => rect.width)
      const overlaps = labels.some((a, i) => labels.slice(i + 1).some((b) =>
        a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom))
      const line = element.querySelector("polyline")
      const matrix = line.getScreenCTM()
      const dots = [...element.querySelectorAll(".historyHub-point i")].map(box)
      const gaps = dots.map((rect, i) => {
        const point = line.points.getItem(i).matrixTransform(matrix)
        return Math.hypot(point.x - rect.left - rect.width / 2, point.y - rect.top - rect.height / 2)
      })
      return {
        overlaps,
        lineGap: Math.max(...gaps),
        outside: labels.some(rect => rect.left < bounds.left - 1 || rect.right > bounds.right + 1),
        overflow: document.documentElement.scrollWidth > innerWidth,
      }
    })
    expect(report.overlaps).toBe(false)
    expect(report.outside).toBe(false)
    expect(report.overflow).toBe(false)
    expect(report.lineGap).toBeLessThanOrEqual(2)
    await chart.locator(".historyHub-point").first().click()
    await expect(page.locator(".historyHub-score")).toHaveText("591")
    await page.getByRole("button", { name: "View round" }).click()
    await expect(page.locator(".historyHub-row[aria-pressed=true] .historyHub-rowScore")).toHaveText("591")
  })
}

test("History pages through the log and filters both views", async ({ page }) => {
  await installApiMocks(page)
  await gotoRoute(page, history)
  await expect(page.locator(".historyHub-row")).toHaveCount(6)
  await page.getByRole("button", { name: "Older page" }).click()
  await expect(page.locator(".historyHub-row")).toHaveCount(2)
  await expect(page.locator(".historyHub-score")).toHaveText("638")
  await page.getByRole("button", { name: "Newer page" }).click()
  await page.getByRole("button", { name: "Ranked", exact: true }).click()
  await expect(page.locator(".historyHub-row")).toHaveCount(3)
  await page.locator(".historyHub-row").nth(1).click()
  await page.getByRole("button", { name: "Trends", exact: true }).click()
  await expect(page.locator(".historyHub-point")).toHaveCount(3)
  await expect(page.locator(".historyHub-score")).toHaveText("779")
  await expect(page.locator(".historyHub-point[aria-pressed=true] span")).toHaveText("779")
})

test("Play opens the lobby with the selected round's mode", async ({ page }) => {
  await installApiMocks(page)
  await gotoRoute(page, history)
  await page.getByRole("button", { name: "Practice", exact: true }).click()
  await expect(page.getByText("No rewards")).toBeVisible()
  await page.getByRole("button", { name: "Play Practice" }).click()
  await expect(page).toHaveURL(/\/game$/)
  await expect(page.getByRole("button", { name: "Select Practice" })).toHaveAttribute("aria-pressed", "true")
})
