import path from "node:path"
import { fileURLToPath } from "node:url"

import bcrypt from "bcryptjs"
import { expect, test } from "@playwright/test"
import { createServer as createViteServer } from "vite"

import { startTestServer } from "../integration/helpers/testServer.js"

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")

test.describe("Real browser-to-Express journey", () => {
  test.describe.configure({ timeout: 120_000 })

  let ctx
  let viteServer
  let appUrl

  test.beforeAll(async () => {
    test.setTimeout(120_000)
    ctx = await startTestServer()

    process.env.VITE_API_BASE_URL = "/api"
    viteServer = await createViteServer({
      root: repoRoot,
      configFile: path.join(repoRoot, "vite.config.js"),
      envDir: false,
      define: {
        "import.meta.env.VITE_API_BASE_URL": JSON.stringify("/api"),
      },
      logLevel: "error",
      server: {
        host: "127.0.0.1",
        port: 0,
        strictPort: false,
        proxy: {
          "/api": {
            target: ctx.baseUrl,
            changeOrigin: true,
          },
        },
      },
    })
    await viteServer.listen()
    const address = viteServer.httpServer.address()
    appUrl = `http://127.0.0.1:${address.port}`
  })

  test.afterAll(async () => {
    test.setTimeout(60_000)
    if (viteServer) {
      await viteServer.close()
    }
    if (ctx) {
      await ctx.close()
    }
  })

  for (const dropResponse of [false, true]) {
    test(`wide desktop round persists once after reload (drop confirmation: ${dropResponse})`, async ({ page }) => {
      const username = (dropResponse ? "lost_" : "wide_") + process.pid
      const password = "SyntheticPassword123!"
      const passwordHash = await bcrypt.hash(password, 4)
      const user = await ctx.db.createUser({ username, passwordHash, role: "player" })
      if (dropResponse) {
        await page.route("**/api/round/receipt", async (route) => {
          await expect(page.getByText("Checking your result. You can keep playing.")).toBeVisible()
          await route.continue()
        })
        await page.route("**/api/round/complete", async (route) => {
          const saved = await route.fetch()
          expect(saved.status()).toBe(200)
          await route.abort("failed")
        })
      }
      await page.setViewportSize({ width: 2560, height: 1440 })
      await page.emulateMedia({ reducedMotion: "reduce" })

      const pageErrors = []
      page.on("pageerror", (error) => pageErrors.push(error.message))

      // 1. Login with the synthetic account via the real Express /api/auth/login endpoint.
      await page.goto(`${appUrl}/login`)
      await page.getByLabel("Username", { exact: true }).fill(username)
      await page.getByLabel("Password", { exact: true }).fill(password)

      const loginResponsePromise = page.waitForResponse(
        (response) => response.url().endsWith("/api/auth/login") && response.request().method() === "POST",
      )
      await page.getByRole("button", { name: "Enter arena" }).click()
      const loginResponse = await loginResponsePromise
      expect(loginResponse.status()).toBe(200)
      const loginPayload = await loginResponse.json()
      expect(loginPayload.user?.username).toBe(username)

      await expect(page).toHaveURL(/\/game$/)
      const startButton = page.locator("button.a2Start")
      await expect(startButton).toBeVisible()

      // 2. Start the new player's first Casual round via the real Express /api/round/start endpoint.
      const startRoundPromise = page.waitForResponse(
        (response) => response.url().endsWith("/api/round/start") && response.request().method() === "POST",
        { timeout: 15_000 },
      )
      await startButton.click()
      const startRoundResponse = await startRoundPromise
      expect(startRoundResponse.status()).toBe(200)
      const startRoundPayload = await startRoundResponse.json()
      expect(startRoundPayload.roundToken).toBeTruthy()
      expect(startRoundPayload.seed).toBeTruthy()

      await expect(page.locator(".appShell")).toHaveClass(/isLiveRound/)
      await expect(page.locator(".roundEntranceOverlay")).toHaveCount(0)
      const target = page.locator(".arena .bigCircleButton").first()
      await expect(target).toBeEnabled()

      // 3. Land real target clicks spaced safely above MIN_CLICK_INTERVAL_MS (80 ms).
      const plannedHits = 5
      for (let hit = 0; hit < plannedHits; hit += 1) {
        await target.click({ delay: 120 })
      }
      const hudScoreText = await page.locator(".scoreNumber").innerText()
      const hudScore = Number(hudScoreText.replace(/,/g, ""))
      expect(hudScore).toBeGreaterThan(0)

      // 4. Let the 30-second Casual timer finish naturally and confirm Express validates and persists it.
      const completeRoundResponse = await page.waitForResponse(
        (response) => response.url().endsWith(dropResponse ? "/api/round/receipt" : "/api/round/complete") && response.request().method() === "POST",
        { timeout: 45_000 },
      )
      if (!dropResponse) expect(completeRoundResponse.request().postDataJSON().arenaWidth).toBe(2000)
      const completeRoundBody = await completeRoundResponse.json()
      expect(completeRoundResponse.status(), JSON.stringify(completeRoundBody)).toBe(200)
      const latestSavedRound = completeRoundBody.progress?.roundHistory?.[0]
      expect(latestSavedRound).toBeTruthy()
      expect(latestSavedRound.hits).toBe(plannedHits)
      expect(latestSavedRound.score).toBe(hudScore)
      expect(completeRoundBody.earnedCoins).toBeGreaterThan(0)
      expect(completeRoundBody.earnedXp).toBeGreaterThan(0)
      if (!dropResponse) expect(completeRoundBody.followUpError ?? null).toBeNull()

      await expect(page.getByRole("heading", { name: "Round Complete" })).toBeVisible()
      await expect(page.locator(".appShell")).not.toHaveClass(/isLiveRound/)

      // 5. Navigate to History, reload the page, and verify session + persisted round survive reload.
      await page.goto(`${appUrl}/history`)
      const authMeAfterReloadPromise = page.waitForResponse(
        (response) => response.url().endsWith("/api/auth/me") && response.request().method() === "GET",
        { timeout: 15_000 },
      )
      await page.reload()
      const authMeAfterReload = await authMeAfterReloadPromise
      expect(authMeAfterReload.status()).toBe(200)

      await expect(page).toHaveURL(/\/history$/)
      await expect(page.locator(".historyHub-score")).toHaveText(hudScore.toLocaleString())
      await expect(page.locator(".historyHub-modeName")).toHaveText("Casual")
      await expect(page.locator(".historyHub-range")).toContainText("1 of 1")

      // 6. Confirm the isolated temporary Postgres database holds the persisted progression, round, and replay.
      const [savedUser] = await ctx.sql(
        "SELECT coins, xp FROM users WHERE id = ?",
        [user.id],
      )
      expect(Number(savedUser.coins)).toBe(completeRoundBody.earnedCoins)
      expect(Number(savedUser.xp)).toBe(completeRoundBody.earnedXp)

      const savedRounds = await ctx.sql(
        "SELECT score, hits, mode FROM round_history WHERE user_id = ? ORDER BY id DESC",
        [user.id],
      )
      expect(savedRounds).toHaveLength(1)
      expect(Number(savedRounds[0].score)).toBe(hudScore)
      expect(Number(savedRounds[0].hits)).toBe(plannedHits)
      expect(savedRounds[0].mode).toBe("normal")

      const [{ replays }] = await ctx.sql(
        "SELECT count(*) AS replays FROM round_replays WHERE user_id = ?",
        [user.id],
      )
      expect(Number(replays)).toBe(1)
      const picker = await page.request.get(`${appUrl}/api/replays`)
      expect((await picker.json()).replays[0]?.score).toBe(hudScore)
      expect(pageErrors).toEqual([])
    })
  }
})
