import pool from "./db/pgPool.js"
import { metricRateLimiter } from "./requestLimits.js"
import { SOURCES, EVENTS } from "../src/constants/launch.js"

export function installMetrics(app, requireAuth) {
  // Count by first visit date, without a user, cookie or device identifier.
  app.post("/api/count", metricRateLimiter, async (req, res) => {
    const { source, event, age } = req.body ?? {}
    if (!SOURCES.includes(source) || !EVENTS.includes(event) || !Number.isInteger(age) || age < 0 || age > 6) {
      return res.status(400).json({ error: "Invalid counter." })
    }
    await pool.query(`INSERT INTO launch_counts (day, source, event)
      VALUES ((now() AT TIME ZONE 'UTC')::date - ?::integer, ?, ?)
      ON CONFLICT (day, source, event) DO UPDATE SET total = launch_counts.total + 1`, [age, source, event])
    res.status(204).end()
  })

  app.get("/api/admin/launch", requireAuth, async (req, res) => {
    if (req.auth.role !== "admin") return res.status(403).json({ error: "Admin access required." })
    const rows = await readLaunchCounts()
    res.json({ rows })
  })
}

export async function readLaunchCounts() {
  const [rows] = await pool.query(`SELECT source, event, sum(total)::int AS total,
        sum(CASE WHEN day < (now() AT TIME ZONE 'UTC')::date - 1 THEN total ELSE 0 END)::int AS mature
      FROM launch_counts WHERE day >= (now() AT TIME ZONE 'UTC')::date - 29
      GROUP BY source, event ORDER BY source`)
  return rows
}
