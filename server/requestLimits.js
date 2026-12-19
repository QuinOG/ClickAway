import { createHmac } from "node:crypto"
import { ipKeyGenerator } from "express-rate-limit"
import pool from "./db/pgPool.js"
import { sanitizeUsername } from "./validation.js"

const ip = (req) => ipKeyGenerator(req.ip || req.socket.remoteAddress)
const account = (req) => sanitizeUsername(req.body?.username).toLowerCase()
const player = (req) => String(req.auth.userId)

// One atomic counter across all functions. PostgreSQL owns both the clock and
// the reset so two simultaneous requests cannot claim the same last slot.
function limit(scope, max, key = ip, seconds = 900) {
  return async (req, res, next) => {
    const bucket = createHmac("sha256", process.env.JWT_SECRET)
      .update(scope + ":" + key(req)).digest("hex")
    const [[row]] = await pool.query(`
      WITH expired AS (
        DELETE FROM request_limits WHERE bucket IN (
          SELECT bucket FROM request_limits WHERE expires_at <= now() AND bucket <> ?
          ORDER BY expires_at LIMIT 8 FOR UPDATE SKIP LOCKED
        )
      )
      INSERT INTO request_limits AS r (bucket, hits, expires_at)
        VALUES (?, 1, now() + make_interval(secs => ?))
      ON CONFLICT (bucket) DO UPDATE SET
        hits = CASE WHEN r.expires_at <= now() THEN 1 ELSE r.hits + 1 END,
        expires_at = CASE WHEN r.expires_at <= now() THEN excluded.expires_at ELSE r.expires_at END
      RETURNING hits, greatest(1, ceil(extract(epoch FROM expires_at - now())))::int AS retry`,
    [bucket, bucket, seconds])
    if (row.hits <= max) return next()
    res.set("Retry-After", String(row.retry))
    console.warn("Request limit reached", scope)
    res.status(429).json({ error: "Too many attempts. Try again in " + row.retry + " seconds.", retryAfter: row.retry })
  }
}

export const guestRateLimiter = limit("new-guest", 60)
export const signupRateLimiter = limit("signup", 40)
export const loginRateLimiter = [limit("login-ip", 20), limit("login-account", 10, account)]
export const recoveryRateLimiter = [limit("reset-ip", 12), limit("reset-account", 6, account)]
export const codeRateLimiter = limit("code", 6, player)
export const supportRateLimiter = limit("support", 5, player)
export const roundRateLimiter = limit("round", 120, player, 300)
export const guestRoundLimiter = limit("guest-round", 120, (req) => String(req.guest.id), 300)
export const metricRateLimiter = limit("counts", 600, ip, 300)
