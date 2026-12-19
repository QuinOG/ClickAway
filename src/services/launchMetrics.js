import { SOURCES } from "../constants/launch.js"

const key = "clickaway.launch.v1"
const off = "clickaway.countsOff"

export function countsEnabled() {
  try {
    return navigator.doNotTrack !== "1" && !navigator.globalPrivacyControl && localStorage.getItem(off) !== "1"
  } catch {
    return false
  }
}

export function setCountsEnabled(enabled) {
  localStorage.setItem(off, enabled ? "0" : "1")
  localStorage.removeItem(key)
}

// Best effort only. Never send the URL, a player identifier or a free text field.
// Count each step once in a seven day window, even across signup and reload.
export function countStep(step) {
  if (import.meta.env?.MODE === "test" || !countsEnabled()) return
  try {
    const day = Math.floor(Date.now() / 86400000)
    let record = JSON.parse(localStorage.getItem(key))
    if (!record || day - record.day > 6 || day < record.day) {
      if (step !== "visit") return
      const source = new URLSearchParams(location.search).get("utm_source")
      record = { day, source: SOURCES.includes(source) ? source : "direct", seen: [] }
    }
    const age = day - record.day
    const event = step === "start" && record.seen.includes("finish") ? "replay" : step
    if (event === "return" && (age !== 1 || !record.seen.includes("finish") || record.finishDay !== record.day)) return
    if (record.seen.includes(event)) return
    if (event.startsWith("goal_") && record.seen.some(name => name.startsWith("goal_"))) return
    if (event === "finish") record.finishDay = day
    record.seen.push(event)
    localStorage.setItem(key, JSON.stringify(record))
    fetch("/api/count", {
      method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true, credentials: "omit",
      referrerPolicy: "no-referrer",
      body: JSON.stringify({ event, source: record.source, age }),
    }).catch(() => {})
    if (event === "finish" && age === 0) countStep("first_day_finish")
  } catch {
    // Storage and measurement are optional.
  }
}
