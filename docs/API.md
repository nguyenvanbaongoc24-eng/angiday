# API contract

All endpoints require a verified Supabase session in the app's SSR cookies. They return `Cache-Control: no-store`, use Vietnamese errors, and never accept a user ID from the request. Authentication UI and session setup are delivered by C2.1. Supply the environment variables shown in `.env.example`; `SUPABASE_SERVICE_ROLE_KEY` is server-only and must never be placed in the browser or source control.

## Suggestions

`GET /api/suggestion?meal=sang|trua|toi` returns `{ suggestion, weather }`. `suggestion` is null when no eligible restaurant is available. Otherwise it contains `dish: {id, name}`, `restaurant: {id, name, rating, reviewCount, distanceM}`, `reasons: string[]`, and `maps: {google, apple}`. The weather object contains `category` (`mua`, `nong`, or `mat`), `temperatureC` (number or null) and `fallback` (boolean).

`POST /api/suggestion/shuffle` accepts JSON `{ "meal": "trua" }` and returns the same shape. The server uses the verified session ID to write a selection for the local Vietnam calendar day; a subsequent GET returns it while it remains eligible. `suggestions` stays read-only to authenticated clients. The server-only service role is used exclusively after session verification for this write. The server returns an empty suggestion if no eligible candidate exists.

Every meal needs a row in `meal_anchors` that references one of the user's own anchors. Until the settings UI/API is available, missing mapping returns 409 with code `anchor_missing`. Restaurant candidates must be verified, not placeholders, have coordinates, and meet the user's rating and review-count thresholds. The nearest qualifying restaurant is selected for each dish. The seed's restaurants lack verified coordinates and therefore cannot produce directions.

The engine's shared `Context` has a backward-compatible optional `temperatureC` field: a number displays the actual temperature, `null` suppresses an unknown temperature, and omission preserves the original prototype text. Scoring and selection rules are unchanged.

Weather is requested from Open-Meteo using the stored anchor rounded to three decimal places. In each running server process successful forecasts are cached for one hour per rounded cell; errors and timeout return `mat` with null temperature and are not cached. Concurrent fetches for the same cell are coalesced. The approved mapping treats WMO 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 97, 99 as rain (including thunderstorms); otherwise temperature ≥32°C is hot, and other valid conditions are mild. Unknown codes and invalid responses use the fallback. [Open-Meteo's WMO code table](https://open-meteo.com/en/docs#weathervariables) describes the source codes. Open-Meteo's free use is restricted to non-commercial use; revisit this before commercial launch.

## History

`POST /api/history` accepts `{ "dishId": "phobo" }` and returns `{ "ok": true }` with status 201. It writes only the authenticated user's history. A user must have the referenced dish in the catalog.

Mutating requests require `Content-Type: application/json`; if an `Origin` header is present it must match the request origin. Malformed requests return 400, missing or invalid session returns 401, mismatched origin returns 403, missing meal-anchor mapping returns 409, unsupported content type returns 415, and an unavailable server dependency returns 503. No endpoint returns exception details. A warm-cache timing test uses a mocked repository; remote authentication, database and hosting latency are not covered by that test.

For local HTTP integration testing, build the web app and run `node apps/web/tests/local-api-smoke.cjs` with `ANGIDAY_LOCAL_SMOKE=1` and the three Supabase environment variables pointed to an isolated loopback-only local Supabase stack. The script creates and cleans up uniquely named synthetic fixtures, uses mock weather, checks authentication, shuffle persistence and history, and measures ten warm-cache requests. It refuses remote URLs; do not print keys when configuring the environment. These measurements do not establish cloud latency.
