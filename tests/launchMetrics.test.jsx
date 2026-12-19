import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { countStep, setCountsEnabled } from "../src/services/launchMetrics.js"

const day = 86400000
const events = () => fetch.mock.calls.map(([, options]) => JSON.parse(options.body))

beforeEach(() => {
  vi.stubEnv("MODE", "development")
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }))
  vi.spyOn(Date, "now").mockReturnValue(1000 * day)
  localStorage.clear()
  history.replaceState({}, "", "/guest?utm_source=discord&private=ignored")
})

afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

test("one coarse source per seven day window and one return on the next UTC day", () => {
  for (const step of ["visit", "start", "finish", "goal_missed", "return", "start", "finish", "goal_met"]) countStep(step)
  history.replaceState({}, "", "/guest?utm_source=reddit")
  Date.now.mockReturnValue(1001 * day)
  for (const step of ["visit", "return", "return"]) countStep(step)
  expect(events().map(e => e.event)).toEqual(["visit", "start", "finish", "first_day_finish", "goal_missed", "replay", "return"])
  expect(events().at(-1)).toEqual({ source: "discord", age: 1, event: "return" })
  for (const [url, options] of fetch.mock.calls) {
    expect(url).toBe("/api/count")
    expect(options.referrerPolicy).toBe("no-referrer")
    expect(options.credentials).toBe("omit")
    expect(options.body).not.toContain("private")
  }
  Date.now.mockReturnValue(1007 * day)
  countStep("visit")
  expect(events().at(-1)).toEqual({ source: "reddit", age: 0, event: "visit" })
})

test("unknown sources are discarded, later finishes and privacy signals do not inflate returns", () => {
  history.replaceState({}, "", "/guest?utm_source=private")
  countStep("visit")
  Date.now.mockReturnValue(1001 * day)
  countStep("finish")
  countStep("return")
  expect(events()).toEqual([{ event: "visit", source: "direct", age: 0 }, { event: "finish", source: "direct", age: 1 }])
  setCountsEnabled(false)
  countStep("visit")
  expect(localStorage.getItem("clickaway.launch.v1")).toBeNull()
  setCountsEnabled(true)
  vi.stubGlobal("navigator", { globalPrivacyControl: true })
  countStep("visit")
  vi.stubGlobal("navigator", { doNotTrack: "1" })
  countStep("visit")
  expect(fetch).toHaveBeenCalledTimes(2)
})
