import "dotenv/config"

import { parsePositiveIntId } from "./positiveIntId.js"
import { isValidDrillId } from "../src/constants/drillConfig.js"

import bcrypt from "bcryptjs"
import cors from "cors"
import express from "express"
import { fileURLToPath } from "url"
import { dirname, join } from "path"
import { existsSync } from "fs"
import { performance } from "node:perf_hooks"

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

import pool from "./db/pgPool.js"
import { guestRateLimiter, guestRoundLimiter, signupRateLimiter, loginRateLimiter, roundRateLimiter } from "./requestLimits.js"
import { installSupport } from "./support.js"
import { installMetrics } from "./metrics.js"
import { DUEL_MESSAGES } from "../src/constants/duelMessages.js"
import vercelConfig from "../vercel.json" with { type: "json" }

import {
  AUTH_COOKIE_MAX_AGE_MS,
  AUTH_COOKIE_NAME,
  extractCookieToken,
  signAuthToken,
  verifyAuthToken,
} from "./auth.js"
import {
  createGuest,
  registerGuest,
  createUser,
  completeUserRound,
  createChallenge,
  findChallengeById,
  findChallengesForUser,
  findCurrentSeason,
  findLeaderboardPage,
  findReplayById,
  findRoundHistoryPage,
  findUserByUsernameForChallenge,
  findUserProgressByUserId,
  findRoundCompletionContext,
  findRoundReceipt,
  findUserById,
  findUserByUsernameIgnoreCase,
  hasOpenChallengeBetween,
  pruneUserReplays,
  findUserReplays,
  insertRoundReplay,
  applyUserSeasonProgress,
  completeChallenge,
  respondToChallenge,
  startChallengeRace,
  reopenChallengeRace,
  saveUserProgress,
  updateUserPassword,
  initializeSchema,
  verifySchema,
  LEADERBOARD_BOARDS,
} from "./playerMysqlDatabase.js"
import { CURRENT_RULES_VERSION } from "../src/game/engine/roundGeometry.js"
import { calculateRoundRewards, simulateRound, getTokenlessGeometrySeed, isRaceableReplay } from "./roundRewards.js"
import { createRoundSeed, signRoundToken, verifyRoundToken } from "./roundToken.js"
import { createPlayerStateStore } from "./playerStateStore.js"
import { handleExpressError, handleRouteError } from "./routeErrors.js"
import { sanitizePassword, sanitizeUsername, validatePassword, validateUsername } from "./validation.js"
import { DEMO_PLAYER_USERNAMES } from "./demoPlayerNames.js"
import { getDifficultyById } from "../src/constants/gameModesConfig.js"
import { getLevelProgress } from "../src/utils/progressionUtils.js"
import { applyRankedMatchResult } from "../src/utils/rankUtils.js"

const app = express()
// Rate limits key on the client IP. Only trust X-Forwarded-For when a proxy we
// control sets it (Railway sets RAILWAY_ENVIRONMENT); otherwise anyone reaching
// the server directly could rotate that header to dodge the login limit.
// TRUST_PROXY overrides: a hop count (e.g. "1") or "false".
const TRUST_PROXY = process.env.TRUST_PROXY ?? (process.env.VERCEL || process.env.RAILWAY_ENVIRONMENT ? "1" : "false")
app.set("trust proxy", TRUST_PROXY === "false" ? false : Number(TRUST_PROXY) || TRUST_PROXY)
const playerStateStore = createPlayerStateStore()

const PORT = Number(process.env.PORT || 4000)
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173"
// Don't rely solely on NODE_ENV being set correctly by the deployment platform:
// an https:// CLIENT_ORIGIN on its own already implies the cookie must be Secure
// to ever reach the browser over that connection.
const IS_PRODUCTION = process.env.NODE_ENV === "production" || CLIENT_ORIGIN.startsWith("https://")
const JWT_SECRET = process.env.JWT_SECRET || ""
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || "admin"
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || ""
const DB_AUTO_MIGRATE = process.env.DB_AUTO_MIGRATE !== "false"

// Sanity ceilings for server-owned progression numbers. Both rank and level are
// designed to be uncapped in normal play, so these exist only to stop a corrupted
// or malicious payload from producing unbounded/overflowing values.
const MAX_COINS = 10_000_000
const MAX_XP = 10_000_000
const MAX_MMR = 100_000

app.disable("x-powered-by")
app.use((req, res, next) => {
  for (const { key, value } of vercelConfig.headers[0].headers) res.set(key, value)
  if (req.path.startsWith("/api/")) res.set("Cache-Control", "private, no-store")
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && req.get("sec-fetch-site") === "cross-site"
      && req.get("origin") !== CLIENT_ORIGIN) {
    return res.status(403).json({ error: "Use the game site to make this request." })
  }
  next()
})

if (!JWT_SECRET) {
  throw new Error("Missing JWT_SECRET. Set it in your environment before starting the server.")
}

app.use(cors({
  origin: CLIENT_ORIGIN,
  credentials: true,
}))
app.use(express.json({ limit: "64kb" }))

function buildAuthPayload(user) {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    sessionVersion: user.sessionVersion,
  }
}

// The session token lives in an httpOnly cookie (never readable by page JS) instead
// of localStorage + an Authorization header, so it can't be exfiltrated by an XSS
// payload. SameSite=Lax also means the browser won't attach it to cross-site
// fetch/XHR requests, which is the main CSRF vector for a JSON-only API like this one.
function setAuthCookie(response, token) {
  response.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: IS_PRODUCTION,
    sameSite: "lax",
    path: "/",
    maxAge: AUTH_COOKIE_MAX_AGE_MS,
  })
}

function clearAuthCookie(response) {
  response.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: IS_PRODUCTION,
    sameSite: "lax",
    path: "/",
  })
}

// The session cookie is set last, after every read the response needs, so a
// failed login or sign-up can never leave the browser signed in.
async function createAuthResponse(user, response) {
  const progress = await findUserProgressByUserId(user.id)
  setAuthCookie(response, signAuthToken(buildAuthPayload(user), JWT_SECRET))

  return {
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
    },
    progress,
  }
}

function normalizeProgressPayload(body = {}) {
  // Only allow safe client-controlled fields.
  // coins, levelXp, rankMmr, roundHistory, and unlockedAchievementIds are server-owned
  // and never accepted from the client — achievements are recomputed from trusted
  // progress data on every save (see resolveUnlockedAchievementIds).
  return {
    equippedButtonSkinId: body.equippedButtonSkinId,
    equippedArenaThemeId: body.equippedArenaThemeId,
    equippedProfileImageId: body.equippedProfileImageId,
    activeLoadoutId: body.activeLoadoutId,
    savedLoadouts: body.savedLoadouts,
    buildWalkthrough: body.buildWalkthrough,
    seenUnlockPartIds: body.seenUnlockPartIds,
  }
}

function currentSession(request) {
  try {
    return verifyAuthToken(extractCookieToken(request.headers.cookie), JWT_SECRET)
  } catch {
    return null
  }
}

const guestRoutes = new Set(["/api/auth/me", "/api/round/complete", "/api/round/receipt"])

async function requireAuth(request, response, next) {
  const payload = currentSession(request)
  if (!payload) return response.status(401).json({ error: "Invalid or expired authentication token." })
  const user = await findUserById(Number(payload.sub))
  if (!user || user.role !== payload.role || user.sessionVersion !== (payload.sessionVersion ?? 0)) {
    return response.status(401).json({ error: "Session is no longer valid." })
  }
  if (user.role === "guest" && !guestRoutes.has(request.route.path)) {
    return response.status(403).json({ error: "Create an account to use this feature." })
  }
  request.user = user
  request.auth = { userId: user.id, username: user.username, role: user.role }
  next()
}

installSupport(app, requireAuth)
installMetrics(app, requireAuth)

async function seedAdminAccount() {
  if (!ADMIN_PASSWORD) {
    console.log("Admin seed skipped: set ADMIN_PASSWORD in .env to create/update admin.")
    return
  }

  const existingAdmin = await findUserByUsernameIgnoreCase(ADMIN_USERNAME)
  if (existingAdmin && existingAdmin.role !== "admin") {
    throw new Error("ADMIN_USERNAME belongs to a non-admin account. Choose an unused username.")
  }
  if (existingAdmin && await bcrypt.compare(ADMIN_PASSWORD, existingAdmin.passwordHash)) return
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12)

  if (!existingAdmin) {
    await createUser({
      username: ADMIN_USERNAME,
      passwordHash,
      role: "admin",
    })
    console.log(`Admin account created for username "${ADMIN_USERNAME}".`)
    return
  }

  await updateUserPassword({
    id: existingAdmin.id,
    passwordHash,
  })
  console.log(`Admin password refreshed for username "${existingAdmin.username}".`)
}

app.post("/api/round/receipt", requireAuth, roundRateLimiter, async (request, response) => {
  const { modeId, roundToken } = request.body ?? {}
  const userId = request.auth.userId
  if (request.auth.role === "guest" && request.user.role !== "guest") {
    return response.status(401).json({ error: "Guest session ended." })
  }
  const token = verifyRoundToken(roundToken, { userId, modeId }, JWT_SECRET)
  if (!token.valid) return response.status(400).json({ error: token.reason })
  const receipt = await findRoundReceipt(userId, token.roundId)
  if (!receipt) return response.status(202).json({ pending: true })
  const challenge = token.challengeId ? await findChallengeById(token.challengeId) : null
  response.json({
    ...receipt,
    verified: true,
    progress: await findUserProgressByUserId(userId),
    completedChallenge: challenge?.status === "completed" ? challenge : null,
    followUpError: "Save confirmed after reconnecting.",
  })
})

app.get("/api/health", (_request, response) => {
  response.json({ ok: true, revision: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) })
})

app.get("/api/ready", async (_req, res) => {
  try {
    await verifySchema()
    res.json({ ok: true })
  } catch {
    res.status(503).json({ ok: false })
  }
})

// One tap starts a real Casual round. A page view alone never allocates a user.
app.post("/api/guest/start", async (request, response, next) => {
  const session = currentSession(request)
  if (session && session.role !== "guest") {
    const account = await findUserById(Number(session.sub))
    if (account?.role === session.role && account.sessionVersion === (session.sessionVersion ?? 0)) {
      return response.status(409).json({ error: "Already signed in. Reload to play on your account." })
    }
    clearAuthCookie(response)
  }
  if (session?.role === "guest") {
    if (request.body?.guestId != null && session.sub !== String(request.body.guestId)) {
      return response.status(409).json({ error: "Guest session changed. Reload before playing." })
    }
    const guest = await findUserById(Number(session.sub))
    if (guest?.role !== "guest" || guest.sessionVersion !== (session.sessionVersion ?? 0)) {
      clearAuthCookie(response)
      return response.status(401).json({ error: "Guest session ended. Reload to start again." })
    }
    request.guest = guest
    return guestRoundLimiter(request, response, next)
  }
  if (request.body?.guestId) {
    return response.status(401).json({ error: "Guest session expired. Reload to start again." })
  }
  return guestRateLimiter(request, response, next)
}, async (request, response) => {
  const guest = request.guest ?? await createGuest(Date.now() + AUTH_COOKIE_MAX_AGE_MS)
  const seed = createRoundSeed()
  const roundToken = signRoundToken({ userId: guest.id, modeId: "normal", seed }, JWT_SECRET)
  if (!request.guest) setAuthCookie(response, signAuthToken(guest, JWT_SECRET))
  response.json({ guestId: guest.id, roundToken, seed })
})

app.post("/api/auth/signup", signupRateLimiter, async (request, response) => {
  const username = sanitizeUsername(request.body?.username)
  const password = sanitizePassword(request.body?.password)

  const usernameError = validateUsername(username)
  if (usernameError) {
    response.status(400).json({ error: usernameError })
    return
  }

  // seedDemoPlayers.mjs --remove deletes accounts by these names, so a real
  // player must not be able to take one.
  const lowerUsername = username.toLowerCase()
  if (DEMO_PLAYER_USERNAMES.some((name) => name.toLowerCase() === lowerUsername)) {
    response.status(400).json({ error: "That username is reserved." })
    return
  }

  const passwordError = validatePassword(password)
  if (passwordError) {
    response.status(400).json({ error: passwordError })
    return
  }

  let createdUser
  try {
    const existingUser = await findUserByUsernameIgnoreCase(username)
    if (existingUser) {
      response.status(409).json({ error: "That username is already taken." })
      return
    }
    const passwordHash = await bcrypt.hash(password, 12)
    if (request.body?.guestId != null) {
      const session = currentSession(request)
      if (session?.role === "guest" && session.sub === String(request.body.guestId)) {
        createdUser = await registerGuest({ id: Number(session.sub), username, passwordHash, sessionVersion: session.sessionVersion ?? 0 })
      }
      if (!createdUser) {
        return response.status(409).json({ error: "Guest session ended. Reload to check your progress before signing up." })
      }
    } else {
      createdUser = await createUser({ username, passwordHash, role: "player" })
    }
  } catch (error) {
    if (error.code === "23505" && ["users_username_key", "users_username_lower_key"].includes(error.constraint)) {
      response.status(409).json({ error: "That username is already taken." })
    } else {
      handleRouteError(error, response)
    }
    return
  }

  try {
    response.status(201).json(await createAuthResponse(createdUser, response))
  } catch (error) {
    // The account exists at this point, so say so: retrying sign-up would only
    // report the name as taken.
    console.error("Account created, but sign-in after sign-up failed:", error)
    response.status(503).json({
      error: "Your account was created, but we couldn't sign you in. Please log in.",
      code: "account_created",
    })
  }
})

app.post("/api/auth/login", loginRateLimiter, async (request, response) => {
  const username = sanitizeUsername(request.body?.username)
  const password = sanitizePassword(request.body?.password)

  if (!username || !password) {
    response.status(400).json({ error: "Username and password are required." })
    return
  }

  const user = await findUserByUsernameIgnoreCase(username)
  if (!user || user.role === "guest") {
    response.status(401).json({ error: "Invalid username or password." })
    return
  }

  const isValidPassword = await bcrypt.compare(password, user.passwordHash)
  if (!isValidPassword) {
    response.status(401).json({ error: "Invalid username or password." })
    return
  }

  try {
    response.json(await createAuthResponse(user, response))
  } catch (error) {
    handleRouteError(error, response)
  }
})

app.post("/api/auth/logout", async (request, response) => {
  const session = currentSession(request)
  if (session) {
    await pool.query("UPDATE users SET session_version = session_version + 1 WHERE id = ? AND role = ? AND session_version = ?",
      [Number(session.sub), session.role, session.sessionVersion ?? 0])
  }
  clearAuthCookie(response)
  response.status(204).end()
})

app.get("/api/auth/me", requireAuth, async (request, response) => {
  const user = request.user ?? await findUserById(request.auth.userId)
  if (!user || (request.auth.role === "guest" && user.role !== "guest")) {
    response.status(401).json({ error: "Session is no longer valid." })
    return
  }

  try {
    response.json({
      user: {
        id: user.id,
        username: user.role === "guest" ? "Guest" : user.username,
        role: user.role,
      },
      progress: await findUserProgressByUserId(user.id),
    })
  } catch (error) {
    handleRouteError(error, response)
  }
})

app.get("/api/player/state", requireAuth, async (request, response) => {
  const user = request.user ?? await findUserById(request.auth.userId)
  if (!user) {
    response.status(401).json({ error: "Session is no longer valid." })
    return
  }

  try {
    response.json(await playerStateStore.getPlayerState({ user }))
  } catch (error) {
    handleRouteError(error, response)
  }
})

app.get("/api/leaderboard", requireAuth, async (request, response) => {
  const user = request.user ?? await findUserById(request.auth.userId)
  if (!user) {
    response.status(401).json({ error: "Session is no longer valid." })
    return
  }

  try {
    const board = String(request.query?.board || LEADERBOARD_BOARDS.MMR)
    const page = Number(request.query?.page) || 1
    const limit = Number(request.query?.limit) || undefined
    const search = String(request.query?.search || "")
    const view = String(request.query?.view || "top")
    const reverse = String(request.query?.order || "") === "reverse"

    const [leaderboard, season] = await Promise.all([
      findLeaderboardPage({
        board,
        page,
        limit,
        search,
        userId: user.id,
        view,
        reverse,
      }),
      findCurrentSeason(user.id),
    ])

    response.json({
      ...leaderboard,
      season,
    })
  } catch (error) {
    handleRouteError(error, response)
  }
})

app.get("/api/seasons/current", requireAuth, async (request, response) => {
  const user = request.user ?? await findUserById(request.auth.userId)
  if (!user) {
    response.status(401).json({ error: "Session is no longer valid." })
    return
  }

  try {
    response.json({
      season: await findCurrentSeason(user.id),
    })
  } catch (error) {
    handleRouteError(error, response)
  }
})

app.get("/api/replays/:replayId", requireAuth, async (request, response) => {
  const user = request.user ?? await findUserById(request.auth.userId)
  if (!user) {
    response.status(401).json({ error: "Session is no longer valid." })
    return
  }

  try {
    const replayId = parsePositiveIntId(request.params.replayId)
    if (replayId === null) {
      response.status(400).json({ error: "Invalid replayId: expected a positive safe integer." })
      return
    }
    const replay = await findReplayById(replayId)
    if (!replay) {
      response.status(404).json({ error: "Replay not found." })
      return
    }

    if (replay.visibility === "private" && replay.userId !== user.id) {
      response.status(403).json({ error: "Replay is private." })
      return
    }

    if (!isRaceableReplay(replay)) {
      response.status(410).json({ error: "Choose a recent Casual or Ranked run to race." })
      return
    }

    response.json({ replay })
  } catch (error) {
    handleRouteError(error, response)
  }
})

app.get("/api/replays", requireAuth, async (request, response) => {
  const user = request.user ?? await findUserById(request.auth.userId)
  if (!user) {
    response.status(401).json({ error: "Session is no longer valid." })
    return
  }

  try {
    const limit = Number(request.query?.limit) || 10
    response.json({
      replays: (await findUserReplays(user.id, { limit })).filter(isRaceableReplay),
    })
  } catch (error) {
    handleRouteError(error, response)
  }
})

app.get("/api/challenges", requireAuth, async (request, response) => {
  const user = request.user ?? await findUserById(request.auth.userId)
  if (!user) {
    response.status(401).json({ error: "Session is no longer valid." })
    return
  }

  try {
    const role = String(request.query?.role || "all")
    response.json({
      challenges: await findChallengesForUser(user.id, { role }),
    })
  } catch (error) {
    handleRouteError(error, response)
  }
})

app.post("/api/challenges", requireAuth, roundRateLimiter, async (request, response) => {
  const user = request.user ?? await findUserById(request.auth.userId)
  if (!user) {
    response.status(401).json({ error: "Session is no longer valid." })
    return
  }

  try {
    const opponentUsername = String(request.body?.opponentUsername || "").trim()
    const replayId = parsePositiveIntId(request.body?.replayId)
    if (replayId === null) {
      response.status(400).json({ error: "Invalid replayId: expected a positive safe integer." })
      return
    }
    const message = String(request.body?.message || "").trim()

    if (!opponentUsername || !replayId) {
      response.status(400).json({ error: "opponentUsername and replayId are required." })
      return
    }

    if (message && !DUEL_MESSAGES.includes(message)) {
      return response.status(400).json({ error: "Choose a preset duel message." })
    }
    if (DEMO_PLAYER_USERNAMES.some((name) => name.toLowerCase() === user.username.toLowerCase())) {
      return response.status(403).json({ error: "Demo accounts cannot send duels." })
    }
    const opponent = await findUserByUsernameForChallenge(opponentUsername)
    if (!opponent) {
      response.status(404).json({ error: "Opponent not found." })
      return
    }
    if (opponent.id === user.id) {
      response.status(400).json({ error: "You cannot challenge yourself." })
      return
    }

    if (await hasOpenChallengeBetween(user.id, opponent.id)) {
      response.status(409).json({ error: "You already have an open duel with this player." })
      return
    }

    const replay = await findReplayById(replayId)
    if (!replay || replay.userId !== user.id) {
      response.status(400).json({ error: "Replay not found or does not belong to you." })
      return
    }

    if (replay.visibility === "private") {
      response.status(400).json({ error: "Private runs cannot be used for duels. Choose a public run." })
      return
    }

    if (!isRaceableReplay(replay)) {
      response.status(400).json({ error: "Choose a recent Casual or Ranked run that can be replayed." })
      return
    }

    const challenge = await createChallenge({
      challengerUserId: user.id,
      challengerUsername: user.username,
      opponentUserId: opponent.id,
      opponentUsername: opponent.username,
      replayId: replay.id,
      modeId: replay.modeId,
      message,
    })

    response.json({ challenge })
  } catch (error) {
    handleRouteError(error, response)
  }
})

app.post("/api/challenges/:challengeId/respond", requireAuth, async (request, response) => {
  const user = request.user ?? await findUserById(request.auth.userId)
  if (!user) {
    response.status(401).json({ error: "Session is no longer valid." })
    return
  }

  try {
    const challengeId = parsePositiveIntId(request.params.challengeId)
    if (challengeId === null) {
      response.status(400).json({ error: "Invalid challengeId: expected a positive safe integer." })
      return
    }
    const action = String(request.body?.action || "")
    if (action !== "accept" && action !== "decline") {
      response.status(400).json({ error: "action must be accept or decline." })
      return
    }

    const result = await respondToChallenge({
      challengeId,
      userId: user.id,
      action,
    })

    if (!result.ok) {
      response.status(400).json({ error: result.reason })
      return
    }

    response.json({ challenge: result.challenge })
  } catch (error) {
    handleRouteError(error, response)
  }
})

// Duels are completed only by a round started for that duel (see
// /api/round/complete), so one run can't be reused to settle another duel.

app.get("/api/history", requireAuth, async (request, response) => {
  const user = request.user ?? await findUserById(request.auth.userId)
  if (!user) {
    response.status(401).json({ error: "Session is no longer valid." })
    return
  }

  try {
    const page = Number(request.query?.page) || 1
    const limit = Number(request.query?.limit) || undefined
    const historyPage = await findRoundHistoryPage(user.id, { page, limit })
    response.json(historyPage)
  } catch (error) {
    handleRouteError(error, response)
  }
})

app.post("/api/shop/purchase", requireAuth, async (request, response) => {
  const user = request.user ?? await findUserById(request.auth.userId)
  if (!user) {
    response.status(401).json({ error: "Session is no longer valid." })
    return
  }

  try {
    response.json(await playerStateStore.purchaseItem({
      user,
      itemId: request.body?.itemId,
    }))
  } catch (error) {
    handleRouteError(error, response)
  }
})

app.post("/api/shop/equip", requireAuth, async (request, response) => {
  const user = request.user ?? await findUserById(request.auth.userId)
  if (!user) {
    response.status(401).json({ error: "Session is no longer valid." })
    return
  }

  try {
    response.json(await playerStateStore.equipItem({
      user,
      itemId: request.body?.itemId,
    }))
  } catch (error) {
    handleRouteError(error, response)
  }
})

// Reaction metrics are client-measured (they depend on button spawn times the
// server cannot reconstruct yet), so they are display-only stats: sanitized to
// plausible bounds and never fed into rewards or rank.
const MAX_REACTION_MS = 60_000
const ROUND_SUBMIT_CLOCK_SLACK_MS = 5_000

function sanitizeReactionMs(value) {
  if (value === null || value === undefined || value === "") return null
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0) return null
  return Math.min(MAX_REACTION_MS, Math.round(n))
}

app.post("/api/round/start", requireAuth, roundRateLimiter, async (request, response) => {
  // A deleted account keeps a valid cookie until it expires; don't hand it tokens.
  if (!request.user && !(await findUserById(request.auth.userId))) {
    response.status(401).json({ error: "Session is no longer valid." })
    return
  }
  const modeId = String(request.body?.modeId || "")
  const mode = getDifficultyById(modeId)
  if (!mode || mode.id !== modeId) {
    response.status(400).json({ error: "Invalid modeId." })
    return
  }

  // A duel race uses the challenged ghost's seed, so the run can be stored as a
  // replay and compared with the challenger's on the same targets.
  let seed = createRoundSeed()
  let replayId = null
  const rawChallengeId = request.body?.challengeId
  const hasChallengeId = rawChallengeId !== undefined && rawChallengeId !== null && rawChallengeId !== ""
  const challengeId = hasChallengeId ? parsePositiveIntId(rawChallengeId) : null
  if (hasChallengeId && challengeId === null) {
    response.status(400).json({ error: "Invalid challengeId: expected a positive safe integer." })
    return
  }
  if (challengeId) {
    try {
      const challenge = await findChallengeById(challengeId)
      if (
        !challenge
        || challenge.opponentUserId !== Number(request.auth.userId)
        || !["accepted", "racing"].includes(challenge.status)
        || challenge.modeId !== modeId
        || challenge.replaySeed === null
        || !isRaceableReplay(await findReplayById(challenge.replayId))
      ) {
        response.status(400).json({ error: "That duel cannot be raced right now." })
        return
      }
      // The duel's one race starts here, so a losing run can't be dropped and retried.
      if (!(await startChallengeRace(challengeId, Number(request.auth.userId)))) {
        response.status(409).json({ error: "You already started this race. A race you don't finish counts as a loss after an hour." })
        return
      }
      seed = challenge.replaySeed
      replayId = challenge.replayId
    } catch (error) {
      handleRouteError(error, response)
      return
    }
  }

  const roundToken = signRoundToken(
    { userId: request.auth.userId, modeId, seed, challengeId },
    JWT_SECRET
  )

  response.json({ roundToken, seed, ...(challengeId ? { replayId } : {}) })
})

app.post("/api/round/complete", requireAuth, roundRateLimiter, async (request, response) => {
  const startedAt = performance.now()
  const timings = { context: 0, simulate: 0, save: 0, followups: 0, progress: 0 }
  // Apply to every response, including validation and save failures.
  const sendJson = response.json.bind(response)
  response.json = (body) => {
    response.setHeader("Server-Timing", Object.entries({
      ...timings, total: performance.now() - startedAt,
    }).map(([label, duration]) => `${label};dur=${duration.toFixed(2)}`).join(", "))
    return sendJson(body)
  }
  const measure = async (label, operation) => {
    const start = performance.now()
    try {
      return await operation()
    } finally {
      timings[label] = performance.now() - start
    }
  }
  const user = request.user ?? await findUserById(request.auth.userId)
  if (!user) {
    response.status(401).json({ error: "Session is no longer valid." })
    return
  }

  const { modeId, events, loadoutSnapshot, roundToken, seed: clientSeed, arenaWidth, arenaHeight, drillId } = request.body ?? {}
  if (request.auth.role === "guest" && (user.role !== "guest" || modeId !== "normal" || !roundToken)) {
    return response.status(403).json({ error: "Guests can only finish their signed Casual rounds." })
  }
  const mode = getDifficultyById(String(modeId || ""))

  if (!mode || mode.id !== String(modeId || "")) {
    response.status(400).json({ error: "Invalid modeId." })
    return
  }

  const normalizedDrillId = drillId !== undefined && drillId !== null && drillId !== "" ? String(drillId) : null
  if (normalizedDrillId !== null && (mode.id !== "easy" || !isValidDrillId(normalizedDrillId))) {
    response.status(400).json({ error: "Invalid drillId: drills require easy mode and a known drill." })
    return
  }

  if (mode.allowsRankProgression && !roundToken) {
    response.status(400).json({ error: "Ranked rounds require a round token." })
    return
  }

  // A token is what makes a round reward-bearing: it is single-use and binds the
  // seed, mode and start time. Non-ranked rounds without one (for example a
  // ghost-duel race seeded from a replay) are still recorded, but earn nothing.
  let roundSeed = null
  let roundTokenId = null
  let roundTokenChallengeId = null
  let roundTokenIssuedAtMs = null
  if (roundToken) {
    const tokenCheck = verifyRoundToken(String(roundToken), {
      userId: request.auth.userId,
      modeId: String(modeId || ""),
    }, JWT_SECRET)

    if (!tokenCheck.valid) {
      response.status(400).json({ error: tokenCheck.reason })
      return
    }

    // The last event cannot be later than the time that has passed since the
    // token was issued (plus clock slack); otherwise the stream was fabricated.
    const lastEventMs = Array.isArray(events) && events.length > 0 ? Number(events[events.length - 1]?.t) || 0 : 0
    if (lastEventMs > Date.now() - tokenCheck.issuedAtMs + ROUND_SUBMIT_CLOCK_SLACK_MS) {
      response.status(400).json({ error: "Round was submitted before it could have finished." })
      return
    }

    roundSeed = tokenCheck.seed
    roundTokenId = tokenCheck.roundId
    roundTokenChallengeId = tokenCheck.challengeId
    roundTokenIssuedAtMs = tokenCheck.issuedAtMs
  }

  if (normalizedDrillId !== null && roundTokenChallengeId !== null) {
    response.status(400).json({ error: "Duel rounds cannot use training drills." })
    return
  }

  try {
    const currentProgress = await measure("context", () => findRoundCompletionContext(user.id))
    const { hasRankedHistory } = currentProgress
    const playerLevel = getLevelProgress(currentProgress.levelXp).level

    const simulation = await measure("simulate", () => simulateRound(events, modeId, {
      drillId: normalizedDrillId,
      loadoutSnapshot: loadoutSnapshot ?? null,
      playerLevel,
      roundSeed: roundSeed ?? getTokenlessGeometrySeed(clientSeed, arenaWidth, arenaHeight),
      arenaWidth,
      arenaHeight,
    }))
    if (!simulation.valid) {
      response.status(400).json({ error: simulation.reason })
      return
    }

    // A timed round can't be handed in before its timer (plus any Time Boosts)
    // could have run out. Without this, a fresh token could be cashed in at once.
    if (roundTokenIssuedAtMs !== null && simulation.roundEndMs !== null && simulation.roundEndMs !== undefined) {
      const elapsedSinceIssueMs = Date.now() - roundTokenIssuedAtMs
      if (elapsedSinceIssueMs + ROUND_SUBMIT_CLOCK_SLACK_MS < simulation.roundEndMs) {
        response.status(400).json({ error: "Round was submitted before its timer ran out." })
        return
      }
    }

    const { hits, misses, score, bestStreak, bullseyes, goldHits } = simulation
    // Use validated event times, including the same held-target exclusions as Play.
    const avgReactionMs = sanitizeReactionMs(simulation.avgReactionMs)
    const bestReactionMs = sanitizeReactionMs(simulation.bestReactionMs)

    const calculatedRewards = calculateRoundRewards({
      modeId,
      hits,
      misses,
      score,
      bestStreak,
    })
    const { progressionMode, baseRankDelta, placementMatchScore, allowsRankProgression } = calculatedRewards
    const earnedCoins = roundTokenId ? calculatedRewards.earnedCoins : 0
    const earnedXp = roundTokenId ? calculatedRewards.earnedXp : 0

    // Estimate for the history entry; completeUserRound recalculates the ranked
    // result from the locked row and stores the value that actually applied.
    const estimatedRankOutcome = applyRankedMatchResult({
      currentMmr: currentProgress.rankMmr,
      currentRankedState: currentProgress.rankedState,
      hasRankedHistory,
      baseRankDelta,
      placementMatchScore,
      allowsRankProgression,
    })


    const historyEntry = {
      durationMs: simulation.roundEndMs,
      reactionCount: simulation.reactionCount,
      bonusMs: simulation.bonusMs,
      score,
      hits,
      misses,
      bestStreak,
      avgReactionMs,
      bestReactionMs,
      coinsEarned: earnedCoins,
      xpEarned: earnedXp,
      rankDelta: estimatedRankOutcome.appliedRankDelta,
      modeId,
      progressionMode,
      drillId: normalizedDrillId,
      loadoutSnapshot: simulation.loadoutSnapshot,
      playedAtIso: new Date().toISOString(),
    }

    const {
      historyEntry: savedHistoryEntry = null,
      rankOutcome,
      dailyBonusXp = 0,
      dailyGoalRewards = { goals: [], coins: 0, xp: 0 },
    } = await measure("save", () => completeUserRound({
      userId: user.id,
      earnedCoins,
      earnedXp,
      maxCoins: MAX_COINS,
      maxXp: MAX_XP,
      maxMmr: MAX_MMR,
      roundTokenId,
      rankInputs: { hasRankedHistory, baseRankDelta, placementMatchScore, allowsRankProgression },
      fallbackRankState: {
        currentMmr: currentProgress.rankMmr,
        currentRankedState: currentProgress.rankedState,
      },
      countsTowardStats: Boolean(roundTokenId),
      roundWindow: roundTokenIssuedAtMs !== null && Number.isFinite(simulation.roundEndMs)
        ? { startsAtMs: roundTokenIssuedAtMs, endsAtMs: roundTokenIssuedAtMs + simulation.roundEndMs }
        : null,
      historyEntry,
    }))

    const rankDelta = rankOutcome.appliedRankDelta
    const nextRankMmr = rankOutcome.nextMmr

    // A duel race is stored even with no clicks: a zero-score run is a real
    // result and still has to settle the duel.
    // The round and its rewards are committed at this point. If a follow-up write
    // (replay, season, duel) fails, the round is still reported as saved, with a
    // note, instead of telling the player their rewards were lost.
    let replay = null
    let seasonProgress = null
    let completedChallenge = null
    let followUpError = null
    const followupsStartedAt = performance.now()
    try {
      const submittedEvents = (Array.isArray(events) ? events : []).map(pickReplayEvent)
      if (roundSeed !== null && (submittedEvents.length > 0 || roundTokenChallengeId)) {
        replay = await insertRoundReplay({
          userId: user.id,
          username: user.role === "guest" ? "Guest" : user.username,
          visibility: user.role === "guest" ? "private" : "public",
          modeId,
          seed: roundSeed,
          events: submittedEvents,
          // Retain replay geometry in the existing JSON snapshot, without a schema change.
          loadoutSnapshot: { ...simulation.loadoutSnapshot, arenaWidth, arenaHeight, drillId: normalizedDrillId, durationMs: simulation.roundEndMs, bonusMs: simulation.bonusMs, rulesVersion: CURRENT_RULES_VERSION },
          score,
          hits,
          misses,
          bestStreak,
        })
      }


      // Only a round started for a duel (its token names the challenge) can complete it.
      const challengeId = roundTokenChallengeId
      if (challengeId && replay?.id) {
        const completion = await completeChallenge({
          challengeId,
          userId: user.id,
          opponentReplayId: replay.id,
        })
        if (!completion.ok) throw new Error(completion.reason || "Unable to settle duel.")
        completedChallenge = completion.challenge
      }
    } catch (error) {
      console.error("Round saved, but a follow-up write failed:", error)
      followUpError = "Your round was saved, but its replay or duel result couldn't be stored."
      // completeChallenge didn't run, so the duel would expire as a loss.
      if (roundTokenChallengeId && !completedChallenge) {
        try {
          await reopenChallengeRace(roundTokenChallengeId, user.id)
          followUpError = "Your round was saved, but the duel result couldn't be stored. You can race this duel again."
        } catch (reopenError) {
          console.error("Reopening the duel race failed:", reopenError)
        }
      }
    }

    // Old replays are housekeeping: a failure here only logs.
    if (replay?.id) {
      try {
        await pruneUserReplays(user.id)
      } catch (error) {
        console.error("Round saved, but pruning old replays failed:", error)
      }
    }

    // Season credit is independent of the replay, so a replay failure can't skip it.
    try {
      seasonProgress = await applyUserSeasonProgress(user.id, {
        rankMmr: nextRankMmr,
        isRankedRound: progressionMode === "ranked",
        isPlaced: !rankOutcome.nextRankProgress?.isPlacement,
        // The saved row's time (the database's), not the request's.
        playedAt: savedHistoryEntry?.playedAtIso ?? savedHistoryEntry?.playedAt ?? historyEntry.playedAtIso,
      })
    } catch (error) {
      console.error("Round saved, but the season update failed:", error)
      followUpError = followUpError || "Your round was saved, but its season progress couldn't be updated."
    }

    timings.followups = performance.now() - followupsStartedAt

    // Read last, after the replay, season and duel writes, so the response is the
    // newest state this request produced. If even this read fails, the round is
    // still saved; the client refreshes its progress on the next request.
    let progress = null
    try {
      progress = await measure("progress", () => findUserProgressByUserId(user.id))
    } catch (error) {
      console.error("Round saved, but reading progress failed:", error)
    }

    response.json({
      progress,
      verified: Boolean(roundTokenId),
      // Totals include the daily bonus and daily goal rewards, also reported alone.
      bullseyes,
      goldHits,
      earnedCoins: earnedCoins + dailyGoalRewards.coins,
      earnedXp: earnedXp + dailyBonusXp + dailyGoalRewards.xp,
      dailyBonusXp,
      dailyGoalRewards,
      rankDelta,
      rankProgress: {
        previous: rankOutcome.previousRankProgress,
        next: rankOutcome.nextRankProgress,
      },
      replay,
      seasonProgress,
      completedChallenge,
      followUpError,
    })
  } catch (error) {
    handleRouteError(error, response)
  }
})

// Stores only the fields replay playback uses, never the client's extra keys.
function pickReplayEvent(event) {
  const picked = { type: event?.type, t: event?.t }
  if (typeof event?.x === "number") picked.x = event.x
  if (typeof event?.y === "number") picked.y = event.y
  if (typeof event?.powerupId === "string") picked.powerupId = event.powerupId
  return picked
}

app.put("/api/progress", requireAuth, async (request, response) => {
  const user = request.user ?? await findUserById(request.auth.userId)
  if (!user) {
    response.status(401).json({ error: "Session is no longer valid." })
    return
  }

  try {
    const incoming = normalizeProgressPayload(request.body)

    const progress = await saveUserProgress({
      userId: user.id,
      ...incoming,
      providedFields: Object.keys(incoming).filter((key) => incoming[key] !== undefined),
    })

    response.json({ progress })
  } catch (error) {
    handleRouteError(error, response)
  }
})

app.use("/api", (_request, response) => {
  response.status(404).json({ error: "Unknown API route." })
})

const distPath = join(__dirname, "../dist")

if (existsSync(distPath)) {
  app.use(express.static(distPath))
  app.get("/{*splat}", (_request, response) => {
    response.sendFile(join(distPath, "index.html"))
  })
}

app.use(handleExpressError)

// Tests import `app` and call `initializeSchema` themselves; server/index.js
// runs startServer for the real process.
export { app }

export async function startServer() {
  if (DB_AUTO_MIGRATE) {
    await initializeSchema()
  } else {
    await verifySchema()
  }
  await seedAdminAccount()
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Auth server listening on http://0.0.0.0:${PORT}`)
  })
}
