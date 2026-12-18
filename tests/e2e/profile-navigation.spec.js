import { expect, test } from "@playwright/test"
import { AUTHENTICATED_ROUTES, gotoRoute, prepareDeterministicPage } from "./fixtures.js"

test("profile opens settings, match history, armory and the portrait shelf", async ({ page }) => {
  await prepareDeterministicPage(page)
  const profile = AUTHENTICATED_ROUTES.find(route => route.id === "profile")
  await gotoRoute(page, profile)
  const main = page.getByRole("main")
  const settings = main.getByRole("button", { name: /settings/i })
  await settings.click()
  const dialog = page.getByRole("dialog", { name: "Feedback settings" })
  await expect(dialog).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  await expect(settings).toBeFocused()

  for (const [label, path] of [[/match history/i, "/history"], [/armory/i, "/armory"]]) {
    await main.getByText(label).first().click()
    await expect(page).toHaveURL(url => url.pathname === path)
    await page.goBack()
    await expect(page).toHaveURL(url => url.pathname === profile.path)
  }

  await main.getByText(/change portrait/i).click()
  await expect(page.getByRole("tab", { name: /^Portraits/ })).toHaveAttribute("aria-selected", "true")
  await page.getByRole("link", { name: /Back to Profile/i }).click()
  await expect(main.getByRole("heading", { name: "Vector", exact: true })).toBeVisible()
})

test("scrolling through Profile does not skip the top of History on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await prepareDeterministicPage(page)
  await gotoRoute(page, AUTHENTICATED_ROUTES.find(route => route.id === "profile"))
  const main = page.getByRole("main")
  await main.getByText(/match history/i).first().click()
  await expect(main.getByRole("heading", { name: "History", exact: true })).toBeInViewport()
  await expect(main).toHaveJSProperty("scrollTop", 0)
})
