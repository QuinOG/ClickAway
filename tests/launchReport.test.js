import assert from "node:assert/strict"
import test from "node:test"
import { launchReport } from "../src/utils/launchReport.js"

test("summary compares completed cohorts only and sorts by second starts", () => {
  const summary = launchReport([
    { source: "invite", event: "replay", total: 5, mature: 4 },
    { source: "invite", event: "finish", total: 30, mature: 23 },
    { source: "invite", event: "first_day_finish", total: 25, mature: 20 },
    { source: "invite", event: "return", total: 6, mature: 4 },
    { source: "reddit", event: "replay", total: 9, mature: 7 },
    { source: "reddit", event: "finish", total: 20, mature: 18 },
    { source: "reddit", event: "save_error", total: 1, mature: 0 },
    { source: "unknown", event: "finish", total: 99, mature: 99 },
  ])
  assert.deepEqual(summary.map(row => row.source), ["All traffic", "reddit", "invite"])
  assert.equal(summary[0].finish, 50)
  assert.equal(summary[0].returned, 4)
  assert.equal(summary[0].eligible, 20)
  assert.match(summary[0].advice, /failures/)
  assert.match(summary[2].advice, /stop/)
  assert.match(launchReport([])[0].advice, /Collect/)
})
