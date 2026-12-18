import test from "node:test"
import assert from "node:assert/strict"

import {
  sanitizeUsername,
  validatePassword,
  validateUsername,
} from "../server/validation.js"

test("F-A03: short username is rejected (signup validation)", () => {
  assert.match(validateUsername("ab"), /at least 3/)
})

test("F-A04: short password is rejected (signup validation)", () => {
  assert.match(validatePassword("tinrai!"), /at least 8/)
})

test("F-A01: valid username and password pass validation (happy path)", () => {
  assert.equal(validateUsername("newuser"), "")
  assert.equal(validatePassword("tinrail!"), "")
})

test("signup rejects common passwords and requires a symbol", () => {
  for (const password of ["Password!", "Password123456!", "P@ssw0rd123456789!", "1234567!", "LetMeIn#", "monkey!1", "football!"]) {
    assert.match(validatePassword(password), /too common/)
  }
  assert.match(validatePassword("12345678"), /symbol/)
  assert.match(validatePassword("tinrail "), /symbol/)
})

test("signup counts Unicode characters and caps bcrypt input in UTF-8 bytes", () => {
  assert.match(validatePassword("🌲".repeat(7)), /at least 8/)
  const atLimit = "Bridge7!Harbor42" + "界".repeat(18) + "ab"
  assert.equal(validatePassword(atLimit), "")
  assert.match(validatePassword(atLimit + "!"), /72 bytes/)
  assert.match(validatePassword("x".repeat(73)), /72 bytes/)
})

test("usernames are trimmed (sanitize)", () => {
  assert.equal(sanitizeUsername("  hey  "), "hey")
})
