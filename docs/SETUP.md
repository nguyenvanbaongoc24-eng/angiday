# Setup and owner-provided configuration

Never commit real keys, passwords, tokens, or `.env.local`. Use the provider dashboards or a local secret manager; do not paste secrets into issues or chat. Values in `.env.example` are empty placeholders.

## C2.1 — Supabase Auth and Google

Accounts: a Supabase project and a Google Cloud project with the Google Auth Platform enabled. A Google account is not needed for local magic-link tests.

Web environment:

| Name | Use | Visibility |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | Public |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable/anon key | Public |
| `NEXT_PUBLIC_APP_URL` | Exact app origin, for example `http://127.0.0.1:3000` locally | Public |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only hard deletion of the authenticated user's account | Secret; never expose to browser |

In Supabase Auth URL Configuration set the Site URL to the app origin and add `<app-origin>/api/auth/callback` to allowed redirect URLs. For local tests the origin is `http://127.0.0.1:3000`. Enable email sign-in and signups; configure a suitable email delivery provider before production as needed. In Google Auth Platform create a **Web application** OAuth client, add the app origin as an authorized JavaScript origin, and add the exact Supabase callback URL displayed in Supabase's Google provider settings as the authorized redirect URI. Enter the Google client ID and client secret in that Supabase provider configuration; the app does not need the Google secret. Local Supabase callback is `http://127.0.0.1:54321/auth/v1/callback`. See [Supabase Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) and [redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).

Run the new migration through the approved deployment process; this PR does not apply migrations to cloud. The signup trigger creates a profile and backfills existing auth users. Deleting an account removes the Auth user and cascades to owned rows in the current schema. Supabase access tokens already issued can remain valid until expiry; endpoints must continue validating identity. Supabase Storage objects owned by a user can block account deletion; storage ownership is outside the current schema and must be addressed if storage is introduced.

The auth-hardening migration creates a shared rolling magic-link limit and checks the current session's creation time for account deletion. It requires no extra account or secret. Configure provider-side Auth rate limits separately: the app-level limit cannot govern requests made directly to the Supabase Auth endpoint. Account deletion requires a session created within 15 minutes; Lane A handles reauthentication guidance (issue #21).

The shared Auth API and protected-route contract is documented in [API.md](API.md). `/login` UI is owned by Lane A.

Local browser E2E: start an isolated, unlinked Supabase stack with Auth and Mailpit, allow `http://127.0.0.1:3000/api/auth/callback`, apply migrations and build the web app. Set the four variables above to the **local** stack values, set `ANGIDAY_LOCAL_AUTH_E2E=1`, then run `node apps/web/tests/local-auth-e2e.cjs`. It refuses non-loopback Supabase and creates/deletes only its own synthetic user and matching local mail. It tests magic-link signup, sign-in, sign-out, protected redirects and deletion in Chromium. It does not exercise real Google OAuth.

## C2.2 — Settings

Uses the C2.1 Supabase project, authenticated session, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; no additional account or secret is required. Apply the C2.2 migration through the approved deployment process; it is not applied to cloud by this PR. The API and consent ordering are documented in [API.md](API.md). The Lane A settings UI must support configurable meal anchors and save consent before coordinates (cross-lane issue #31). Final consent wording remains `TODO(legal)`.

## C2.3 — Web Push (planned contract)

No paid push provider is planned. The owner needs a VAPID key pair and a contact URI. Reserve `NEXT_PUBLIC_VAPID_PUBLIC_KEY` for the browser public key, `VAPID_PRIVATE_KEY` as a server/worker secret, and `VAPID_SUBJECT` for the contact URI. The implementation and exact deployment bindings will be confirmed in C2.3; do not commit generated keys. Android Chrome and installed iOS 16.4+ PWA devices are needed for the task's manual acceptance tests.

## C2.4 — Scheduler (draft; do not deploy yet)

Account: a Cloudflare account with Workers available. Bind `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT`; the service-role and VAPID private keys must be Cloudflare secrets. `CLOUDFLARE_ACCOUNT_ID` and a restricted `CLOUDFLARE_API_TOKEN` are only needed for CI deployment. Never commit the values. After the free-tier issue is resolved and a staging project is configured, set bindings with `pnpm --filter @angiday/scheduler exec wrangler secret put NAME` for each binding and use `pnpm --filter @angiday/scheduler exec wrangler deploy`; deploy only after the database migrations and subscription UI are ready. `wrangler deploy --dry-run` packages the worker without deployment.

**Free-tier blocker:** [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/) list 50 subrequests and 10 ms CPU per invocation on Workers Free. The current draft performs at least roughly 14 subrequests per due user, plus shared work, and can exceed 50 with four simultaneous users. Do not deploy as a completed solution; batch redesign or an owner-approved capacity limit is required, and the final design needs free-tier staging measurement. The owner chose at-most-once attempts: a claim precedes sending; a timeout or crash can lose a notification and will not be retried automatically. This draft also retains claims after confirmed failures, so they are not automatically retried. `delivery_status` records sent, failed, or unknown when completion can be recorded; a claim without status can indicate interruption. The keep-alive query is not a guarantee against [Supabase free-project pausing](https://supabase.com/docs/guides/platform/free-project-pausing). At least 20 observed staging sends and Android/iOS device screenshots are still required. Open-Meteo free access is non-commercial; review before commercial operation.

## C3.1–C3.3

No additional owner-provided account or secret is specified yet. Observability and free-tier alerting (C3.2), and optional OSM discovery (C3.3), must be assessed against actual free-tier limits before choosing any additional integration.
