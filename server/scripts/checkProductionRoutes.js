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

// A push starts CI and Vercel independently. Don't pass against the old release.
const expected = process.env.EXPECTED_REVISION?.slice(0, 12)
if (expected) {
  const deadline = Date.now() + 180_000
  while (true) {
    const health = await fetch(origin + "/api/health", { signal: AbortSignal.timeout(8000) })
      .then((response) => response.json()).catch(() => null)
    if (health?.revision === expected) break
    assert.ok(Date.now() < deadline, `Production did not reach ${expected}`)
    await delay(5000)
  }
}
for (let attempt = 1; attempt <= 3; attempt++) {
  try {
    await Promise.all([
      checkRoute("/", 200, "text/html"),
      checkRoute("/guest", 200, "text/html"),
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
