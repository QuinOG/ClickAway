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

  for (const width of [320, 1440]) {
    test(`signup rejects weak passwords and profile preview logs out at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 320 ? 700 : 900 })
      await page.goto(`${appUrl}/signup`)
      await expect(page.locator(".authStubBrand .brandLogoImage")).toBeInViewport({ ratio: 1 })
      await expect(page.locator(".authStubBrand .brand")).toBeInViewport({ ratio: 1 })
      const guidance = page.getByText(/Use at least 8 characters and a symbol/)
      await expect(guidance).toBeVisible()
      expect((await guidance.boundingBox()).width).toBeGreaterThan(100)
      await page.getByLabel("Username", { exact: true }).fill(`signup_${width}_${process.pid}`)
      const password = page.getByLabel("Password", { exact: true })
      const confirm = page.getByLabel("Confirm Password", { exact: true })
      const submit = page.getByRole("button", { name: "Create account" })
      await password.fill("12345678")
      await confirm.fill("12345678")
      await submit.click()
      await expect(password).toHaveAttribute("aria-invalid", "true")
      await password.fill("Password123456!")
      await expect(page.getByText(/too common/)).toBeVisible()
      await password.fill("tinrail!")
      await confirm.fill("tinrail!")
      await expect(page.getByText("Password meets the requirements.")).toBeVisible()
      await submit.click()
      await expect(page).toHaveURL(/\/game$/)
      await expect(page.locator("button.a2Start")).toBeVisible()
      await page.locator(".shellIdentityButton").click()
      await expect(page.locator(".shellIdentityPopover .idPassRankText")).toBeVisible()
      const profile = page.getByRole("link", { name: "Open full profile" })
      const logout = page.getByRole("button", { name: "Log out" })
      expect((await page.locator(".shellIdentityPopover .idPassRankText").boundingBox()).width).toBeGreaterThan(150)
      await expect(profile).toBeInViewport({ ratio: 1 })
      await expect(logout).toBeInViewport({ ratio: 1 })
      // Read both positions in one frame while the preview animates into place.
      const [left, right] = await page.locator(".idPassActions > *").evaluateAll(
        actions => actions.map(action => action.getBoundingClientRect().toJSON())
      )
      expect(left.x + left.width).toBeLessThanOrEqual(right.x)
      expect(left.y).toBeCloseTo(right.y, 0)
      const loggedOut = page.waitForResponse(response => response.url().endsWith("/api/auth/logout"), { timeout: 15000 })
      await logout.click({ timeout: 10000 })
      expect((await loggedOut).status()).toBe(204)
      await expect(page).toHaveURL(/\/login$/)
      expect((await page.request.get(`${appUrl}/api/auth/me`)).status()).toBe(401)
    })
  }

  test("guest starts in one tap and keeps the round through reload and signup", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", { value: undefined })
      Object.defineProperty(navigator, "clipboard", { value: { writeText: value => { window.copied = value } } })
    })
    await page.goto(appUrl + "/guest?utm_source=invite&goal=15")
    await expect(page.getByText("Hit 15 in a row")).toBeVisible()
    await expect(page.locator(".guestBrand .brandLogoImage")).toHaveAttribute("src", "/brand/bit-shift.svg")
    await expect(page.locator(".guestBrand .brand")).toHaveCSS("font-family", /Russo One/)
    const start = page.getByRole("button", { name: "Tap target to start" })
    await expect(start).toBeInViewport({ ratio: 1 })
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(start).toBeInViewport({ ratio: 1 })
    await page.setViewportSize({ width: 390, height: 844 })
    await start.click()
    const target = page.locator(".arena .bigCircleButton").first()
    await expect(target).toBeEnabled({ timeout: 10000 })
    await expect(target).toHaveCSS("outline-style", "none")
    expect(await target.evaluate(node => getComputedStyle(node, "::after").content)).toBe("none")
    const complete = page.waitForResponse(r => r.url().endsWith("/api/round/complete"), { timeout: 50000 })
    await target.click({ delay: 120 })
    await target.click({ delay: 120 })
    const result = await complete
    expect(result.status()).toBe(200)
    const { progress } = await result.json()
    expect(progress.roundHistory[0].hits).toBe(2)
    await expect(page.getByText("100%", { exact: true }).last()).toBeVisible()
    await expect(page.locator(".guestResults dl")).toContainText(/Avg reaction\d+ ms/)
    await expect(page.locator(".guestScore")).toHaveText(String(progress.roundHistory[0].score))
    await expect(page.getByRole("link", { name: "Create account to save progress" })).toBeInViewport()
    await expect(page.getByText("Best streak 2 of 15")).toBeVisible()
    const download = page.waitForEvent("download")
    await page.getByRole("button", { name: "Save scorecard" }).click()
    const card = await download
    expect(card.suggestedFilename()).toBe("ClickAway-" + progress.roundHistory[0].score + ".png")
    expect(await card.failure()).toBeNull()
    await page.getByRole("button", { name: "Challenge a friend" }).click()
    await expect(page.getByText("Copied!")).toBeVisible()
    const shared = await page.evaluate(() => window.copied.split(" ").at(-1))
    expect(shared).toBe(appUrl + "/guest?utm_source=share&score=" + progress.roundHistory[0].score)
    await page.goto(shared)
    await expect(page.getByRole("heading", { name: "Beat " + progress.roundHistory[0].score })).toBeVisible()
    await page.reload()
    await page.getByRole("link", { name: "Save guest progress" }).click()
    await expect(page.getByText(/Keep your guest scores/)).toBeVisible()
    await page.getByLabel("Username", { exact: true }).fill("guest_" + process.pid)
    await page.getByLabel("Password", { exact: true }).fill("SyntheticPassword123!")
    await page.getByLabel("Confirm Password", { exact: true }).fill("SyntheticPassword123!")
    await page.getByRole("button", { name: "Create account" }).click()
    await expect(page).toHaveURL(/\/game$/)
    await expect(page.getByText("Guest progress saved to your account.")).toBeVisible()
    await expect(page.locator(".shellIdentityButton")).toBeVisible()
    const session = await (await page.request.get(appUrl + "/api/auth/me")).json()
    expect(session.user.role).toBe("player")
    expect(session.progress.roundHistory).toEqual(progress.roundHistory)
    expect(session.progress.coins).toBe(progress.coins)
    await expect.poll(async () => (await ctx.sql("SELECT event FROM launch_counts WHERE source = 'invite' ORDER BY event")).map(row => row.event))
      .toEqual(["finish", "first_day_finish", "goal_missed", "share", "signup", "start", "visit"])
    await page.goto(shared)
    await expect(page.getByRole("heading", { name: "Beat " + progress.roundHistory[0].score })).toBeVisible()
    await page.getByRole("link", { name: /Daily challenge/ }).click()
    await expect(page.getByText(/Same goal for everyone/)).toBeVisible()
    await page.getByRole("link", { name: "Back to lobby" }).click()
    await expect(page).toHaveURL(/\/game$/)
  })

  test("desktop guest can take a second try and see the better score", async ({ page }) => {
    await page.goto(appUrl + "/guest?utm_source=reddit")
    await expect(page.getByRole("heading", { name: "Beat 645" })).toBeVisible()
    await page.getByRole("link", { name: /Daily challenge/ }).click()
    await expect(page.getByText(/Same goal for everyone/)).toBeVisible()
    await page.getByRole("link", { name: /Try the 645/ }).click()
    const scores = []
    for (const name of ["Play now", "Take second try"]) {
      await page.getByRole("button", { name }).click()
      const target = page.locator(".arena .bigCircleButton").first()
      await expect(target).toBeEnabled()
      const complete = page.waitForResponse(r => r.url().endsWith("/api/round/complete"), { timeout: 50000 })
      await target.click({ delay: 120 })
      const result = await complete
      expect(result.status()).toBe(200)
      scores.push((await result.json()).progress.roundHistory[0].score)
      await expect(page.locator(".guestPrompt")).toContainText("Bullseyes score double")
    }
    await expect(page.getByText(/Best of two/)).toContainText("Best of two · " + Math.max(...scores))
  })

  test("opt out, reports, duel settings and a recovery code work on a small screen", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto(appUrl + "/support")
    const tracking = page.getByRole("checkbox", { name: /anonymous/ })
    await tracking.uncheck()
    await page.goto(appUrl + "/guest?utm_source=creator&goal=1000")
    await expect(page.getByRole("heading", { name: "Beat 645" })).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem("clickaway.launch.v1"))).toBeNull()
    const username = "support_" + process.pid
    const password = "SyntheticPassword123!"
    const signup = await page.request.post(appUrl + "/api/auth/signup", { data: { username, password } })
    expect(signup.status()).toBe(201)
    await page.goto(appUrl + "/support")
    await expect(tracking).not.toBeChecked()
    await page.getByRole("button", { name: "Mute new duels" }).click()
    await expect(page.getByText("New duels muted.")).toBeVisible()
    await page.getByRole("combobox", { name: "Request" }).selectOption("deletion")
    await page.getByRole("button", { name: "Send request" }).click()
    await expect(page.getByText(/received for review/)).toBeVisible()
    await page.getByLabel("Current password").fill(password)
    await page.getByRole("button", { name: "Create recovery code" }).click()
    const code = await page.locator("code").innerText()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    await page.request.post(appUrl + "/api/auth/logout")
    await page.reload()
    await page.getByLabel("Username").fill(username)
    await page.getByLabel("Recovery code").fill(code)
    await page.getByLabel("New password").fill(password + "X")
    await page.getByRole("button", { name: "Reset password" }).click()
    await expect(page.getByText(/Password changed/)).toBeVisible()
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

      expect(latestSavedRound.durationMs).toBe(30000)
      expect(latestSavedRound.bonusMs).toBe(0)
      await expect(page.getByRole("heading", { name: "First score" })).toBeVisible()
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
      await expect(page.getByText("Time played 30s")).toBeVisible()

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
