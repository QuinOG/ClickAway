// Starts the real Express app against a throwaway local Postgres 17.
// Each test file runs in its own process (node --test), so each file gets its
// own database and its own copy of the app's rate limiters.
import { mkdtempSync } from "node:fs"
import { rm } from "node:fs/promises"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"

import EmbeddedPostgres from "embedded-postgres"
import jwt from "jsonwebtoken"

import { AUTH_COOKIE_NAME, signAuthToken } from "../../../server/auth.js"
import { buildDrillMode } from "../../../src/constants/drillConfig.js"
import { getDifficultyById } from "../../../src/constants/gameModesConfig.js"
import { createGeometrySimulation, deriveGoldSeed } from "../../../src/game/engine/roundGeometry.js"
import { createSeededRng } from "../../../src/game/engine/seededRng.js"

export const TEST_JWT_SECRET = "integration-test-secret"
export const ARENA = { arenaWidth: 600, arenaHeight: 400 }

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once("error", reject)
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address()
      probe.close(() => resolve(port))
    })
  })
}

export async function startTestServer() {
  const port = await freePort()
  const dataDir = mkdtempSync(join(tmpdir(), "clickaway-pg-"))
  const postgres = new EmbeddedPostgres({
    databaseDir: dataDir,
    port,
    user: "postgres",
    password: "postgres",
    // Let close() handle removal with retries after Windows releases the files.
    persistent: true,
    onLog: () => {},
    onError: () => {},
  })
  await postgres.initialise()
  await postgres.start()
  await postgres.createDatabase("clickaway_test")

  // Set before the app loads. dotenv never overrides a variable that is already
  // set, so the app can't pick up the real database from .env.
  const databaseUrl = `postgres://postgres:postgres@127.0.0.1:${port}/clickaway_test?sslmode=disable`
  process.env.SUPABASE_DB_URL = databaseUrl
  process.env.JWT_SECRET = TEST_JWT_SECRET
  process.env.NODE_ENV = "test"
  process.env.CLIENT_ORIGIN = "http://localhost:5173"
  process.env.TRUST_PROXY = "false"
  if (new URL(process.env.SUPABASE_DB_URL).hostname !== "127.0.0.1") {
    throw new Error("Integration tests must only use the local test database.")
  }

  const { app } = await import("../../../server/app.js")
  const db = await import("../../../server/playerMysqlDatabase.js")
  const { default: pool } = await import("../../../server/db/pgPool.js")
  const consoleLog = console.log
  console.log = () => {}
  try {
    await db.initializeSchema()
  } finally {
    console.log = consoleLog
  }

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance))
  })
  const baseUrl = `http://127.0.0.1:${server.address().port}`

  async function request(method, path, { cookie, body } = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...(cookie ? { cookie } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await response.text()
    let json = null
    try { json = text ? JSON.parse(text) : null } catch { json = text }
    return { status: response.status, body: json, headers: response.headers }
  }

  async function sql(text, params = []) {
    const [rows] = await pool.query(text, params)
    return rows
  }

  let userCounter = 0
  // Creates a player directly, skipping the signup rate limit and bcrypt cost.
  async function createPlayer({ coins = 0, prefix = "player" } = {}) {
    userCounter += 1
    const user = await db.createUser({
      username: `${prefix}${userCounter}_${process.pid}`.slice(0, 20),
      passwordHash: "not-a-real-hash",
    })
    if (coins) await sql("UPDATE users SET coins = ? WHERE id = ?", [coins, user.id])
    return { ...user, cookie: cookieFor(user) }
  }

  function cookieFor(user, { secret = TEST_JWT_SECRET, expiresInSeconds } = {}) {
    const token = expiresInSeconds === undefined
      ? signAuthToken({ id: user.id, username: user.username, role: user.role ?? "player" }, secret)
      : jwt.sign({ sub: String(user.id), username: user.username, role: "player" }, secret, { expiresIn: expiresInSeconds })
    return `${AUTH_COOKIE_NAME}=${encodeURIComponent(token)}`
  }

  async function close() {
    await new Promise((resolve) => server.close(resolve))
    await pool.end()
    await postgres.stop()
    // Windows can briefly hold the directory open after Postgres exits.
    await rm(dataDir, { recursive: true, force: true, maxRetries: 6, retryDelay: 100 })
  }

  return { baseUrl, databaseUrl, postgres, request, sql, db, createPlayer, cookieFor, close }
}

// Moves a round token's issue time into the past, as if the round had been
// played for that long. Timed rounds can't be submitted before their timer ends.
export function backdateRoundToken(roundToken, seconds) {
  const { iat, exp, ...payload } = jwt.decode(roundToken)
  return jwt.sign({ ...payload, iat: iat - seconds, exp: exp - seconds }, TEST_JWT_SECRET)
}

// Builds hits that land on the seeded target, the way a real client would.
export function buildHitEvents({ modeId, seed, hits, drillId, spacingMs = 300 }) {
  const rules = buildDrillMode(drillId, getDifficultyById(modeId))
  const geometry = createGeometrySimulation({
    roundRules: rules,
    ...ARENA,
    rng: createSeededRng(seed),
    goldRng: createSeededRng(deriveGoldSeed(seed)),
  })
  const events = []
  for (let index = 0; index < hits; index += 1) {
    const { position, buttonSize } = geometry.getState()
    const t = (index + 1) * spacingMs
    events.push({
      type: "hit",
      x: Math.round((position.x + buttonSize / 2) * 100) / 100,
      y: Math.round((position.y + buttonSize / 2) * 100) / 100,
      t,
    })
    geometry.applyHit(t)
  }
  return events
}
