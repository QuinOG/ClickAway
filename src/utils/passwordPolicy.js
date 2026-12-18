import { dictionary } from "@zxcvbn-ts/language-common"

export const PASSWORD_MIN_LENGTH = 8
// bcrypt ignores bytes beyond this point, even in a multibyte character.
export const PASSWORD_MAX_BYTES = 72
export const PASSWORD_GUIDANCE = `Use at least ${PASSWORD_MIN_LENGTH} characters and a symbol like ! or #.`

const commonPasswords = new Set(dictionary["passwords-common"])

export function validatePassword(password) {
  if (typeof password !== "string" || !password) return "Password is required."
  if (password.length > PASSWORD_MAX_BYTES || new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) {
    return "Password exceeds 72 bytes. Some characters use more than one byte."
  }
  if (Array.from(password).length < PASSWORD_MIN_LENGTH) return PASSWORD_GUIDANCE
  if (!/[\p{P}\p{S}]/u.test(password)) return "Add a symbol like ! or #."

  // Compare common variants without changing the password used for hashing.
  const candidate = password.trim().toLowerCase()
  const withoutSymbols = candidate.replace(/[\p{P}\p{S}]/gu, "")
  if (
    commonPasswords.has(candidate) ||
    commonPasswords.has(withoutSymbols) ||
    /^(?:password|p@ssw0rd|qwerty|letmein|clickaway)[0-9\p{P}\p{S}]*$/u.test(candidate)
  ) {
    return "This password is too common. Choose a different one."
  }
  return ""
}
