# Database Migrations

**`initializeSchema()` in `server/playerMysqlDatabase.js` and the numbered Supabase
migrations must stay aligned.** By default the server creates or updates its schema on
boot. A deployment using a restricted runtime role instead sets
`DB_AUTO_MIGRATE=false`, applies the numbered migrations through Supabase first, and
only verifies the required tables at startup.

The old MySQL schema snapshot (`clickaway.sql`) was removed from the tree and lives in
git history. Migrations `001` through `008` are historical MySQL-era patches kept for
reference only. Migrations `009` and later are the active Supabase
bootstrap and infrastructure migrations. Keep those files aligned with
`initializeSchema()` whenever the runtime schema changes.

`server/data/migrations/` contains both the superseded MySQL-era patches (`001`–`008`)
and the active Supabase migrations (`009` and later).

## Applied Status Ledger

Last reviewed: `2026-07-13`

| Migration | Purpose | Local | Staging | Production | Reversible |
| --- | --- | --- | --- | --- | --- |
| `001_add_round_reaction_metrics.sql` | Add `round_history.avg_reaction_ms` and `round_history.best_reaction_ms` | Unverified | Unknown / not tracked | Unknown / not tracked | Manual only. Safe to reverse with `ALTER TABLE ... DROP COLUMN` only after confirming no dependent code or data needs remain. |
| `003_add_ranked_state.sql` | Add ranked-system versioning, placement tracking, and demotion protection columns to `users` | Unverified | Unknown / not tracked | Unknown / not tracked | Manual only. Safe to reverse with `ALTER TABLE ... DROP COLUMN` only after confirming ranked placement data is no longer needed. |
| `004_add_build_walkthrough_status.sql` | Add `users.build_walkthrough_status` so first-time Armory onboarding is synced per account | Unverified | Unknown / not tracked | Unknown / not tracked | Manual only. Safe to reverse with `ALTER TABLE ... DROP COLUMN` only after confirming walkthrough progress is no longer needed. |
| `008_add_seen_unlock_part_ids.sql` | Add `users.seen_unlock_part_ids_json` so the Armory unlock ceremony plays once per part per account | Unverified | Unknown / not tracked | Unknown / not tracked | Manual only. Safe to reverse with `ALTER TABLE ... DROP COLUMN` only after confirming ceremony seen-state is no longer needed. |

## Supabase MCP Applied Status

The current target project (`podvigrqjcqmwydobehv`) was initialized through the
project-scoped Supabase MCP connection on `2026-07-13`. The environment classification
(development, staging, or production) is intentionally not inferred here.

| Remote version | Migration | Status |
| --- | --- | --- |
| `20260713211727` | `bootstrap_clickaway_schema` / `009_supabase_postgres_bootstrap.sql` | Applied |
| `20260713211800` | `add_clickaway_foreign_key_indexes` / `010_add_clickaway_foreign_key_indexes.sql` | Applied |
| `20260713212124` | `create_clickaway_app_role` / `011_create_clickaway_app_role.sql` | Applied; login password is stored only in the ignored local `.env` connection string |
| Verified 2026-12-18 | `012_add_consumed_round_tokens.sql` | Table present |
| Verified 2026-12-18 | `013` through `015` | Required columns and username index present |
| Applied 2026-12-18 | `016_add_pilot_portrait_profile_images.sql` | Five pilot rows verified |
| Applied 2026-12-18 | `017_round_receipts_and_records.sql` | Verified with the application role |
| Applied 2026-12-18 | `018_round_timing.sql` | Verified with the application role |
| Applied 2026-12-18 | `019_round_reaction_count.sql` | Verified nullable integer and insert permission with the application role in production |
| `20261219081023` | `020_launch.sql` | Applied with 021. Verified the live schema and rolled back test writes as the application role. |
| `20261219081023` | `021_server_only.sql` | Applied with 020. Verified row security on all 19 tables and removed browser role grants on tables and sequences. |

## Notes

- The old MySQL snapshot (in git history) already included the reaction metric
  columns, so `001_add_round_reaction_metrics.sql` is only for older databases.
- The repo does not currently track migration application in the database itself.
  Update this file when a migration is applied in a real environment.

## Migration 013 and seasons

Apply `013_add_rank_result_kind.sql` before deploying with DB_AUTO_MIGRATE=false.
initializeSchema adds the same nullable,
checked column; verifySchema requires it. No tables or grants are added. NULL rows
retain legacy History labels. New ranked rounds record placement versus RR.

Seeding the first season and rolling over an ended one serialize under a transaction
advisory lock. While the latest season is running, reads and ranked season writes skip it.
Expired seasons end and contiguous equal-duration successors are created lazily,
including elapsed seasons after downtime. Rating, placement and career records carry
over unchanged. Each season starts with zero rounds, peak and reward until Ranked
is played; only placed ratings contribute to peaks/rewards. Leaderboard records
remain explicitly all-time. Weekly rounds count all history in the last seven days
on the server, independent of pagination. No replay format or validation changes.

## Migration 014: one duel race and non-overlapping rounds

Apply `014_add_duel_race_and_round_window.sql` before deploying with DB_AUTO_MIGRATE=false.
initializeSchema adds the same nullable
columns; verifySchema requires them.

- `challenges.racing_started_at`: the first race start moves a duel from `accepted` to
  `racing`. A restart within 10 seconds is allowed; after that the duel can't be raced
  again. A race still unsubmitted 65 minutes later (tokens last 60) is settled as a loss.
- `users.last_round_ends_at`: the latest end a counted timed round could have had. A
  timed round whose token was issued before that end (1 second slack) is rejected.


## Migration 015: case-insensitive unique usernames

Apply `015_add_username_lower_unique_index.sql` before deploying with DB_AUTO_MIGRATE=false.
initializeSchema already creates this index
(since the case-insensitive signup change), but no migration did, so a migrated database
relied on the signup lookup alone and two signups arriving together could both succeed.
The file's header has a query that finds existing names that differ only by case.

`initializeSchema` now also creates `idx_consumed_round_tokens_user`, which migration 012
already had. `tests/integration/schema.test.js` compares the two schemas.

## Migration 016: pilot portrait profile images

Apply `016_add_pilot_portrait_profile_images.sql` before deploying with DB_AUTO_MIGRATE=false.
It seeds `profile_images` ids 8 to 12, one
per pilot in the free Pilot Portrait (helmet, goggles, hood, knight, headset).
initializeSchema seeds the same rows. No column changes, and no foreign key reads
these rows, so equipping works before the migration runs; the rows keep the reference
table complete.

## Migration 017. Round receipts and records

Apply `017_round_receipts_and_records.sql` before deploying with DB_AUTO_MIGRATE=false.
The nullable columns identify verified rounds and drills and store the original payout
on each consumed token. Old XP earning rounds count toward timed records. Earlier
Practice results stay in History because they cannot be separated from drills.

## Migration 018. Round timing

Apply `018_round_timing.sql` before deploying with DB_AUTO_MIGRATE=false.
Timed rounds store elapsed milliseconds and the time that boosts actually added.
Both columns stay null for untimed rounds and rounds saved before this migration.

## Migration 019. Timed target counts

Apply `019_round_reaction_count.sql` before deploying with DB_AUTO_MIGRATE=false.
Reaction Sprint requires ten timed targets after warmup. Repeated hits on a
stationary target still score points. Older rounds keep a null count and use
their original rule of one timed sample per hit after warmup.

## Migration 020. Launch support

Apply `020_launch.sql` before deploying. It adds session revocation, recovery and duel settings, shared rate limits, a support queue and aggregate launch counts.

## Migration 021. Server access

Apply `021_server_only.sql` as postgres after 020 on the dedicated ClickAway database. It enables row security on the game tables and removes direct browser role privileges. It also changes sequence grants across public and default privileges for future postgres objects. Confirm the database is dedicated and the server uses the role from 011. Follow the [release checklist](../../docs/launch-runbook.md) before deployment.
