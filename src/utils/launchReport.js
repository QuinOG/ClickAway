import { SOURCES, EVENTS } from "../constants/launch.js"

function decision(stats) {
  if (stats.start_error || stats.save_error) return "Check reported failures before expanding."
  if (stats.visit >= 30 && stats.start < stats.visit * 0.6) return "Check the link and first tap in the source app."
  if (stats.start >= 20 && stats.finish < stats.start * 0.8) return "Review round exits and missing confirmations."
  if (stats.finish < 20) return "Collect 20 finishes before judging repeat play."
  if (stats.replay < stats.finish * 0.4) return "Find out why players stop after one round."
  if (stats.eligible >= 30 && stats.returned < stats.eligible * 0.15) return "Test a rematch tomorrow before widening the audience."
  if (stats.eligible < 30) return "Try another small group and wait for 30 eligible finishes."
  return "Repeat this test with one new group."
}

// A browser can move between guest and account play. The counters have no
// persistent visitor ID, so rates are directional and may even exceed 100%.
export function launchReport(rows) {
  const blank = source => ({
    source, ...Object.fromEntries(EVENTS.map(event => [event, 0])), eligible: 0, returned: 0,
  })
  const all = blank("All traffic")
  const channels = new Map()
  for (const { source, event, total, mature } of rows) {
    if (!SOURCES.includes(source) || !EVENTS.includes(event)) continue
    if (!channels.has(source)) channels.set(source, blank(source))
    for (const stats of [channels.get(source), all]) {
      stats[event] += Number(total)
      if (event === "first_day_finish") stats.eligible += Number(mature)
      if (event === "return") stats.returned += Number(mature)
    }
  }
  return [all, ...Array.from(channels.values()).sort((a, b) => b.replay - a.replay || b.finish - a.finish)]
    .map(stats => ({ ...stats, advice: decision(stats) }))
}
