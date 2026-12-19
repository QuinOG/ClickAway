import { test } from "node:test"
import assert from "node:assert/strict"
import { postgresTls } from "../server/db/tls.js"

test("Postgres requires verified TLS except explicit local development", () => {
  for (const query of ["sslmode=disable", "ssl=false", "sslmode=require", "sslrootcert=file", "host=localhost"]) {
    assert.throws(() => postgresTls(new URL("postgres://db.example/game?" + query)), /overrides/)
  }
  assert.equal(postgresTls(new URL("postgres://127.0.0.1/test?sslmode=disable")), false)
  assert.equal(postgresTls(new URL("postgres://db.example/game")).rejectUnauthorized, true)
  assert.match(postgresTls(new URL("postgres://sample.pooler.supabase.com/game")).ca.toString(), /BEGIN CERTIFICATE/)
})
