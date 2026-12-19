import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { isPointOnButtonForHit } from "../src/game/engine/roundGeometry.js"

test("target interaction effects preserve the replay hit area", () => {
  const css = readFileSync(new URL("../src/styles/components/game.css", import.meta.url), "utf8")
  for (const selector of [".bigCircleButton", ".bigCircleButton:hover", ".bigCircleButton:active"]) {
    const rule = css.slice(css.indexOf(`${selector} {`)).split("}")[0]
    assert.ok(rule.startsWith(`${selector} {`))
    assert.doesNotMatch(rule, /(?:transform|translate|scale)\s*:/)
  }
  // The old active transform put this visibly clickable point outside replay.
  const position = { x: 100, y: 100 }
  assert.equal(isPointOnButtonForHit(105, 105 + .97 * (5 + 4), position, 10), false)
  assert.equal(isPointOnButtonForHit(105, 109, position, 10), true)
})

test("targets appear without a spawn flash or native padding", () => {
  const css = readFileSync(new URL("../src/styles/components/game.css", import.meta.url), "utf8")
  const focus = readFileSync(new URL("../src/features/game/components/arena-focus.css", import.meta.url), "utf8")
  assert.doesNotMatch(css, /targetSpawnCalibrate/)
  assert.match(focus, /\.arena \.bigCircleButton\s*\{[^}]*padding:\s*0;/)
  assert.match(css, /\.gameScreen\.isShaking \.arenaStage\s*\{/)
  assert.doesNotMatch(css, /\.gameScreen\.isShaking \.arena\s*\{/)
})
