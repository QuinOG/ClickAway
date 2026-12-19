import { after, before, test } from "node:test"
import assert from "node:assert/strict"
import { startTestServer } from "./helpers/testServer.js"
import { RANK_SYSTEM_VERSION } from "../../src/utils/rankUtils.js"

let ctx
before(async () => { ctx = await startTestServer() })
after(async () => { await ctx?.close() })

const post = (path, body, cookie) => ctx.request("POST", "/api/" + path, { body, cookie })
const get = (path, cookie) => ctx.request("GET", "/api/" + path, { cookie })
const cookieOf = response => response.headers.get("set-cookie").split(";")[0]

test("readiness verifies schema and API responses are private and cannot be framed", async () => {
  const ready = await get("ready")
  assert.equal(ready.status, 200)
  assert.match(ready.headers.get("content-security-policy"), /frame-ancestors 'none'/)
  assert.equal(ready.headers.get("x-powered-by"), null)
  assert.equal(ready.headers.get("x-content-type-options"), "nosniff")
  assert.match((await get("auth/me")).headers.get("cache-control"), /no-store/)
  await ctx.sql("ALTER TABLE launch_counts RENAME TO temporarily_missing")
  try {
    assert.equal((await get("ready")).status, 503)
    assert.equal((await get("health")).status, 200)
  } finally {
    await ctx.sql("ALTER TABLE temporarily_missing RENAME TO launch_counts")
  }
})

test("case insensitive login, recovery, replay rejection and sign out across devices", async () => {
  const credentials = { username: "CasePilot", password: "Violet!349" }
  const signup = await post("auth/signup", credentials)
  assert.equal(signup.status, 201)
  const original = cookieOf(signup)
  const login = await post("auth/login", { ...credentials, username: "casePILOT" })
  assert.equal(login.body.user.username, credentials.username)
  assert.equal((await post("account/code", { password: "bad" }, original)).status, 401)
  const generate = () => post("account/code", credentials, original)
  const first = (await generate()).body.code
  const second = (await generate()).body.code
  const [{ recovery_hash }] = await ctx.sql("SELECT recovery_hash FROM users WHERE id = ?", [signup.body.user.id])
  assert.ok(recovery_hash && recovery_hash !== second)
  const reset = code => post("auth/reset", { username: "CASEpilot", password: "Acorn$209", code })
  assert.equal((await reset(first)).status, 400)
  assert.deepEqual((await Promise.all([reset(second), reset(second)])).map(r => r.status).sort(), [200, 400])
  assert.equal((await get("auth/me", original)).status, 401)
  assert.equal((await get("auth/me", cookieOf(login))).status, 401)
  assert.equal((await post("auth/login", credentials)).status, 401)
  const fresh = cookieOf(await post("auth/login", { ...credentials, password: "Acorn$209" }))
  await post("auth/logout", {}, original)
  assert.equal((await get("auth/me", fresh)).status, 200)
  assert.equal((await post("auth/logout", {}, fresh)).status, 204)
  assert.equal((await get("auth/me", fresh)).status, 401)
  assert.equal((await post("guest/start", {}, fresh)).status, 200)
})

test("demo and admin accounts are removed before ladder ranking, even around me and in searches", async () => {
  const user = await ctx.createPlayer()
  const demo = await ctx.db.createUser({ username: "PIXELrook", passwordHash: "!" })
  const staff = await ctx.db.createUser({ username: "Staff", passwordHash: "!", role: "admin" })
  await ctx.sql("UPDATE users SET placement_matches_played = 5, rank_system_version = ?, mmr = id * 100 WHERE id IN (?, ?, ?)",
    [RANK_SYSTEM_VERSION, user.id, demo.id, staff.id])
  for (const view of ["top", "aroundMe"]) {
    const board = await ctx.db.findLeaderboardPage({ userId: user.id, view })
    assert.deepEqual(board.rows.map(r => r.username), [user.username])
    assert.equal(board.selfRank, 1)
  }
  assert.equal((await ctx.db.findLeaderboardPage({ search: "pixel" })).totalCount, 0)
  assert.equal(await ctx.db.findUserByUsernameForChallenge(demo.username), null)
  const duel = { opponentUsername: user.username, replayId: 1 }
  assert.equal((await post("challenges", duel, ctx.cookieFor(demo))).status, 403)
  const other = await ctx.createPlayer()
  assert.equal((await post("challenges", { ...duel, message: "arbitrary text" }, other.cookie)).status, 400)
  assert.equal((await post("challenges", { ...duel, message: "Good luck!" }, other.cookie)).body.error, "Replay not found or does not belong to you.")
  for (const muted of [true, false]) {
    assert.equal((await ctx.request("PUT", "/api/account/duels", { cookie: user.cookie, body: { muted } })).status, 200)
    assert.equal((await get("account/settings", user.cookie)).body.muted, muted)
    assert.equal(!!await ctx.db.findUserByUsernameForChallenge(user.username), !muted)
  }
})

test("support and aggregate counts require a current admin to read or close", async () => {
  const { cookie } = await ctx.createPlayer()
  const admin = await ctx.db.createUser({ username: "TestAdmin", passwordHash: "!", role: "admin" })
  const staff = ctx.cookieFor(admin)
  assert.equal((await post("support", { category: "abuse", details: "" }, cookie)).status, 400)
  const report = await post("support", { category: "abuse", details: "review this name" }, cookie)
  assert.equal(report.status, 201)
  assert.equal((await post("support", { category: "deletion" }, cookie)).status, 201)
  assert.equal((await get("admin/support", cookie)).status, 403)
  assert.equal((await get("admin/support", staff)).body.requests.length, 2)
  const path = "admin/support/" + report.body.id + "/resolve"
  assert.equal((await post(path, {}, cookie)).status, 403)
  assert.equal((await post(path, {}, staff)).status, 200)
  assert.equal((await ctx.sql("SELECT details FROM support_requests WHERE id = ?", [report.body.id]))[0].details, "")
  assert.equal((await post("count", { source: "arbitrary", event: "visit", age: 1 })).status, 400)
  assert.equal((await post("count", { source: "reddit", event: "visit", age: 2 })).status, 204)
  assert.equal((await get("admin/launch", cookie)).status, 403)
  assert.deepEqual((await get("admin/launch", staff)).body.rows, [{ source: "reddit", event: "visit", mature: 1, total: 1 }])
  await ctx.db.updateUserRole({ id: admin.id, role: "player" })
  assert.equal((await get("admin/support", staff)).status, 401)
})

test("login throttles are case insensitive and independent of signup and new guest budgets", async () => {
  const logins = await Promise.all(Array.from({ length: 11 }, (_, i) =>
    post("auth/login", { username: i % 2 ? "MissingName" : "missingname", password: "invalid" })))
  const blocked = logins.filter(r => r.status === 429)
  assert.equal(blocked.length, 1)
  assert.equal(Number(blocked[0].headers.get("retry-after")), blocked[0].body.retryAfter)
  assert.ok(blocked[0].body.retryAfter > 0)
  const starts = await Promise.all(Array.from({ length: 20 }, () => post("guest/start", {})))
  assert.ok(starts.every(r => r.status === 200))
  assert.equal((await post("auth/signup", { username: "oneMore", password: "Violet!349", guestId: starts[0].body.guestId }, cookieOf(starts[0]))).status, 201)
  await ctx.sql("UPDATE request_limits SET expires_at = now() - interval '1 minute'")
  assert.equal((await post("auth/login", { username: "missingname", password: "invalid" })).status, 401)
  assert.equal((await ctx.sql("SELECT bucket FROM request_limits WHERE length(bucket) <> 64")).length, 0)
})

test("a full playtest can convert and exhausting one proxy client leaves another free", async () => {
  const { app } = await import("../../server/app.js")
  app.set("trust proxy", 1)
  async function send(ip, route = "guest/start", body = {}, cookie = "") {
    const response = await fetch(ctx.baseUrl + "/api/" + route, {
      method: "POST", body: JSON.stringify(body),
      headers: { "content-type": "application/json", "x-forwarded-for": ip, cookie },
    })
    return { status: response.status, headers: response.headers, body: await response.json() }
  }
  try {
    const ip = "192.0.2.1"
    for (let i = 1; i <= 12; i++) {
      const guest = await send(ip)
      assert.equal(guest.status, 200)
      assert.equal((await send(ip, "auth/signup", {
        username: "Tester" + i, password: "Violet!349", guestId: guest.body.guestId,
      }, cookieOf(guest))).status, 201)
    }
    const burst = await Promise.all(Array.from({ length: 49 }, () => send(ip)))
    assert.equal(burst.filter(r => r.status === 200).length, 48)
    assert.equal(burst.filter(r => r.status === 429).length, 1)
    assert.equal((await send("192.0.2.2")).status, 200)
  } finally {
    app.set("trust proxy", false)
  }
})
