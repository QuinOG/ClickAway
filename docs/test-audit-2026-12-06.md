# Test audit and test plan, 2026-12-06

Revision audited: `main` at `7c8b503` (same tree as `audit-fixes` at `f19b207`).
Method: the `test-code` skill. Risk ranking, test quality review, then a plan that maps each rule to a case or a named gap.

## Summary

The fast suites pass and cover game math well. The server's most important rules are tested only through copies of source code run against fake databases. No test sends a real HTTP request through the real Express app. No test runs the real SQL. The browser suite has 12 failures that nobody saw, because nothing runs it routinely and there is no CI.

The highest risks with no real test are:

1. A route accepting a request without a valid session.
2. A shop purchase or round payout happening twice under concurrent requests.
3. Schema setup and migrations drifting from what the code expects.

## Current state (executed 2026-12-06)

| Suite | Command | Result |
| --- | --- | --- |
| Node unit | `npm run test:unit` | 304 of 304 passed |
| UI (jsdom) | `npx vitest run` from `C:\` | 52 files, 390 of 390 passed |
| Lint | `npx eslint .` | No errors |
| Browser, assertion specs only | `npx playwright test release-matrix visual-cohesion armory-fits-screen history-chart-fits ladder-phone-controls lobby-modes-fit profile-text-fits` | 146 passed, 12 failed |
| Browser, all specs | `npm run test:browser` | Not run. `cleanup.spec.js` and the `zz-*` capture specs write screenshots into `docs/` and `test-results/` |
| CI | none | No `.github/workflows` directory exists |

### Browser failures

| Test | Cause | Kind |
| --- | --- | --- |
| `release-matrix.spec.js:213` Armory install and factory reset | Clicking a part card now selects it. Installing needs the separate install button (`ArmoryPartsGallery.jsx:288`). | Stale test |
| `release-matrix.spec.js:247` error duel state | The duels error button is now "Reload duels" (commit `544a85b`). The test looks for `/retry/i`. | Stale test |
| `visual-cohesion.spec.js`, 10 scenes | Baselines date from 2026-11-18. Later UI changes, including the unslop pass `1a307d9`, changed up to 15% of pixels on mobile play. | Baselines need human review |

### Line coverage, node unit suite

Measured with `node --test --experimental-test-coverage`. Code run through `vm` slices is not counted, so `server/index.js` does not appear at all.

| File | Lines | Functions |
| --- | --- | --- |
| `server/playerMysqlDatabase.js` | 17.5% | 13.5% |
| `server/playerStateStore.js` (shop purchase and equip) | 37.3% | 87.5% |
| `server/db/pgPool.js` | 55.3% | 12.5% |
| `server/roundRewards.js` | 97.6% | 100% |
| `src/game/engine/roundEngine.js` | 99.3% | 100% |
| All measured files | 72.0% | 76.9% |

The UI suite has no coverage tool installed (`@vitest/coverage-v8` is absent).

## Findings on the existing tests

**Q1. Server routes are tested through copied source, not the app.** 15 test files cut a slice of `server/index.js` or `server/playerMysqlDatabase.js` by text markers and run it in `vm` with stubbed dependencies. `requireAuth` is stubbed as `{}`, so these tests never check that a route requires a session. They also skip JSON parsing, rate limits, error middleware and the real `pg` shim. The cause is structural. `server/index.js` builds the app and calls `listen` at import time, so a test can't import it.

**Q2. SQL is checked by string matching.** For example, `duelsDatabase.test.jsx` asserts that the SQL text contains `racing_started_at < now() - interval '65 minutes'`. A typo in a column name would still pass. On 2026-12-06 I ran the duel-race SQL against an in-memory Postgres (PGlite). It behaved correctly, but that check is not in the repo.

**Q3. Concurrency is never tested.** Purchases, round submits, signups and duel starts depend on row locks, unique indexes and conditional updates. No test runs two requests at once.

**Q4. The browser suite mocks the whole API.** `tests/e2e/fixtures.js` answers every `/api` call in the browser. That makes the UI checks fast and stable. It also means no test catches a mismatch between what the client sends and what the server accepts.

**Q5. Capture scripts are mixed into the browser test suite.** 27 of the 38 specs are `zz-*` screenshot scripts from UI polish rounds. Eight have no assertions. `cleanup.spec.js` writes into `docs/feature-improvement/shots/`. All of them run under `npm run test:browser` and `npm run test:release`, which makes the release gate slow and gives it side effects.

**Q6. Some tests assert on source text.** Six files read source files and match strings, such as `experienceCohesion.test.js` checking that help copy says "Ladder". That is fine for copy rules. It is weak evidence for behavior.

**Q7. What works well.** The round engine, geometry, ghost replay parity, rank math, achievements and daily goals are tested through their public functions with literal expected values. `authCookies.test.js` checks signature, expiry and cookie parsing directly. The UI tests drive components through roles and labels.

## Risk ranking

| ID | What could go wrong for a player | Priority | Current evidence |
| --- | --- | --- | --- |
| R1 | A protected route answers without a valid session, or with an expired or forged one | Critical | None at the route level (Q1) |
| R2 | Player A reads or changes player B's replay, duel, history or round | Critical | `duelPrivateReplay.test.js` via `vm` only |
| R3 | A purchase charges twice, grants an item without enough coins, or loses coins | Critical | No server test |
| R4 | One round token pays out twice, including two submits at the same moment | Critical | Mocked claim only |
| R5 | `PUT /api/progress` lets a client set coins, XP, MMR or owned items | Critical | `progressIntent.test.js`, `progressDatabase.test.jsx` (mocked) |
| R6 | A fresh database or a migrated database differs from what the code expects | High | `seasonsHistory.test.js` (mocked) |
| R7 | The duel lifecycle reaches a wrong state (pending, accepted, racing, completed, declined, expired) | High | Mocked, plus the scratch PGlite run |
| R8 | A season rollover loses or double-counts ranked results | High | Mocked |
| R9 | "Alice" and "alice" both sign up when the requests arrive together | High | Sequential case only |
| R10 | A real signup, round, purchase and reload loses progress | High | None against the real server |
| R11 | Leaderboard search, paging or sort returns wrong rows | Medium | `backendInputValidation.test.js` (input only) |
| R12 | Rate limits stop working or block normal play | Medium | None |
| R13 | Layout, copy and visual regressions | Low | Browser specs and snapshots |

## Plan

Each rule maps to a case. Status is Unrun for every proposed case. Levels: I is integration (real Express app over HTTP and real Postgres SQL through PGlite), U is unit, E is browser end to end.

### Phase 0. Make the suite trustworthy

| Step | Work |
| --- | --- |
| P0-1 | Fix the two stale `release-matrix` tests. Use the install button for the Armory case. Match "Reload duels" in the duel error case. |
| P0-2 | Review the 10 visual diffs against the intended UI changes. Update the baselines only for intended changes. |
| P0-3 | Move the `zz-*` capture specs and `cleanup.spec.js` out of `tests/e2e/`, for example to `scripts/captures/` with their own Playwright config. Then `test:browser` holds only assertion specs. |
| P0-4 | Add a GitHub Actions workflow that runs lint, `test:unit`, `test:ui` and `build` on every push and PR. Add the browser suite once it is green. |

### Phase 1. Test harness for the server

| Step | Work |
| --- | --- |
| H1 | Split `server/index.js` into `createApp()` (routes and middleware) and a small start file (`listen`, schema setup, admin seed). Behavior stays the same. |
| H2 | Add a test database helper that creates a PGlite instance, runs `initializeSchema()` on it, and gives each test a fresh database. Point `server/db/pgPool.js` at it through the existing mysql2-style shim. |
| H3 | Add helpers to sign up a user and keep the cookie, and to start and complete a round with a valid token. |

Dependencies: `@electric-sql/pglite` as a dev dependency. Node's built-in `fetch` is enough for HTTP, so supertest is not needed.

### Phase 2. Critical cases

| Rule | Case | Level | Setup and action | Expected outcome |
| --- | --- | --- | --- | --- |
| R1 | T1 | I | For each of the 15 routes with `requireAuth`, send a valid request with a valid cookie | Not 401. This proves the route exists. |
| R1 | T2 | I | Repeat T1 with no cookie, an expired token, a token signed with another secret, and a token for a deleted user | 401 every time, and no rows change |
| R2 | T3 | I | User B fetches user A's private replay, responds to A's duel as a non-opponent, and reads A's history | 403 or 404, and A's rows are unchanged |
| R2 | T4 | I | User B submits a round token issued to user A | Rejected, and no payout to either user |
| R3 | T5 | I | Buy a 100-coin item with 99, 100 and 101 coins | 99: rejected, keeps 99. 100: owned, 0 left. 101: owned, 1 left. |
| R3 | T6 | I | Buy an owned item, a built-in item and an unknown id | 409, 400 and 400. Coins unchanged. |
| R3 | T7 | I | Send two purchases of the same item at once, each on its own connection | One success, one 409, charged once |
| R4 | T8 | I | Submit the same round token twice in a row, then twice at once | One payout. The other gets 409. |
| R4 | T9 | I | Submit a timed round before its timer could end | 400, no payout |
| R5 | T10 | I | `PUT /api/progress` with forged `coins`, `xp`, `rankMmr` and `ownedItems` | Stored values unchanged. Allowed fields saved. |

### Phase 3. High cases

| Rule | Case | Level | Setup and action | Expected outcome |
| --- | --- | --- | --- | --- |
| R6 | T11 | I | Run `initializeSchema()` on an empty database, then `verifySchema()` | Both succeed |
| R6 | T12 | I | Apply migration files 001 to 014 in order to an empty database, then compare its columns and indexes with T11's database | Same schema |
| R7 | T13 | I | Walk one duel through create, accept, start race, restart at 5 s, complete; then a second duel through decline; then a third through abandon after 66 minutes | Each state matches the rules in `server/data/MIGRATIONS.md` |
| R8 | T14 | I | Set the season end to just before now, then submit two ranked rounds at once | One new season. Both rounds counted once, in the new season. |
| R9 | T15 | I | Sign up "Alice" and "alice" at the same moment | One 201, one 409 |
| R10 | T16 | E | Against the real server and a test database: sign up, play one Casual round, buy an item, reload | Coins, XP, owned item and history survive the reload |

### Phase 4. Medium cases

| Rule | Case | Level | Setup and action | Expected outcome |
| --- | --- | --- | --- | --- |
| R11 | T17 | I | Seed 60 players, then page, sort and search with `%` and `_` in the term | Correct rows and order. `%` and `_` match literally. |
| R12 | T18 | I | Send 21 login attempts inside 15 minutes, and a normal round sequence | The 21st login gets 429. Normal play is never blocked. |

### Out of scope for this plan

- Load and performance targets. No threshold is defined.
- Running anything against the production Supabase database.
- Rewriting the existing `vm` tests. Retire each one when an integration case replaces it.

## Open questions

1. Were the visual changes since 2026-11-18 intended? If yes, the baselines can be updated after a look at each diff.
2. Can the `zz-*` capture specs leave `tests/e2e/`? Some skills may run them by path.
3. Is splitting `server/index.js` into `createApp()` acceptable? Every Phase 2 to 4 integration case depends on it.
4. Should CI use GitHub Actions? No CI exists today.
5. Is `TESTCASES.md` still maintained? It is a manual catalog last changed on 2026-11-12, with no links to automated tests. This plan could replace it.

## Execution record, 2026-12-06 (branch `test-foundation`)

Decisions from the owner: the visual changes were intended, capture scripts can move, `server/index.js` can be split, CI is wanted, `TESTCASES.md` stays as is.

### Done

| Step | Result |
| --- | --- |
| P0-1 | Both stale `release-matrix` tests fixed and passing |
| P0-2 | 10 visual baselines updated. `visual-cohesion` passed twice in a row afterwards. |
| P0-3 | 27 `zz-*` specs, `cleanup.spec.js`, `skin-assets.spec.js` (it always wrote into `docs/`) and `device-audit.js` moved to `tests/captures/`, run with `npm run captures -- <name>`. Skill files under `.claude/skills/` point at the new path. |
| P0-4 | `.github/workflows/ci.yml` runs lint, unit, UI, integration and build. The browser suite is not in CI yet (see open defect D1). |
| H1 | `server/app.js` holds the app and exports `app` and `startServer`. `server/index.js` only starts it. |
| H2 | Integration tests start a throwaway local Postgres 17 (`embedded-postgres`) per file and point the real app at it. A guard refuses any database host other than 127.0.0.1. PGlite was not used because it can't run two connections at once. |
| Phase 2 and 3 | `tests/integration/`: `auth`, `shop`, `rounds`, `social`, `schema`. 33 tests, about 6 seconds, `npm run test:integration`. Covers T1 to T13 and T15 except T8's ranked variant, T14 and T16. |

### Results

| Suite | Result |
| --- | --- |
| Lint | No errors |
| Unit | 304 of 304 passed |
| UI | 390 of 390 passed |
| Integration | 33 of 33 passed |
| Browser (`npx playwright test`) | 175 of 176 passed before `skin-assets.spec.js` moved out, which leaves 173 of 174. The failure is D1. |
| Build | Passed |

Mutation checks run by hand, then reverted: removing `requireAuth` from `/api/history` failed 4 auth tests. Disabling the used-token check failed the Practice replay test. Removing the lowercase username index made two simultaneous signups for "Casey" and "casey" both succeed, 3 runs out of 3.

### Defects found and fixed

| ID | Defect | Fix |
| --- | --- | --- |
| F1 | `POST /api/round/start` issued round tokens to a deleted account. Every other route returned 401. | The route now checks the account first. |
| F2 | No migration created the case-insensitive username index, so a database built from migrations let two signups for the same name in different case both succeed when they arrived together. | Added `015_add_username_lower_unique_index.sql`. It must be applied to Supabase by hand. Its header has a query to find existing names that differ only by case. |
| F3 | `initializeSchema()` lacked `idx_consumed_round_tokens_user`, which migration 012 has. | Added to `initializeSchema()`. |

### Open

| ID | Item |
| --- | --- |
| D1 | At 320px wide the header wordmark overlaps the account chip by about 6px (`phone-text-fits.spec.js:20`). Fails every run. Add the browser suite to CI after this is fixed. |
| G1 | Not yet covered: T14 season rollover under concurrent ranked rounds, T16 a browser journey against the real server, T17 leaderboard paging and search, T18 rate limits. |
| G2 | The 15 `vm`-slice server tests still exist. Retire each one when an integration test covers the same rule. |
