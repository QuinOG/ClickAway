// Run after npm run build. Real game and disposable Postgres, no live traffic.
// No credentials, existing user accounts or remote scoring endpoints are used.
import { chromium } from "@playwright/test"
import { mkdir, rename, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { startTestServer } from "../../tests/integration/helpers/testServer.js"

const output = resolve("docs/launch.local/raw")
await mkdir(output, { recursive: true })
const ctx = await startTestServer()
let browser
try {
  browser = await chromium.launch()
  for (const [name, width, height] of [["touch", 450, 650], ["mouse", 1200, 630]]) {
    const touch = name === "touch"
    const page = await browser.newPage({
      viewport: { width, height }, hasTouch: touch,
      deviceScaleFactor: touch ? 2 : 1,
      // Chromium records CSS pixels in the upper left of the requested frame.
      recordVideo: { dir: output, size: { width: touch ? 900 : width, height: touch ? 1300 : height } },
    })
    await page.route("**/*", route => new URL(route.request().url()).origin === ctx.baseUrl
      ? route.continue() : route.abort())
    page.on("pageerror", e => console.warn(e.message))
    const video = page.video()
    const start = Date.now()
    await page.goto(ctx.baseUrl + "/guest")
    await page.getByRole("button", { name: "Tap target to start" }).click()
    const target = page.locator(".arena .bigCircleButton").first()
    await target.waitFor()
    while (!await target.isEnabled()) {
      if (Date.now() - start > 15000) throw new Error("No playable local target.")
      await page.waitForTimeout(50)
    }
    const marks = { start: (Date.now() - start) / 1000, hits: [] }
    let centered = false
    for (let i = 0; i < 22; i++) {
      if (touch) await target.tap({ timeout: 3500 })
      else await target.click({ timeout: 3500 })
      marks.hits.push((Date.now() - start) / 1000)
      await page.waitForTimeout([400, 520, 495, 380, 340, 590, 360][i % 7])
      if (!touch && !centered) {
        const box = await target.boundingBox()
        centered = box && box.x > 280 && box.x + box.width < 920
        if (centered || i === 21) await page.screenshot({ path: output + "/mouse6.png" })
      }
    }
    await page.waitForTimeout(550)
    marks.end = (Date.now() - start) / 1000
    await page.close()
    await rename(await video.path(), output + "/" + name + ".webm")
    await writeFile(output + "/" + name + ".json", JSON.stringify(marks))
    console.log(name, marks.start, marks.end)
  }
} finally {
  await browser?.close()
  await ctx.close()
}
