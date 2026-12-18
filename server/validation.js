export { PASSWORD_MAX_BYTES, validatePassword } from "../src/utils/passwordPolicy.js"

// Only real strings are accepted; anything else (null, objects, numbers) is
// treated as missing instead of being coerced into "null" or "[object Object]".
export function sanitizeUsername(username = "") {
  return typeof username === "string" ? username.trim() : ""
}

export function sanitizePassword(password = "") {
  return typeof password === "string" ? password : ""
}

export function validateUsername(username) {
  if (!username) return "Username is required."
  if (username.length < 3) return "Username must be at least 3 characters."
  if (username.length > 24) return "Username must be 24 characters or less."
  return ""
}
