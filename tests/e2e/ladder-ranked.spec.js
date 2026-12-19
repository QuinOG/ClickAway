import { expect, test } from "@playwright/test"
import { installApiMocks } from "./fixtures.js"

test("your own Ladder entry stays on the board and the rank crest stays visible", async ({ page }) => {
  await installApiMocks(page)
  await page.goto("/leaderboard")
  const crest = page.locator(".ladderMixRankCrest img")
  await expect(crest).toHaveAttribute("src", "/art/ranks/gold.png")
  await page.locator(".ladderPlate.isCurrentUser .ladderPlayerLabel").click()
  await expect(page).toHaveURL(/\/leaderboard$/)
  await page.getByRole("button", { name: "Compare with Kestrel", exact: true }).click()
  await expect(page.getByRole("button", { name: /ghost duel vs Kestrel/i })).toBeVisible()
  await expect(crest).toBeVisible()
  await page.locator(".ladderPlate.isCurrentUser .ladderPlayerLabel").click()
  await expect(page).toHaveURL(/\/leaderboard$/)
  await expect(page.getByRole("button", { name: /ghost duel vs Kestrel/i })).toHaveCount(0)
  await expect(page.getByRole("button", { name: /Play ranked/i })).toBeVisible()
  await page.getByRole("button", { name: "Compare with Kestrel", exact: true }).click()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("button", { name: "Compare with Kestrel", exact: true })).toBeFocused()
})

test("Play ranked from Ladder opens the arena with Ranked selected", async ({ page }) => {
  await installApiMocks(page)
  await page.addInitScript(() => localStorage.setItem("clickaway.selected-mode", "easy"))
  await page.goto("/leaderboard")
  await page.getByText(/^play ranked/i).first().click()
  await expect(page).toHaveURL(/\/game(?:[?#]|$)/)
  await expect(page.getByRole("button", { name: "Select Ranked" })).toHaveAttribute("aria-pressed", "true")
})
