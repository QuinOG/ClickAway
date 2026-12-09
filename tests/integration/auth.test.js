// R1: every protected route rejects a request without a valid session, and a
// rejected request changes nothing.
import { after, before, test } from "node:test"
import assert from "node:assert/strict"

import { AUTH_COOKIE_NAME } from "../../server/auth.js"
import { startTestServer } from "./helpers/testServer.js"

let ctx
let player

before(async () => {
  ctx = await startTestServer()
  player = await ctx.createPlayer({ coins: 500 })
})
after(async () => { await ctx?.close() })

const PROTECTED_ROUTES = [
  ["GET", "/api/auth/me"],
  ["GET", "/api/player/state"],
  ["GET", "/api/leaderboard"],
  ["GET", "/api/seasons/current"],
  ["GET", "/api/replays/1"],
  ["GET", "/api/replays"],
  ["GET", "/api/challenges"],
  ["POST", "/api/challenges", { opponentUsername: "nobody", replayId: 1 }],
  ["POST", "/api/challenges/1/respond", { action: "accept" }],
  ["GET", "/api/history"],
  ["POST", "/api/shop/purchase", { itemId: "does-not-exist" }],
  ["POST", "/api/shop/equip", { itemId: "does-not-exist" }],
  ["POST", "/api/round/start", { modeId: "normal" }],
  ["POST", "/api/round/complete", { modeId: "normal", events: [] }],
  ["PUT", "/api/progress", { equippedButtonSkinId: "x" }],
]

async function snapshot() {
  const [counts] = await ctx.sql(`SELECT
    (SELECT count(*) FROM round_history) AS rounds,
    (SELECT count(*) FROM user_collection) AS items,
    (SELECT count(*) FROM challenges) AS duels,
    (SELECT count(*) FROM round_replays) AS replays`)
  const users = await ctx.sql("SELECT * FROM users ORDER BY id")
  return JSON.stringify({ counts, users })
}

test("every protected route accepts a valid session", async () => {
  for (const [method, path, body] of PROTECTED_ROUTES) {
    const response = await ctx.request(method, path, { cookie: player.cookie, body })
    assert.notEqual(response.status, 401, `${method} ${path} rejected a valid session: ${JSON.stringify(response.body)}`)
    // Express answers an unknown route with an HTML page; our routes answer JSON.
    assert.equal(typeof response.body, "object", `${method} ${path} is not routed`)
  }
})

const BAD_SESSIONS = {
  "no cookie": () => undefined,
  "an expired token": () => ctx.cookieFor(player, { expiresInSeconds: -60 }),
  "a token signed with another secret": () => ctx.cookieFor(player, { secret: "some-other-secret" }),
  "a garbage cookie": () => `${AUTH_COOKIE_NAME}=not-a-jwt`,
}

for (const [label, makeCookie] of Object.entries(BAD_SESSIONS)) {
  test(`every protected route rejects ${label} and changes nothing`, async () => {
    const before = await snapshot()
    for (const [method, path, body] of PROTECTED_ROUTES) {
      const response = await ctx.request(method, path, { cookie: makeCookie(), body })
      assert.equal(response.status, 401, `${method} ${path} with ${label} returned ${response.status}`)
    }
    assert.equal(await snapshot(), before)
  })
}

test("a valid token for a deleted account can't read or write anything", async () => {
  const ghost = await ctx.createPlayer({ coins: 500 })
  await ctx.sql("DELETE FROM users WHERE id = ?", [ghost.id])
  const before = await snapshot()
  for (const [method, path, body] of PROTECTED_ROUTES) {
    const response = await ctx.request(method, path, { cookie: ghost.cookie, body })
    assert.ok(
      response.status >= 400,
      `${method} ${path} answered ${response.status} for a deleted account`,
    )
  }
  assert.equal(await snapshot(), before)
})

test("logout clears the session cookie", async () => {
  const response = await ctx.request("POST", "/api/auth/logout", { cookie: player.cookie })
  assert.equal(response.status, 204)
  assert.match(response.headers.get("set-cookie") ?? "", new RegExp(`${AUTH_COOKIE_NAME}=;.*Expires=Thu, 01 Jan 1970`, "i"))
})
