// R2 and R4: a round token pays out once, only to its owner, and only after
// its timer could have run out.
import { after, before, test } from "node:test"
import assert from "node:assert/strict"

import { simulateRound } from "../../server/roundRewards.js"
import { ARENA, backdateRoundToken, buildHitEvents, startTestServer } from "./helpers/testServer.js"

let ctx
before(async () => { ctx = await startTestServer() })
after(async () => { await ctx?.close() })

const CASUAL = "normal" // 30-second timed round with coin and XP rewards

async function startRound(player, modeId = CASUAL) {
  const response = await ctx.request("POST", "/api/round/start", { cookie: player.cookie, body: { modeId } })
  assert.equal(response.status, 200, JSON.stringify(response.body))
  return response.body
}

function roundBody({ roundToken, seed }, { modeId = CASUAL, hits = 10 } = {}) {
  return { modeId, roundToken, seed, ...ARENA, events: buildHitEvents({ modeId, seed, hits }) }
}

async function progressOf(player) {
  const [row] = await ctx.sql("SELECT coins, xp FROM users WHERE id = ?", [player.id])
  const [{ rounds }] = await ctx.sql("SELECT count(*) AS rounds FROM round_history WHERE user_id = ?", [player.id])
  return { coins: Number(row.coins), xp: Number(row.xp), rounds: Number(rounds) }
}

test("Ranked stops after four earned seconds and Casual keeps accepting earned boosts", () => {
  const events = buildHitEvents({ modeId: "hard", seed: 5, hits: 15 })
  const opts = { ...ARENA, roundSeed: 5, loadoutSnapshot: { powerupIds: ["time_boost"] } }
  for (const t of [4600, 4700]) events.push({ type: "powerup", powerupId: "time_boost", t })
  const ranked = simulateRound(events, "hard", opts)
  assert.equal(ranked.valid, true, ranked.reason)
  assert.equal(ranked.bonusMs, 4000)
  assert.equal(ranked.roundEndMs, 19000)
  assert.equal(simulateRound([...events, { type: "miss", x: 0, y: 0, t: 19001 }], "hard", opts).valid, false)
  events.push({ type: "powerup", powerupId: "time_boost", t: 4800 })
  assert.equal(simulateRound(events, "hard", opts).valid, false)
  const casual = buildHitEvents({ modeId: "normal", seed: 5, hits: 15 })
  const result = simulateRound([...casual, ...events.slice(15)], "normal", opts)
  // Only 800 ms of the third boost fit under the remaining-time limit.
  assert.equal(result.bonusMs, 4800)
  assert.equal(result.roundEndMs, 34800)
})

test("guest cleanup keeps unexpired sessions", async () => {
  const expired = await ctx.db.createGuest(Date.now() - 5000)
  const active = await ctx.db.createGuest(Date.now() + 60000)
  await ctx.db.createGuest(Date.now() + 60000)
  assert.equal(await ctx.db.findUserById(expired.id), null)
  assert.equal((await ctx.db.findUserById(active.id)).role, "guest")
})

test("a guest keeps validated Casual rewards through signup and the old cookie loses access", async () => {
  const start = await ctx.request("POST", "/api/guest/start", { body: {} })
  assert.equal(start.status, 200, JSON.stringify(start.body))
  const cookie = start.headers.get("set-cookie").split(";")[0]
  const { guestId: id, roundToken } = start.body
  const signup = { username: "guestgraduate", password: "redwood!42", guestId: id }
  const me = () => ctx.request("GET", "/api/auth/me", { cookie })
  assert.equal((await me()).body.user.role, "guest")
  assert.equal((await ctx.request("GET", "/api/auth/me", { cookie: "clickaway_auth=" + roundToken })).status, 401)
  for (const [method, path] of [["GET", "/api/leaderboard"], ["POST", "/api/round/start"], ["PUT", "/api/progress"], ["POST", "/api/shop/purchase"]]) {
    assert.equal((await ctx.request(method, path, { cookie, body: method === "GET" ? undefined : {} })).status, 403)
  }
  const complete = body => ctx.request("POST", "/api/round/complete", { cookie, body })
  assert.equal((await complete({ modeId: CASUAL, events: [] })).status, 403)
  assert.equal((await complete({ modeId: "hard", roundToken, events: [] })).status, 403)
  const body = roundBody({ ...start.body, roundToken: backdateRoundToken(roundToken, 35) })
  const saved = await complete(body)
  assert.equal(saved.status, 200, JSON.stringify(saved.body))
  assert.equal(saved.body.replay.visibility, "private")
  const paid = await progressOf({ id })
  assert.ok(paid.coins > 0 && paid.xp > 0)
  const replay = await ctx.request("POST", "/api/guest/start", { cookie, body: { guestId: id } })
  assert.equal(replay.body.guestId, id)
  assert.equal((await ctx.request("POST", "/api/guest/start", { cookie, body: { guestId: id + 1 } })).status, 409)
  assert.equal((await ctx.request("POST", "/api/auth/signup", { body: signup })).status, 409)
  assert.equal((await ctx.request("POST", "/api/auth/signup", { cookie, body: { ...signup, guestId: id + 1 } })).status, 409)
  const registered = await ctx.request("POST", "/api/auth/signup", { cookie, body: signup })
  assert.equal(registered.status, 201, JSON.stringify(registered.body))
  assert.equal(registered.body.user.id, id)
  assert.equal(registered.body.user.role, "player")
  assert.deepEqual(await progressOf({ id }), paid)
  assert.equal(registered.body.progress.roundHistory.length, 1)
  const [published] = await ctx.sql("SELECT username, visibility FROM round_replays WHERE user_id = ?", [id])
  assert.deepEqual(published, { username: signup.username, visibility: "public" })
  assert.equal((await me()).status, 401)
  assert.equal((await complete(body)).status, 401)
  assert.equal((await ctx.request("POST", "/api/guest/start", { cookie })).status, 401)
  assert.equal((await ctx.request("POST", "/api/auth/signup", { cookie, body: { ...signup, username: "secondclaim" } })).status, 409)
  const accountCookie = registered.headers.get("set-cookie").split(";")[0]
  assert.equal((await ctx.request("POST", "/api/guest/start", { cookie: accountCookie })).status, 409)
  assert.equal((await ctx.request("GET", "/api/history", { cookie: accountCookie })).status, 200)
})

test("a finished casual round pays coins and XP once", async () => {
  const player = await ctx.createPlayer()
  const start = await startRound(player)
  const body = roundBody({ ...start, roundToken: backdateRoundToken(start.roundToken, 35) })

  const first = await ctx.request("POST", "/api/round/complete", { cookie: player.cookie, body })
  assert.equal(first.status, 200, JSON.stringify(first.body))
  const paid = await progressOf(player)
  assert.ok(paid.coins > 0 && paid.xp > 0, JSON.stringify(paid))
  assert.equal(paid.rounds, 1)

  const replay = await ctx.request("POST", "/api/round/complete", { cookie: player.cookie, body })
  assert.equal(replay.status, 409, JSON.stringify(replay.body))
  assert.deepEqual(await progressOf(player), paid)
})

test("only the token owner can recover a committed payout without paying it twice", async () => {
  const player = await ctx.createPlayer()
  const other = await ctx.createPlayer()
  const start = await startRound(player)
  const body = roundBody({ ...start, roundToken: backdateRoundToken(start.roundToken, 35) })
  const receipt = ({ cookie }) => ctx.request("POST", "/api/round/receipt", {
    cookie, body: { modeId: CASUAL, roundToken: body.roundToken },
  })
  assert.equal((await receipt(player)).status, 202)
  const saved = await ctx.request("POST", "/api/round/complete", { cookie: player.cookie, body })
  assert.equal(saved.status, 200)
  const paid = await progressOf(player)
  assert.equal((await receipt(other)).status, 400)
  const recovered = await receipt(player)
  assert.equal(recovered.status, 200)
  assert.equal(recovered.body.earnedCoins, saved.body.earnedCoins)
  assert.deepEqual(recovered.body.rankProgress, saved.body.rankProgress)
  const { lifetimeStats, roundHistory } = recovered.body.progress
  assert.deepEqual(lifetimeStats.modeBests, { normal: roundHistory[0].score, easy: 0, hard: 0 })
  assert.deepEqual(await progressOf(player), paid)
})

test("Sprint counts ten intervals after warmup and keeps unqualified runs out of records", async () => {
  const player = await ctx.createPlayer()
  for (const [hits, age] of [[0, 140], [1, 105], [10, 70], [11, 35]]) {
    const start = await startRound(player, "easy")
    const modeId = "easy"
    const events = buildHitEvents({ modeId, seed: start.seed, hits, drillId: "reaction_sprint" })
    const body = { ...ARENA, modeId, events, seed: start.seed, roundToken: backdateRoundToken(start.roundToken, age) }
    const result = await ctx.request("POST", "/api/round/complete", {
      cookie: player.cookie, body: { ...body, drillId: "reaction_sprint", avgReactionMs: 350 },
    })
    assert.equal(result.status, 200, JSON.stringify(result.body))
    const { lifetimeStats, roundHistory } = result.body.progress
    const expected = hits === 11 ? 300 : null
    assert.equal(lifetimeStats.drillStats.reaction_sprint.bestMetric, expected)
    const state = await ctx.request("GET", "/api/player/state", { cookie: player.cookie })
    assert.equal(state.body.progress.lifetimeStats.drillStats.reaction_sprint.bestMetric, expected)
    assert.equal(roundHistory[0].durationMs, 30000)
    assert.equal(roundHistory[0].avgReactionMs, hits >= 2 ? 300 : null)
    assert.equal(state.body.progress.roundHistory[0].reactionCount, Math.max(0, hits - 1))
    assert.equal(lifetimeStats.modeBests.easy, 0)
    assert.equal(roundHistory[0].drillId, "reaction_sprint")
  }
  const picker = await ctx.request("GET", "/api/replays", { cookie: player.cookie })
  assert.deepEqual(picker.body.replays, [])
})

test("the same token submitted twice at once pays once", async () => {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const player = await ctx.createPlayer()
    const start = await startRound(player)
    const body = roundBody({ ...start, roundToken: backdateRoundToken(start.roundToken, 35) })
    const results = await Promise.all([1, 2].map(() =>
      ctx.request("POST", "/api/round/complete", { cookie: player.cookie, body })))
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409], `attempt ${attempt}: ${JSON.stringify(results.map((r) => r.body))}`)
    assert.equal((await progressOf(player)).rounds, 1, `attempt ${attempt}`)
  }
})

test("a timed round submitted before its timer could end pays nothing", async () => {
  const player = await ctx.createPlayer()
  const start = await startRound(player)
  // Fresh token: 0 seconds have passed of a 30-second round. No events, so only
  // the timer rule can reject it.
  const body = { ...roundBody(start), events: [] }
  const response = await ctx.request("POST", "/api/round/complete", { cookie: player.cookie, body })
  assert.equal(response.status, 400, JSON.stringify(response.body))
  assert.match(response.body.error, /before its timer ran out/)
  assert.deepEqual(await progressOf(player), { coins: 0, xp: 0, rounds: 0 })
})

test("a round token can't be cashed in by another player", async () => {
  const owner = await ctx.createPlayer()
  const thief = await ctx.createPlayer()
  const start = await startRound(owner)
  const body = roundBody({ ...start, roundToken: backdateRoundToken(start.roundToken, 35) })

  const stolen = await ctx.request("POST", "/api/round/complete", { cookie: thief.cookie, body })
  assert.equal(stolen.status, 400, JSON.stringify(stolen.body))
  assert.match(stolen.body.error, /belongs to another user/)
  assert.deepEqual(await progressOf(thief), { coins: 0, xp: 0, rounds: 0 })

  // The owner can still use it.
  const own = await ctx.request("POST", "/api/round/complete", { cookie: owner.cookie, body })
  assert.equal(own.status, 200, JSON.stringify(own.body))
})

test("a token issued for Casual can't be submitted as Ranked", async () => {
  const player = await ctx.createPlayer()
  const start = await startRound(player, CASUAL)
  const body = { ...roundBody({ ...start, roundToken: backdateRoundToken(start.roundToken, 35) }), modeId: "hard" }
  const response = await ctx.request("POST", "/api/round/complete", { cookie: player.cookie, body })
  assert.equal(response.status, 400, JSON.stringify(response.body))
  assert.match(response.body.error, /different mode/)
  assert.deepEqual(await progressOf(player), { coins: 0, xp: 0, rounds: 0 })
})

test("a player's history shows only their own rounds", async () => {
  const alice = await ctx.createPlayer()
  const bob = await ctx.createPlayer()
  const start = await startRound(alice)
  const body = roundBody({ ...start, roundToken: backdateRoundToken(start.roundToken, 35) })
  assert.equal((await ctx.request("POST", "/api/round/complete", { cookie: alice.cookie, body })).status, 200)

  const bobHistory = await ctx.request("GET", "/api/history", { cookie: bob.cookie })
  assert.equal(bobHistory.status, 200)
  const aliceHistory = await ctx.request("GET", "/api/history", { cookie: alice.cookie })
  assert.equal(aliceHistory.status, 200)
  const countRounds = (payload) => (payload.rounds ?? payload.entries ?? payload.history ?? []).length
  assert.equal(countRounds(bobHistory.body), 0, JSON.stringify(bobHistory.body).slice(0, 300))
  assert.equal(countRounds(aliceHistory.body), 1, JSON.stringify(aliceHistory.body).slice(0, 300))
})

// Practice is untimed, so the overlap rule doesn't apply. The single-use token
// is the only thing stopping a replayed submit here.
test("an untimed Practice token can't be submitted twice", async () => {
  const player = await ctx.createPlayer()
  const start = await startRound(player, "easy")
  const body = roundBody(start, { modeId: "easy", hits: 5 })
  const first = await ctx.request("POST", "/api/round/complete", { cookie: player.cookie, body })
  assert.equal(first.status, 200, JSON.stringify(first.body))
  const second = await ctx.request("POST", "/api/round/complete", { cookie: player.cookie, body })
  assert.equal(second.status, 409, JSON.stringify(second.body))
  assert.equal((await progressOf(player)).rounds, 1)
})
