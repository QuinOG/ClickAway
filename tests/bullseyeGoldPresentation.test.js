import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
test("the live target has no extra outlines, center guides or timer rings", () => {
  const styles = ["game-feel", "game-play", "game-skin"].map(name =>
    readFileSync(new URL(`../src/styles/${name}.css`, import.meta.url), "utf8")
  ).join("\n")
  assert.doesNotMatch(styles, /\.targetFace|\.goldTargetRing|\.bigCircleButton::(?:before|after)/)
  assert.doesNotMatch(styles, /\.bigCircleButton[^{]*\{[^}]*outline:/)
  assert.match(styles, /\.bigCircleButton\.isGoldTarget \{ filter: sepia/)
})
