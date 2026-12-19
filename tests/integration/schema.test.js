// R6: a database built from the Supabase migrations (009 onward, applied before a
// DB_AUTO_MIGRATE=false deploy) matches the schema initializeSchema() builds.
import { after, before, test } from "node:test"
import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"

import pg from "pg"

import { startTestServer } from "./helpers/testServer.js"

const MIGRATIONS_DIR = "server/data/migrations"
// 001 to 008 are MySQL-era patches kept for reference (server/data/MIGRATIONS.md).
const FIRST_SUPABASE_MIGRATION = 9

let ctx
let migrated
before(async () => {
  ctx = await startTestServer()
  await ctx.postgres.createDatabase("clickaway_migrated")
  migrated = new pg.Client({ connectionString: ctx.databaseUrl.replace("/clickaway_test?", "/clickaway_migrated?") })
  await migrated.connect()
  // Stand-ins for what every Supabase project already has. 009 revokes access
  // to these, so they must exist; they hold no logic.
  await migrated.query(`
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    END $$;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated;
    CREATE OR REPLACE FUNCTION public.rls_auto_enable() RETURNS void LANGUAGE sql AS 'SELECT';`)
})
after(async () => {
  await migrated?.end()
  await ctx?.close()
})

const COLUMNS_SQL = `SELECT table_name, column_name, data_type, is_nullable,
    -- "DEFAULT NULL" and no default mean the same thing.
    nullif(regexp_replace(coalesce(column_default, ''), '::[a-z ]+', '', 'g'), 'NULL') AS column_default
  FROM information_schema.columns WHERE table_schema = 'public'
  ORDER BY table_name, column_name`
const INDEXES_SQL = `SELECT tablename, regexp_replace(indexdef, 'INDEX \\S+ ON', 'INDEX ON') AS indexdef
  FROM pg_indexes WHERE schemaname = 'public' ORDER BY tablename, indexdef`

const describe = (rows, keys) => rows.map((row) => keys.map((key) => row[key]).join(" | "))

function difference(left, right) {
  const rightSet = new Set(right)
  return left.filter((item) => !rightSet.has(item))
}

test("Supabase migrations apply in order to an empty database, and twice without error", async () => {
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((file) => /^\d{3}_.*\.sql$/.test(file) && Number(file.slice(0, 3)) >= FIRST_SUPABASE_MIGRATION)
    .sort()
  assert.ok(files.length >= 6, files.join(", "))
  for (const round of [1, 2]) {
    for (const file of files) {
      await migrated.query(readFileSync(`${MIGRATIONS_DIR}/${file}`, "utf8")).catch((error) => {
        throw new Error(`${file} failed on pass ${round}: ${error.message}`)
      })
    }
  }
})

test("browser roles have no direct table or sequence privileges, including on future tables", async () => {
  await migrated.query("BEGIN")
  try {
    const unprotected = await migrated.query(`SELECT relname FROM pg_class
      WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND NOT relrowsecurity`)
    assert.deepEqual(unprotected.rows, [])
    await migrated.query("CREATE TABLE future_table (id bigserial PRIMARY KEY)")
    for (const role of ["anon", "authenticated"]) {
      const result = await migrated.query(`SELECT relname FROM pg_class
        WHERE relnamespace = 'public'::regnamespace AND
          ((relkind = 'r' AND has_table_privilege($1, oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER'))
            OR (relkind = 'S' AND has_sequence_privilege($1, oid, 'USAGE, SELECT, UPDATE')))`, [role])
      assert.deepEqual(result.rows, [])
    }
    await migrated.query("SET LOCAL ROLE clickaway_app")
    await migrated.query("INSERT INTO launch_counts (source, event) VALUES ('invite', 'visit')")
    await migrated.query("INSERT INTO request_limits VALUES ('test', 1, now())")
    await migrated.query("SELECT nextval('support_requests_id_seq')")
  } finally {
    await migrated.query("ROLLBACK")
  }
})

test("the migrated schema has the same columns as initializeSchema()", async () => {
  const keys = ["table_name", "column_name", "data_type", "is_nullable", "column_default"]
  const fromCode = describe(await ctx.sql(COLUMNS_SQL), keys)
  const fromMigrations = describe((await migrated.query(COLUMNS_SQL)).rows, keys)
  assert.deepEqual(
    { onlyInInitializeSchema: difference(fromCode, fromMigrations), onlyInMigrations: difference(fromMigrations, fromCode) },
    { onlyInInitializeSchema: [], onlyInMigrations: [] },
  )
})

test("the migrated schema has the same indexes as initializeSchema()", async () => {
  const keys = ["tablename", "indexdef"]
  const fromCode = describe(await ctx.sql(INDEXES_SQL), keys)
  const fromMigrations = describe((await migrated.query(INDEXES_SQL)).rows, keys)
  assert.deepEqual(
    { onlyInInitializeSchema: difference(fromCode, fromMigrations), onlyInMigrations: difference(fromMigrations, fromCode) },
    { onlyInInitializeSchema: [], onlyInMigrations: [] },
  )
})

test("initializeSchema() can run again on an existing database", async () => {
  const consoleLog = console.log
  console.log = () => {}
  try {
    await ctx.db.initializeSchema()
    await ctx.db.verifySchema()
  } finally {
    console.log = consoleLog
  }
})
