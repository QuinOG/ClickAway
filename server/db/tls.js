import { readFileSync } from "node:fs"

// Public CA from https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt
export function postgresTls(url, certificate = "") {
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  const disable = local && url.searchParams.get("sslmode") === "disable"
  for (const key of url.searchParams.keys()) {
    if (disable && key === "sslmode" && url.searchParams.getAll(key).length === 1) continue
    if (/^(ssl|host|service|connectionstring)/i.test(key)) {
      throw new Error("Remove host and SSL overrides from SUPABASE_DB_URL. Use SUPABASE_CA_CERT for a custom CA.")
    }
  }
  if (disable) return false
  const ca = certificate.trim().replace(/\\n/g, "\n")
  if (ca) return { rejectUnauthorized: true, ca }
  if (url.hostname.endsWith(".supabase.com") || url.hostname.endsWith(".supabase.co")) {
    return { rejectUnauthorized: true, ca: readFileSync(new URL("./supabase-root-2021.crt", import.meta.url), "utf8") }
  }
  return { rejectUnauthorized: true }
}
