// R2, R7 and R9: replays stay private to their owner, a duel moves through its
// states only by the rules in server/data/MIGRATIONS.md, and two signups for
// one name differing only by case can't both win.
import { after, before, test } from "node:test"
import assert from "node:assert/strict"
import bcrypt from "bcryptjs"

import { ARENA, backdateRoundToken, buildHitEvents, startTestServer } from "./helpers/testServer.js"

const MODE = "normal"

let ctx
before(async () => { ctx = await startTestServer() })
after(async () => { await ctx?.close() })

// Each player's rounds are placed 40 seconds apart in the past, oldest first,
// because a player's timed rounds can't overlap.
const roundsPlayed = new Map()
function nextRoundAgeSeconds(player) {
  const count = roundsPlayed.get(player.id) ?? 0
  roundsPlayed.set(player.id, count + 1)
  return 400 - count * 40
}

// Plays one finished Casual round and returns the replay it saved.
async function playRound(player, { challengeId } = {}) {
  const start = await ctx.request("POST", "/api/round/start", {
    cookie: player.cookie,
    body: { modeId: MODE, ...(challengeId ? { challengeId } : {}) },
  })
  assert.equal(start.status, 200, JSON.stringify(start.body))
  const complete = await ctx.request("POST", "/api/round/complete", {
    cookie: player.cookie,
    body: {
      modeId: MODE,
      roundToken: backdateRoundToken(start.body.roundToken, nextRoundAgeSeconds(player)),
      seed: start.body.seed,
      ...ARENA,
      events: buildHitEvents({ modeId: MODE, seed: start.body.seed, hits: 8 }),
    },
  })
  assert.equal(complete.status, 200, JSON.stringify(complete.body))
  const [replay] = await ctx.sql("SELECT id FROM round_replays WHERE user_id = ? ORDER BY id DESC LIMIT 1", [player.id])
  return { replayId: Number(replay.id), complete: complete.body }
}

async function duelRow(id) {
  const [row] = await ctx.sql("SELECT status, challenger_won FROM challenges WHERE id = ?", [id])
  return row
}

async function createDuel(challenger, opponent) {
  const { replayId } = await playRound(challenger)
  const response = await ctx.request("POST", "/api/challenges", {
    cookie: challenger.cookie,
    body: { opponentUsername: opponent.username, replayId },
  })
  assert.ok(response.status < 300, JSON.stringify(response.body))
  const [row] = await ctx.sql("SELECT id FROM challenges WHERE challenger_user_id = ? ORDER BY id DESC LIMIT 1", [challenger.id])
  return Number(row.id)
}

test("a private replay is visible only to its owner", async () => {
  const owner = await ctx.createPlayer()
  const other = await ctx.createPlayer()
  const { replayId } = await playRound(owner)

  assert.equal((await ctx.request("GET", `/api/replays/${replayId}`, { cookie: other.cookie })).status, 200)
  await ctx.sql("UPDATE round_replays SET visibility = 'private' WHERE id = ?", [replayId])
  assert.equal((await ctx.request("GET", `/api/replays/${replayId}`, { cookie: other.cookie })).status, 403)
  assert.equal((await ctx.request("GET", `/api/replays/${replayId}`, { cookie: owner.cookie })).status, 200)
})

test("a duel can't be built on someone else's replay or a private one", async () => {
  const alice = await ctx.createPlayer()
  const bob = await ctx.createPlayer()
  const { replayId } = await playRound(bob)

  const stolen = await ctx.request("POST", "/api/challenges", { cookie: alice.cookie, body: { opponentUsername: bob.username, replayId } })
  assert.equal(stolen.status, 400, JSON.stringify(stolen.body))

  const own = await playRound(alice)
  await ctx.sql("UPDATE round_replays SET visibility = 'private' WHERE id = ?", [own.replayId])
  const hidden = await ctx.request("POST", "/api/challenges", { cookie: alice.cookie, body: { opponentUsername: bob.username, replayId: own.replayId } })
  assert.equal(hidden.status, 400, JSON.stringify(hidden.body))

  const [{ n }] = await ctx.sql("SELECT count(*) AS n FROM challenges WHERE challenger_user_id = ?", [alice.id])
  assert.equal(Number(n), 0)
})

test("a duel goes pending, accepted, racing, completed, and only the opponent can move it", async () => {
  const challenger = await ctx.createPlayer()
  const opponent = await ctx.createPlayer()
  const duelId = await createDuel(challenger, opponent)
  assert.equal((await duelRow(duelId)).status, "pending")

  const second = await ctx.request("POST", "/api/challenges", {
    cookie: challenger.cookie,
    body: { opponentUsername: opponent.username, replayId: (await playRound(challenger)).replayId },
  })
  assert.equal(second.status, 409, "a second open duel with the same player")

  const respondAsChallenger = await ctx.request("POST", `/api/challenges/${duelId}/respond`, { cookie: challenger.cookie, body: { action: "accept" } })
  assert.equal(respondAsChallenger.status, 400)
  assert.equal((await duelRow(duelId)).status, "pending")

  const accept = await ctx.request("POST", `/api/challenges/${duelId}/respond`, { cookie: opponent.cookie, body: { action: "accept" } })
  assert.equal(accept.status, 200, JSON.stringify(accept.body))
  assert.equal((await duelRow(duelId)).status, "accepted")

  const raceAsChallenger = await ctx.request("POST", "/api/round/start", { cookie: challenger.cookie, body: { modeId: MODE, challengeId: duelId } })
  assert.equal(raceAsChallenger.status, 400)
  assert.equal((await duelRow(duelId)).status, "accepted")

  const { complete } = await playRound(opponent, { challengeId: duelId })
  assert.equal(complete.followUpError ?? null, null, JSON.stringify(complete))
  const settled = await duelRow(duelId)
  assert.equal(settled.status, "completed")
  assert.equal(typeof settled.challenger_won, "boolean")

  const raceAgain = await ctx.request("POST", "/api/round/start", { cookie: opponent.cookie, body: { modeId: MODE, challengeId: duelId } })
  assert.equal(raceAgain.status, 400)
})

test("a duel race can restart within 10 seconds, not after", async () => {
  const challenger = await ctx.createPlayer()
  const opponent = await ctx.createPlayer()
  const duelId = await createDuel(challenger, opponent)
  await ctx.request("POST", `/api/challenges/${duelId}/respond`, { cookie: opponent.cookie, body: { action: "accept" } })

  const start = () => ctx.request("POST", "/api/round/start", { cookie: opponent.cookie, body: { modeId: MODE, challengeId: duelId } })
  assert.equal((await start()).status, 200)
  assert.equal((await duelRow(duelId)).status, "racing")
  assert.equal((await start()).status, 200, "restart right away")
  await ctx.sql("UPDATE challenges SET racing_started_at = racing_started_at - interval '11 seconds' WHERE id = ?", [duelId])
  assert.equal((await start()).status, 409, "restart after 11 seconds")
})

test("a declined duel can't be raced", async () => {
  const challenger = await ctx.createPlayer()
  const opponent = await ctx.createPlayer()
  const duelId = await createDuel(challenger, opponent)
  const decline = await ctx.request("POST", `/api/challenges/${duelId}/respond`, { cookie: opponent.cookie, body: { action: "decline" } })
  assert.equal(decline.status, 200, JSON.stringify(decline.body))
  assert.equal((await duelRow(duelId)).status, "declined")
  const race = await ctx.request("POST", "/api/round/start", { cookie: opponent.cookie, body: { modeId: MODE, challengeId: duelId } })
  assert.equal(race.status, 400)
})

test("an abandoned race counts as a loss after 65 minutes, seen from either player", async () => {
  const challenger = await ctx.createPlayer()
  const opponent = await ctx.createPlayer()
  const duelId = await createDuel(challenger, opponent)
  await ctx.request("POST", `/api/challenges/${duelId}/respond`, { cookie: opponent.cookie, body: { action: "accept" } })
  await ctx.request("POST", "/api/round/start", { cookie: opponent.cookie, body: { modeId: MODE, challengeId: duelId } })

  await ctx.sql("UPDATE challenges SET racing_started_at = now() - interval '64 minutes' WHERE id = ?", [duelId])
  await ctx.request("GET", "/api/challenges", { cookie: challenger.cookie })
  assert.equal((await duelRow(duelId)).status, "racing")

  await ctx.sql("UPDATE challenges SET racing_started_at = now() - interval '66 minutes' WHERE id = ?", [duelId])
  await ctx.request("GET", "/api/challenges", { cookie: challenger.cookie })
  assert.deepEqual(await duelRow(duelId), { status: "completed", challenger_won: true })
})

test("signup enforces the password policy without locking out existing players", async () => {
  const username = "LegacyPilot"
  for (const password of ["12345678", "Password123456!", "letmein!", "tinrai!", "Bridge7 Harbor42"]) {
    const result = await ctx.request("POST", "/api/auth/signup", { body: { username, password } })
    assert.equal(result.status, 400)
    assert.match(result.body.error, /characters|too common|symbol/)
  }
  const password = "12345678"
  await ctx.db.createUser({ username, passwordHash: await bcrypt.hash(password, 4), role: "player" })
  const login = await ctx.request("POST", "/api/auth/login", { body: { username, password } })
  assert.equal(login.status, 200)
  assert.equal(login.body.user.username, username)
})

test("two signups for one name in different case can't both succeed", async () => {
  for (const [first, second] of [["Casey", "casey"], ["MORGAN", "Morgan"], ["riley", "RILEY"]]) {
    const results = await Promise.all([first, second].map((username) =>
      ctx.request("POST", "/api/auth/signup", { body: { username, password: "correct-horse-1" } })))
    const statuses = results.map((r) => r.status).sort()
    assert.equal(statuses.filter((status) => status < 300).length, 1, `${first}/${second}: ${JSON.stringify(results.map((r) => r.body))}`)
    assert.equal(statuses.filter((status) => status === 409).length, 1, `${first}/${second}: ${statuses}`)
    const [{ n }] = await ctx.sql("SELECT count(*) AS n FROM users WHERE lower(username) = lower(?)", [first])
    assert.equal(Number(n), 1)
  }
})
