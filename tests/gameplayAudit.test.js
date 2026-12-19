import assert from "node:assert/strict"
import test from "node:test"
import { calculateRoundRewards, isRaceableReplay, simulateRound } from "../server/roundRewards.js"
import { createGeometrySimulation, fitArenaDimensions, normalizeArenaDimensions } from "../src/game/engine/roundGeometry.js"
import { applyRoundToDrillStats, normalizeDrillStats } from "../src/utils/drillStatsUtils.js"

test("logical dimensions fit the same bounds the server accepts", () => {
  for (const width of [2000, 2001, 2560, 3840]) {
    const arena = fitArenaDimensions(width, 96)
    assert.deepEqual(arena, { arenaWidth: 2000, arenaHeight: 120 })
    assert.deepEqual(normalizeArenaDimensions(arena.arenaWidth, arena.arenaHeight), arena)
  }
})

function smallArena(id, rulesVersion = 2, rng = Math.random) {
  return createGeometrySimulation({
    arenaWidth: 320, arenaHeight: 440, rng,
    roundRules: {
      id, rulesVersion, initialButtonSize: 100, shrinkFactor: 0.95, minButtonSize: 10,
      equippedPowerups: ["freeze_movement", "magnet_center", "size_boost"].map((effectType) => ({ id: effectType, effectType })),
    },
  })
}

test("Grow stays inside all four corners and overlapping holds keep the later expiry", () => {
  for (const x of [0, 0.9999]) for (const y of [0, 0.9999]) {
    const coords = [x, y]
    const geometry = smallArena("normal", 2, () => coords.shift())
    geometry.applyHit(100)
    const { position, buttonSize } = geometry.applyPowerup("size_boost", 150)
    assert.ok(position.x >= 0 && position.x + buttonSize <= 320)
    assert.ok(position.y >= 0 && position.y + buttonSize <= 440)
    geometry.applyPowerup("freeze_movement", 200)
    assert.equal(geometry.applyPowerup("magnet_center", 300).freezeMovementUntilMs, 1200)
    assert.equal(geometry.applyPowerup("freeze_movement", 400).freezeMovementUntilMs, 1400)
  }
})

test("only current small Casual arenas use the new target floor", () => {
  for (const [mode, version, floor] of [["normal", 2, 22], ["normal", 1, 10], ["hard", 2, 10]]) {
    const g = smallArena(mode, version)
    for (let i = 0; i < 60; i++) g.applyHit(i * 100)
    assert.equal(g.getState().buttonSize, floor)
  }
})

test("a ghost must reproduce its stored score under a supported timed ruleset", () => {
  for (const modeId of ["normal", "hard"]) {
    const replay = {
      modeId, seed: 123, events: [{ type: "hit", t: 300, x: 400, y: 300 }], score: 2,
      loadoutSnapshot: { arenaWidth: 800, arenaHeight: 600, rulesVersion: 2 },
    }
    assert.equal(isRaceableReplay(replay), true)
    assert.equal(isRaceableReplay({ ...replay, score: 1 }), false)
    assert.equal(isRaceableReplay({ ...replay, modeId: "easy" }), false)
    assert.equal(isRaceableReplay({ ...replay, drillId: "accuracy_shooter" }), false)
    assert.equal(isRaceableReplay({ ...replay, loadoutSnapshot: { ...replay.loadoutSnapshot, rulesVersion: 3 } }), false)
  }
})

test("empty sprints and short accuracy attempts cannot lock in a record", () => {
  let stats = normalizeDrillStats({ reaction_sprint: { bestMetric: 0, lastMetric: null } })
  for (const [avgReactionMs, expected] of [[null, null], [350, 350], [410, 350], [320, 320]]) {
    stats = applyRoundToDrillStats(stats, "reaction_sprint", { hits: 11, avgReactionMs })
    stats = normalizeDrillStats(JSON.parse(JSON.stringify(stats)))
    assert.equal(stats.reaction_sprint.bestMetric, expected)
  }
  for (const hits of [0, 1, 10]) {
    assert.equal(applyRoundToDrillStats({}, "reaction_sprint", { hits, avgReactionMs: 120 }).reaction_sprint.bestMetric, null)
  }
  const accuracy = (hits, misses) => applyRoundToDrillStats({}, "accuracy_shooter", { hits, misses }).accuracy_shooter
  assert.equal(accuracy(1, 0).bestMetric, null)
  assert.equal(accuracy(8, 2).bestMetric, 80)
})

test("inactive placements earn zero and hit nine no longer removes a twelve point penalty", () => {
  const rewards = Array.from({ length: 16 }, (_, hits) => calculateRoundRewards({
    hits, modeId: "hard", score: hits, bestStreak: hits, misses: 0,
  }))
  assert.equal(rewards[0].placementMatchScore, 0)
  assert.ok(rewards[1].placementMatchScore < rewards[10].placementMatchScore)
  assert.ok(rewards[9].baseRankDelta - rewards[8].baseRankDelta <= 2)
})

test("a boosted round can finish at the last legal click but never accept an extra click", () => {
  const events = Array.from({ length: 400 }, (_, i) => ({ type: i < 10 ? "hit" : "miss", t: i * 80 }))
  events.splice(100, 0, { type: "powerup", powerupId: "time_boost", t: 7999 })
  const result = simulateRound(events, "normal", { loadoutSnapshot: { powerupIds: ["time_boost"] } })
  assert.equal(result.valid, true, result.reason)
  assert.equal(result.roundEndMs, 31920)
  assert.equal(simulateRound([...events, { type: "miss", t: 32000 }], "normal").valid, false)
})
