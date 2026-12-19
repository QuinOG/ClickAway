import { createHash, randomBytes } from "node:crypto"
import bcrypt from "bcryptjs"
import pool from "./db/pgPool.js"
import { parsePositiveIntId } from "./positiveIntId.js"
import { sanitizeUsername, sanitizePassword, validatePassword } from "./validation.js"
import { codeRateLimiter, recoveryRateLimiter, supportRateLimiter } from "./requestLimits.js"

const digest = (code) => createHash("sha256").update(code).digest("hex")

function adminOnly(req, res, next) {
  if (req.auth.role !== "admin") return res.status(403).json({ error: "Admin access required." })
  next()
}

export function installSupport(app, requireAuth) {
  app.get("/api/account/settings", requireAuth, async (req, res) => {
    const [[row]] = await pool.query("SELECT duels_muted, recovery_hash IS NOT NULL AS protected FROM users WHERE id = ?", [req.auth.userId])
    res.json({ muted: row.duels_muted, hasCode: row.protected })
  })

  app.put("/api/account/duels", requireAuth, async (req, res) => {
    const muted = req.body?.muted
    if (typeof muted !== "boolean") return res.status(400).json({ error: "Choose a duel preference." })
    await pool.query("UPDATE users SET duels_muted = ? WHERE id = ?", [muted, req.auth.userId])
    res.json({ muted })
  })

  app.post("/api/account/code", requireAuth, codeRateLimiter, async (req, res) => {
    const password = sanitizePassword(req.body?.password)
    if (!password || !await bcrypt.compare(password, req.user.passwordHash)) {
      return res.status(401).json({ error: "Check your current password." })
    }
    const code = randomBytes(24).toString("base64url")
    const [rows] = await pool.query(
      "UPDATE users SET recovery_hash = ? WHERE id = ? AND session_version = ? AND password_hash = ? RETURNING id",
      [digest(code), req.user.id, req.user.sessionVersion, req.user.passwordHash])
    if (!rows.length) return res.status(409).json({ error: "Sign in again to create a code." })
    res.json({ code })
  })

  app.post("/api/auth/reset", recoveryRateLimiter, async (req, res) => {
    const name = sanitizeUsername(req.body?.username)
    const code = sanitizePassword(req.body?.code).trim()
    const password = sanitizePassword(req.body?.password)
    const error = validatePassword(password)
    if (error) return res.status(400).json({ error })
    if (!name || code.length !== 32) return res.status(400).json({ error: "Check your username and recovery code." })
    const [rows] = await pool.query(`
      UPDATE users SET password_hash = ?, recovery_hash = NULL, session_version = session_version + 1
      WHERE lower(username) = lower(?) AND recovery_hash = ? AND role <> 'guest'
      RETURNING id`, [await bcrypt.hash(password, 12), name, digest(code)])
    if (!rows.length) return res.status(400).json({ error: "Check your username and recovery code." })
    res.json({ ok: true })
  })

  app.post("/api/support", requireAuth, supportRateLimiter, async (req, res) => {
    const category = req.body?.category
    const details = typeof req.body?.details === "string" ? req.body.details.trim() : ""
    if (!["abuse", "bug", "deletion"].includes(category) || details.length > 600 ||
        (category !== "deletion" && !details)) {
      return res.status(400).json({ error: "Choose a request and include up to 600 characters." })
    }
    const [[row]] = await pool.query(
      "INSERT INTO support_requests (user_id, category, details) VALUES (?, ?, ?) RETURNING id",
      [req.auth.userId, category, details])
    res.status(201).json({ id: row.id })
  })

  app.get("/api/admin/support", requireAuth, adminOnly, async (_req, res) => {
    const [requests] = await pool.query(`
      SELECT s.id, s.user_id, u.username, s.category, s.details, s.submitted_at
      FROM support_requests s JOIN users u ON s.user_id = u.id
      WHERE s.resolved_at IS NULL ORDER BY s.id LIMIT 50`)
    res.json({ requests })
  })

  app.post("/api/admin/support/:id/resolve", requireAuth, adminOnly, async (req, res) => {
    const id = parsePositiveIntId(req.params.id)
    if (!id) return res.status(400).json({ error: "Invalid request." })
    const [rows] = await pool.query(
      "UPDATE support_requests SET resolved_at = now(), details = '' WHERE id = ? AND resolved_at IS NULL RETURNING id", [id])
    if (!rows.length) return res.status(404).json({ error: "Request already closed or unavailable." })
    res.json({ ok: true })
  })
}
