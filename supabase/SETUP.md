# Optional private sync for GATE 2027

This build points to the configured single-owner Supabase project. The tracker works locally without signing in. Use the same trusted tracker origin on all devices. No Google login, third-party script, Edge Function, Vercel secret, separate backend or paid add-on is required.

## Configure a different project

1. If migrating existing progress, stop timers and save edits. Append `#recovery` to the original tracker URL, reload in the same browser profile, and select **Download backup**. Keep each file separately, outside Git. A new origin cannot see a different site's localStorage.
2. Create a project in a **Free** organization. Keep the Data API enabled with the public schema exposed. Leave tracker_private unexposed. Keep email/password enabled, disable self-signup and anonymous users, and leave OAuth providers off. In Authentication → Users use Add user → Create new user for your own email with a unique password and auto-confirm it. Copy the resulting user UUID. Use a password manager. Never put the password in source, SQL or chat.
3. In the SQL Editor paste [tracker.sql](tracker.sql). Replace OWNER_UUID in the INSERT with that UUID and execute once as project owner. This is a fresh-project migration. If it fails, investigate before proceeding. Do not relax grants. Confirm the owner row is enabled and revision is zero.
4. In [g27-cloud.js](../g27-cloud.js) set only projectRef (the 20-character prefix of the hosted project URL) and publishableKey (the sb_publishable_ key from Connect or Settings → API Keys). These are public identifiers. Never use a database password, connection string, secret key, service_role key or personal access token. Use the configured bundle via trusted HTTPS or localhost, in a top-level browser tab with IndexedDB, Web Locks and Web Crypto. File-based storage varies by browser.
5. In Settings → Private device sync, sign in. Only check Remember on a personal device. Read the per-key comparison, expand differences, and choose this device or cloud separately for conflicting records. Download the local safety copy, check the file, tick approval, then confirm **Apply choices and enable sync**. This sends every local-only g27_ entry including unknown keys. Review their contents first. Nothing imports automatically on a fresh device. Wait for **Verified revision**. Reload to refresh open forms.
6. Repeat on a second device. Local-only records join the cloud and cloud-only study records join the device. Different existing values require a choice. To preserve both versions before resolving a disagreement, download both safety and cloud files. The tracker never attempts to concatenate lists or merge a master record field by field.

## Verify before relying on it

Apply [storage-usage.sql](storage-usage.sql) once after installing the tracker schema. The optional Settings ring compares the current PostgreSQL database size with 500 MB. Supabase's dashboard may include additional storage. A failed size lookup leaves sync available.

Prefer a clean browser profile and a synthetic study record for a first end-to-end check. Saving a record persists it. If a previously tested project becomes the live project, its test records remain available to the owner until explicitly edited or removed.

- In SQL Editor use `select revision, enabled from tracker_private.owner;` and `select count(*), max(version) from tracker_private.records;`. After import expect a positive revision and a nonzero key count. No raw records need to be printed.
- Verify that an unauthenticated call to g27_exchange cannot read records. If any owner/session permission check fails, stop. Do not bypass the RPC.
- Save a note on A, wait for Synced, then use **Sync now** on B or leave it visible for a minute. Reload B and verify the note. Repeat in reverse. Disconnect the network, edit, reconnect and verify recovery. Keep a downloaded backup even after success.
- If the app is already loaded it can save offline. Reloading the static site without network depends on the browser cache. There is no service worker or background daemon.

## Data and concurrency

Local storage stays usable. IndexedDB stores a per-project, per-owner last verified baseline, an in-flight intent and up to five distinct local snapshots taken before incoming changes. An existing single undo file stays readable. A failed snapshot write stops the incoming change before local replacement. The difference between current local strings and that baseline is the durable queue. Multiple edits coalesce. Only successful local writes can be synced. A local write failure pauses enrollment for review. No periodic upload occurs until enrollment. Never clear site storage to fix a pending state.

The client uses Supabase Auth and PostgREST directly. A single PostgreSQL transaction locks the owner row and compares the expected revision before applying a batch. The latest value per key has a version. The transaction also archives the previous nonempty cloud state and prunes history to five prior revisions. The owner-only g27_history RPC lists or returns those snapshots. There is no cross-account data API or key-delete RPC. Quoted string encoding preserves arbitrary JS values, including null characters and lone surrogates, without parsing application JSON. Only changed keys move during normal sync. Each edit to a large master key still transfers the entire key. First comparison and verification read a full snapshot.

The first import verifies a full independent read before enrolling. If a response is lost, a cloud write might already have committed. Compare again. Automatic sync reads changes since the last known revision before sending, reconciles acknowledged values against its saved intent and sends only remaining differences. Unchanged local keys can receive remote edits after opt-in. If both sides changed one key differently the batch pauses for review. Missing local keys are not interpreted as a cloud delete. Explicit changes to a record, such as deleting a note inside a list, still sync. An empty or reset cloud with a lower revision is an error, never a reason to erase local data.

The active page, day marker, notification delivery markers, timer mode, running or paused clock state, widget position and opacity are device-specific after initial archival. Saved daily totals and study records sync. Stop active timers before moving devices. Sync runs after a short quiet period, on return online or to the foreground and roughly every minute while visible. Multiple tabs share a Web Lock for sync and token rotation. Ordinary browser writes are not a database transaction. Avoid editing the same record in two tabs. For import or restore, close the other tabs. A settings or phase editor opened against outdated preferences cannot save. Copy any unsaved edits before reloading. Timer saves verify the daily total and study flags before resetting, and attempt guarded rollback on failure. Keep separate downloads because a browser crash or simultaneous non-cooperating writes can still interrupt a multi-key update.

## Security, recovery and rollback

The RPC requires an authenticated JWT, the allowlisted Auth UUID, an enabled owner and a corresponding non-expired session row. The private tables have RLS enabled and no direct grants to client roles. The function runs with a fixed empty search path. Requests use explicit bearer headers, no ambient cookies or redirects. A cross-site form cannot supply the session header. Hosted scripts and same-origin code must still be trusted. Neither storage nor the SQL payload is end-to-end encrypted. Public keys alone grant no data access. Backups exclude the sync token store and enrollment marker.

A normal sign-in is in-memory. Remembering a device stores rotating refresh and access tokens in IndexedDB, readable by same-origin scripts. Choose this only on a locked personal device. There is no custom pairing code or shared application password in the bundle. If refresh fails, sign in again. Disconnect removes local enrollment and the saved session and attempts Supabase local-scope logout. Offline logout cannot guarantee server revocation. Disconnect does not erase study records, the local baseline or exported copies.

For a lost device, immediately run `update tracker_private.owner set enabled=false;` as the project administrator. Reset the owner password through trusted Supabase administration and revoke existing sessions. Verify the old session is gone before re-enabling with `update tracker_private.owner set enabled=true;`. Do not delete the bound Auth user. There is no in-app password reset or custom mail delivery. Keep dashboard access protected separately. Remote revocation cannot wipe offline copies.

Provider Auth throttling applies. Repeated failures back off and 429 is displayed. No additional gateway or per-user database traffic limiter is provisioned. Do not retry a quota restriction in a loop. Check Usage. Low activity may pause the project. Resume it from the dashboard and compare again.

Settings shows the everyday sync controls. Emergency restore is available at `#recovery` for saved backup files. Internal device snapshots and owner-only cloud revisions remain stored. After restoring, compare explicitly before re-enrolling.

History is limited to five previous cloud revisions and five device copies, not five days. Snapshots consume database and browser space and are not encrypted. Device copies survive disconnect but are unavailable if the browser profile is erased. If a quota error occurs, preserve existing files and resolve the storage issue before retrying. Never clear storage as a recovery step.

Restoring disables sync enrollment and opens recovery mode. For damaged UI, append #recovery to the same URL and reload. Restoring is local only. Compare explicitly before re-enabling. To roll back the integration, disable the owner, export current data on each device, disconnect and serve the previous bundle at the same origin. Leave the database intact until recovery is verified.

## Local tests

Run `node cloud-smoke.cjs` from the project root with installed Chrome, playwright-core, Node and PostgreSQL 17. Set PGBIN to the PostgreSQL bin directory if necessary. The test initializes a disposable standalone cluster with network logins rejected and uses only synthetic browser profiles. It substitutes local Auth fixtures and intercepts HTTP to execute the real SQL via postgres --single. It does not test the hosted API, provider-issued JWTs, simultaneous PostgreSQL connections, real billing or provider outages.

See [pricing](https://supabase.com/pricing), [billing FAQ](https://supabase.com/docs/guides/platform/billing-faq), [project pausing](https://supabase.com/docs/guides/platform/free-project-pausing), [API keys](https://supabase.com/docs/guides/api/api-keys), [sessions](https://supabase.com/docs/guides/auth/sessions) and [Auth limits](https://supabase.com/docs/guides/auth/rate-limits).
