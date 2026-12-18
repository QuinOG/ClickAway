import assert from "node:assert/strict"
import { setTimeout as delay } from "node:timers/promises"

const origin = "https://click-away.vercel.app"

async function checkRoute(path, status, type) {
  const response = await fetch(origin + path, { redirect: "manual", signal: AbortSignal.timeout(12000) })
  assert.equal(response.status, status, `${path} returned HTTP ${response.status}, expected ${status}`)
  assert.ok(response.headers.get("content-type")?.includes(type), `${path} should serve ${type}`)
  if (type === "application/json") {
    const body = await response.json()
    if (path === "/api/health") assert.equal(body.ok, true)
  } else {
    assert.match(await response.text(), /id="root"/)
  }
  console.log(path, response.status, type)
}

// Allow a short window for Vercel to move the production alias.
for (let attempt = 1; attempt <= 3; attempt++) {
  try {
    await Promise.all([
      checkRoute("/login", 200, "text/html"),
      checkRoute("/game", 200, "text/html"),
      checkRoute("/history", 200, "text/html"),
      checkRoute("/api/health", 200, "application/json"),
      checkRoute("/api/auth/me", 401, "application/json"),
      checkRoute("/api/no-such-route", 404, "application/json"),
    ])
    break
  } catch (error) {
    if (attempt === 3) throw error
    console.warn(error.message)
    await delay(5000)
  }
}
