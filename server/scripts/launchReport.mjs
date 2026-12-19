// Aggregate reads only. The configured database may differ from the public site.
// Never write an account, report text, credentials or raw response to the kit.
import { mkdir, writeFile } from "node:fs/promises"
import { launchReport } from "../../src/utils/launchReport.js"

const dir = new URL("../../docs/launch.local/", import.meta.url)
const report = { generated: new Date().toISOString(), publicReady: false, schema: false, restricted: false, rows: [] }

async function checkSite() {
  try {
    const read = path => fetch("https://click-away.vercel.app" + path, {
      redirect: "error", signal: AbortSignal.timeout(12000),
    })
    const [ready, guest, image] = await Promise.all([read("/api/ready"), read("/guest"), read("/brand/guest.png")])
    report.publicReady = ready.ok && (await ready.json()).ok === true && guest.ok &&
      (await guest.text()).includes("/brand/guest.png") && image.headers.get("content-type")?.includes("image/png") === true &&
      /frame-ancestors 'none'/.test(guest.headers.get("content-security-policy")) &&
      /no-store/.test(ready.headers.get("cache-control"))
  } catch { report.publicReady = false }
}

async function checkDatabase() {
  let pool
  try {
    pool = (await import("../db/pgPool.js")).default
    const { verifySchema } = await import("../playerMysqlDatabase.js")
    const { readLaunchCounts } = await import("../metrics.js")
    await verifySchema()
    report.schema = true
    const [[permissions]] = await pool.query(`SELECT NOT EXISTS (
      SELECT FROM pg_class c, (VALUES ('anon'::name), ('authenticated'::name)) AS roles(name)
      WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'
      AND (NOT relrowsecurity OR has_table_privilege(roles.name, c.oid,
            'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))
    ) AS restricted`)
    report.restricted = permissions.restricted
    report.rows = launchReport(await readLaunchCounts())
  } catch (error) {
    console.warn("Database check incomplete.", error.code || "Check settings and migrations.")
  } finally { await pool?.end() }
}

await Promise.all([checkSite(), checkDatabase()])
await mkdir(dir, { recursive: true })
await writeFile(new URL("report.js", dir), "window.clickAwayReport = " + JSON.stringify(report) + ";\n")
console.log("Public checks:", report.publicReady, "Configured schema:", report.schema, "Table restrictions:", report.restricted)
for (const stats of report.rows) {
  console.log(stats.source, stats.finish, "finishes,", stats.replay, "second starts.", stats.advice)
}
console.log("Updated docs/launch.local/report.js. Reload the local kit.")
if (!report.publicReady || !report.schema || !report.restricted || !report.rows.length) process.exitCode = 1
