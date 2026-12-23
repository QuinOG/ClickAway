import assert from "node:assert/strict"
import test from "node:test"
import { dailyChallenge, readChallenge, rematch, scoreLink } from "../src/features/game/scoreChallenge.js"

test("score links round trip, including zero, and legacy streak links stay distinct", () => {
  for (const score of [0, 42, 645, 99999]) {
    const url = new URL(scoreLink("https://example.org", score))
    assert.deepEqual(readChallenge(url.search), { target: score, kind: "score" })
  }
  assert.deepEqual(readChallenge("?goal=15"), { streak: 15, kind: "streak" })
  for (const query of ["", "?goal=1000", "?score=-1", "?score=1e6", "?score=12345678"]) {
    assert.equal(readChallenge(query).target, 645)
  }
})

test("daily target rolls over at UTC midnight for all players", () => {
  const first = dailyChallenge(new Date("2026-12-22T00:00:00Z"))
  assert.deepEqual(first, dailyChallenge(new Date("2026-12-22T18:59:59-05:00")))
  assert.notEqual(first.target, dailyChallenge(new Date("2026-12-23T00:00:00Z")).target)
  assert.deepEqual(readChallenge("?daily=1", first), { ...first, kind: "daily" })
})

test("rematch requires beating the score and offers reachable personal goals", () => {
  assert.match(rematch(620, 510, 645), /26 points/)
  assert.match(rematch(645, 645, 645), /1 point /)
  assert.match(rematch(646, 620, 645), /You beat/)
  assert.match(rematch(370, 240, 645), /371/)
})
