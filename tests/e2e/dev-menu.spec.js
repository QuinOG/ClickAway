import { expect, test } from "@playwright/test"
import { installApiMocks, sessionFixture } from "./fixtures.js"

async function signIn(page, role) {
  await installApiMocks(page)
  await page.route("**/auth/me", route => route.fulfill({
    json: { ...sessionFixture, user: { ...sessionFixture.user, username: "admin", role } },
  }))
}

test("a username alone cannot open the dev menu", async ({ page }) => {
  await signIn(page, "player")
  await page.goto("/dev")
  await expect(page).toHaveURL(/\/game$/)
  await page.locator('[aria-controls^="shell-player"]').click()
  await expect(page.getByRole("link", { name: "Open full profile" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Dev menu" })).toHaveCount(0)
})

for (const width of [1440, 320]) {
  test("admin can replay previews without saving player progress at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await signIn(page, "admin")
    await page.goto("/profile")
    await page.locator('[aria-controls^="shell-player"]').click()
    const writes = []
    page.on("request", request => {
      if (!["GET", "HEAD", "OPTIONS"].includes(request.method())) writes.push(request.url())
    })
    await page.getByRole("link", { name: "Dev menu" }).click()
    const stage = page.locator(".devStage")
    const select = name => page.locator(".devPage nav").getByText(name, { exact: true }).click()
    await expect(stage.locator(".rankEndpoints .rankCrestArt")).toHaveCount(2)
    await page.getByRole("checkbox", { name: "Reduced motion" }).check()
    await page.getByRole("button", { name: "Replay scene" }).click()
    await expect(stage.getByRole("heading", { name: "Rank up!" })).toBeVisible()
    for (const scene of ["Results", "Rewards", "Countdown", "Arena", "Achievements", "Armory", "Loading", "Sound"]) {
      await select(scene)
      await expect(stage).toHaveAttribute("data-scene", scene)
      await expect(stage.locator(":scope > *").first()).toBeVisible()
      expect(await stage.evaluate(node => node.scrollWidth - node.clientWidth), scene).toBeLessThanOrEqual(1)
      if (scene === "Results") {
        await page.getByLabel("Result", { exact: true }).selectOption("Duel win")
        await expect(stage).toContainText("You won!")
        await expect(stage.locator(".hsrAchievements")).toContainText("unlocked")
      }
      if (scene === "Arena") {
        await stage.locator(".bigCircleButton").click()
        await expect(stage.locator(".arenaReadout")).toContainText("Perfect")
        await expect(stage.locator(".arenaImpact.bullseye")).toHaveCount(1)
      }
      if (scene === "Armory") await stage.getByRole("button", { name: "Next part" }).click()
    }
    await stage.getByRole("button", { name: /^perfect$/i }).click()
    await expect(stage.getByRole("status")).toHaveText("perfect")
    await page.getByLabel("Inspect page animations").check()
    await page.getByRole("link", { name: /^Play$/i }).first().click()
    const inspector = page.getByLabel("CSS animation inspector")
    await inspector.getByRole("button", { name: "Pause" }).click()
    await expect(inspector.getByRole("button", { name: "Resume" })).toBeVisible()
    await inspector.getByRole("button", { name: "Close" }).click()
    await expect(inspector).toHaveCount(0)
    expect(writes).toEqual([])
  })
}
