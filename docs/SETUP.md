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

## C2.3 — Web Push

No paid push provider is planned. Run `node apps/web/scripts/generate-vapid.mjs` from the repository root to append a new key pair to `apps/web/.env.local`; the script refuses to overwrite an existing VAPID pair. Set `VAPID_SUBJECT` separately to a contact URI (`mailto:` or `https:`). `NEXT_PUBLIC_VAPID_PUBLIC_KEY` is public; keep `VAPID_PRIVATE_KEY` server-only and never commit generated keys. Set the same values in the server/worker secret store before deployment. Android Chrome and installed iOS 16.4+ PWA devices are needed for the task's manual acceptance tests. Service-worker integration is tracked in cross-lane issue #19.

`POST /api/push/subscribe` requires an authenticated session and JSON `{endpoint, keys: {p256dh, auth}}`; `DELETE` requires JSON `{endpoint}` and deletes only that session's subscription. Both reject mismatched origins. Endpoints are restricted to HTTPS FCM, Mozilla push and Apple push hosts to avoid sending server requests to arbitrary hosts. Subscription endpoints and auth secrets are sensitive and must not be logged. The delivery helper prunes 404/410 responses; other failures are reported without logging subscription material. The service-worker payload contract is `{title, body, icon, data: {suggestionId}}` with click target `/s/{id}`. C2.4 will supply the sending trigger.

## C2.4 — Scheduler (planned contract)

Account: a Cloudflare account with Workers available. The worker will need the Supabase URL and a **server-only** service-role key, the VAPID pair and subject, and a scheduled trigger. Reserve `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` as worker bindings; the private key and service role key must be Cloudflare secrets. `CLOUDFLARE_ACCOUNT_ID` and a restricted `CLOUDFLARE_API_TOKEN` are only needed if deployment is automated through CI. Confirm exact names and permissions when C2.4 is implemented. C2.4 must add `notify_at` and a uniqueness constraint on `(user_id, meal, local date)` to `suggestions`. A staging environment and at least 20 observed sends are required for its AC. Open-Meteo free access is non-commercial; review the source before commercial operation.

## C3.1–C3.3

No additional owner-provided account or secret is specified yet. Observability and free-tier alerting (C3.2), and optional OSM discovery (C3.3), must be assessed against actual free-tier limits before choosing any additional integration.
