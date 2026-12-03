# API contract

Private endpoints require a verified Supabase session in the app's SSR cookies. Responses use `Cache-Control: no-store`, Vietnamese errors, and never accept a user ID from the request. Supply the environment variables shown in `.env.example`; `SUPABASE_SERVICE_ROLE_KEY` is server-only and must never be placed in the browser or source control.

## Authentication and account

`POST /api/auth/magic-link` accepts JSON `{email}` to request signup/sign-in. `POST /api/auth/google` accepts JSON `{}` and returns `{url}` for browser navigation. These initiation routes and `GET /api/auth/callback` do not require an existing session. The callback exchanges the PKCE code; success redirects to `/`, failure to `/login?error=auth`.

`POST /api/auth/signout` accepts `{}` and signs out the current session. `DELETE /api/account` deletes the verified authenticated user and owned database rows; it never accepts a user ID. POST requests require JSON, while account DELETE also accepts the existing bodyless same-origin request. Mutations reject a mismatched `Origin`. `/app`, `/settings`, `/onboarding`, and `/s` require a session and redirect to `/login`; Lane A owns `/login`. Setup and the remaining cloud/Google verification are described in [SETUP.md](SETUP.md).

## Suggestions

`GET /api/suggestion?meal=sang|trua|toi` returns `{ suggestion, weather }`. `suggestion` is null when no eligible restaurant is available. Otherwise it contains `dish: {id, name}`, `restaurant: {id, name, rating, reviewCount, distanceM, is_placeholder}`, `reasons: string[]`, and `directions: {google, apple} | null`. `maps` is a compatibility alias of `directions` and is also nullable. When coordinates are missing, both are null; placeholders also have null directions even if coordinates are present. `distanceM` is null when distance is not known. The weather object contains `category` (`mua`, `nong`, or `mat`), `temperatureC` (number or null) and `fallback` (boolean).

`POST /api/suggestion/shuffle` accepts JSON `{ "meal": "trua" }` and returns the same shape. The server uses the verified session ID to write a selection for the local Vietnam calendar day; a subsequent GET returns it while it remains eligible. `suggestions` stays read-only to authenticated clients. The server-only service role is used exclusively after session verification for this write. The server returns an empty suggestion if no eligible candidate exists.

Every meal needs a row in `meal_anchors` that references one of the user's own anchors. Until the settings UI/API is available, missing mapping returns 409 with code `anchor_missing`. Real restaurant candidates must be verified; marked placeholders are illustrative and their names are prefixed `Quán minh họa:`. Both must meet rating and review thresholds. Known-location verified restaurants are preferred, followed by verified restaurants without coordinates and then placeholders; the nearest is used where distances are known. UI must visibly label placeholders and hide directions whenever null. The seed has no verified coordinates and cannot produce directions.

**Breaking shared engine contract:** `Restaurant.distanceM` is now `number | null` rather than `number`; consumers must handle null. A null distance yields a reason saying the distance is unavailable instead of fabricating one. The engine's shared `Context` also has a backward-compatible optional `temperatureC` field: a number displays the actual temperature, `null` suppresses an unknown temperature, and omission preserves the original prototype text. Scoring and selection rules are unchanged.

Weather is requested from Open-Meteo using the stored anchor rounded to three decimal places. In each running server process successful forecasts are cached for one hour per rounded cell; errors and timeout return `mat` with null temperature and are not cached. Concurrent fetches for the same cell are coalesced. The approved mapping treats WMO 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 97, 99 as rain (including thunderstorms); otherwise temperature ≥32°C is hot, and other valid conditions are mild. Unknown codes and invalid responses use the fallback. [Open-Meteo's WMO code table](https://open-meteo.com/en/docs#weathervariables) describes the source codes. Open-Meteo's free use is restricted to non-commercial use; revisit this before commercial launch.

## History

`POST /api/history` accepts `{ "dishId": "phobo" }` and returns `{ "ok": true }` with status 201. It writes only the authenticated user's history. A user must have the referenced dish in the catalog.

## Settings and anchors

`GET /api/settings` returns `{ settings }` for the verified authenticated user (or defaults if no `user_settings` row exists yet). `settings` contains `avoid` (`AvoidTag[]`), `mealTimes` (`{ sang, trua, toi }` in `HH:MM`), `leadMinutes` (`15 | 30 | 45`), `repeatWindowDays` (`7 | 30`), `minRating` (`3.5–4.8`), `locationConsentGranted` (`boolean`), `locationConsentUpdatedAt` (ISO-8601 string or `null`), `onboardingCompleted` (`boolean`), and `themePrefs` (`{ themeId, layout, blurPx, radiusPx }`, persisted in `user_settings.theme_prefs` and mirrored to `user_settings.theme`).

`PUT /api/settings` accepts `{ settings }` (validated strictly with Zod; unknown keys such as `userId` are rejected with `400`, request bodies above 16 KiB return `413`). Setting `locationConsentGranted` to `false` also removes the user's stored rows in `anchors` (cascading to `meal_anchors`).

`GET /api/anchors` returns `{ anchors, mealAnchors }`. `anchors` is the canonical `home` / `work` list with coordinates rounded to 3 decimal places (or `null` when unset). `mealAnchors` maps `{ sang, trua, toi }` to `'home' | 'work' | null` from `public.meal_anchors`.

`PUT /api/anchors` accepts `{ anchors, mealAnchors? }` (validated strictly with Zod, body capped at 16 KiB). Valid `lat`/`lng` pairs are rounded to 3 decimal places before writing to `public.anchors`; anchors with `lat: null` and `lng: null` are removed. Partial coordinates (only one of `lat`/`lng` set) return `400`. Meal-anchor mappings in `public.meal_anchors` default to `sang -> home`, `trua -> work`, `toi -> home` (falling back to the remaining configured anchor when only one is set, or cleared when none are set) and may be overridden via optional `mealAnchors`.

Mutating requests require `Content-Type: application/json`; if an `Origin` header is present it must match the request origin. Malformed requests return 400, missing or invalid session returns 401, mismatched origin returns 403, missing meal-anchor mapping returns 409, oversized body returns 413, unsupported content type returns 415, and an unavailable server dependency returns 503. No endpoint returns exception details. A warm-cache timing test uses a mocked repository; remote authentication, database and hosting latency are not covered by that test.

For local HTTP integration testing, build the web app and run `node apps/web/tests/local-api-smoke.cjs` with `ANGIDAY_LOCAL_SMOKE=1` and the three Supabase environment variables pointed to an isolated loopback-only local Supabase stack. The script creates and cleans up uniquely named synthetic fixtures, uses mock weather, checks authentication, shuffle persistence and history, and measures ten warm-cache requests. It refuses remote URLs; do not print keys when configuring the environment. These measurements do not establish cloud latency.
