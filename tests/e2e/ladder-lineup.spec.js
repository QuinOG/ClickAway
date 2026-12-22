import { expect, test } from "@playwright/test"
import { installApiMocks } from "./fixtures.js"

test("Lineup keeps the chosen pilot across boards and opens their replay picker", async ({ page }) => {
  await installApiMocks(page)
  await page.goto("/leaderboard")
  const lineup = page.getByRole("region", { name: "Pilot face-off" })
  await lineup.getByRole("button", { name: "Face Orbit" }).click()
  await lineup.getByRole("button", { name: /Rank by Accuracy/ }).click()
  await expect(page.getByRole("tab", { name: "Accuracy" })).toHaveAttribute("aria-selected", "true")
  await lineup.getByRole("button", { name: "Duel Orbit" }).click()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await lineup.getByRole("button", { name: "Duel Orbit" }).click()
  await page.getByRole("link", { name: "Pick a replay" }).click()
  await expect(page).toHaveURL(/challenges\?rival=Orbit/)
})

test("Lineup supports the keyboard and excludes self duels", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await installApiMocks(page)
  await page.goto("/leaderboard")
  const strip = page.getByRole("group", { name: /Browse pilots/ })
  await strip.press("ArrowRight")
  await expect(page.getByRole("button", { name: "Face Vector" })).toHaveAttribute("aria-pressed", "true")
  await expect(page.getByRole("button", { name: "Duel Vector" })).toHaveCount(0)
  await strip.press("Home")
  await expect(page.getByRole("button", { name: "Duel Nova" })).toBeVisible()
})
