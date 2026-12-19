# ClickAway release checklist

Hold public posts until the release works on the intended site and the pilot passes. The campaign folder stays local. Do not upload it with the game.

## Before deploying

1. Confirm the project, region and database in the deployment settings. Compare them privately with the connection used for the report. A matching schema alone cannot prove that the public app uses that database.
2. Check the last backup. Restore a copy into an isolated environment, confirm account and round counts and rehearse the release there. Exclude production credentials from tests and recordings.
3. Confirm the database belongs only to ClickAway. Check for clients using Supabase's browser roles and inspect the existing table, sequence and default grants. Save the current grants privately for recovery. Migration 021 changes defaults for future objects created by postgres and all existing sequences in public. Scope it more narrowly if the project is shared.
4. Check the deployed migration history. From 019, use the database owner postgres to apply [020](../server/data/migrations/020_launch.sql), then [021](../server/data/migrations/021_server_only.sql) in a transaction during a quiet period. Roll back on any error. Check the app role grants and BYPASSRLS from migration 011. Never ship this credential to a browser.
5. Set the server's SUPABASE_DB_URL to the restricted app role connection. Remove SSL and host override parameters. Supabase hosts use the bundled public CA, which expires April 26, 2031 UTC. Test renewal in advance. Use SUPABASE_CA_CERT for a verified replacement. Keep TLS verification enabled.
6. Set DB_AUTO_MIGRATE=false, NODE_ENV=production and CLIENT_ORIGIN=https://click-away.vercel.app. Leave VITE_API_BASE_URL unset for the same origin API. Use a unique, high entropy JWT_SECRET. Leave ADMIN_PASSWORD unset. Verify a designated admin can open Support. Check the host's proxy chain before accepting the one hop Vercel default.
7. Use a clean checkout of the intended release with Node 24. Run npm ci, npm audit, npx playwright install chromium and npm run test:release. Check the Vercel function includes the CA. Review the release diff and deploy the tested revision only after the database is ready.

## Verify the release

From the deployed revision in PowerShell, run these read only checks. The second command group refreshes the private kit from the public URL and the database configured in this checkout.

```powershell
$env:EXPECTED_REVISION = (git rev-parse HEAD)
npm.cmd run launch:check
if ($LASTEXITCODE -ne 0) { throw "Release checks failed" }
npm.cmd run launch:report
if ($LASTEXITCODE -ne 0) { throw "Site or database checks incomplete" }
```

* Check /api/health for the expected revision and /api/ready for schema readiness. A 503 blocks outreach. In staging, check simultaneous starts and saves from a shared network, then a second network. Confirm rate limits stay isolated and check latency, connection use, 429s and server errors. Never load test production.
* With designated test accounts, open /guest?utm_source=invite&goal=15 on a phone, in Instagram's browser and on desktop. Start, finish, confirm the save, share, replay and sign up. Reload History. Check the streak link from a second device. Verify sign out, recovery, duel mute and report handling. Check that demo and staff profiles stay off the ladder.
* Check aggregate counts in the admin Support view. Keep test traffic separate from pilot results by recording the baseline. Counts can be missing or repeated. Check actual save failures in server logs without collecting passwords, tokens or report text.
* Start with five invited adults. Expand privately until there are ten confirmed finishes and four second starts with no unresolved start or save issue. Then use the campaign queue. Never publish automatically on the strength of a passing technical check alone.

## Operate and recover

Review Support daily while recruiting. Address missing saves, privacy requests and abuse promptly. Closing a report erases the details. It does not delete the account. For a deletion, verify the signed in request and user ID, then have an authorized operator handle removal in a reviewed transaction. Check dependent records, including public replays, and confirm removal before treating it as complete. Do not ask for passwords or recovery codes.

Pause outreach on lost progress, unauthorized access, a failing readiness check or repeated errors. Record the time, revision, affected route and status. Restrict access during recovery. Prefer a corrected build that honors session revocation. If reverting to a version without session checks, rotate the signing secret before reopening so old cookies cannot regain access. Expect sign ins to reset. Preserve the additive schema and restrictions. Recheck permissions and saves before resuming.

The optional media job requires Chromium and FFmpeg on PATH. Run npm run campaign in a clean build environment without production variables. It replaces the local videos, covers and guest preview. Review the labeled footage before publishing. The local report and marketing files are ignored by Git.
