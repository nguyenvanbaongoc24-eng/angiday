# TASKS – Angiday work breakdown

Two agents work in parallel on separate lanes. Read `AGENTS.md` first for rules.
Plan source of truth: `docs/MASTER_PLAN.md`. Reference prototype: `prototype/angiday-demo.html`.

**Lane C – Codex:** repo, engine, database, API, push, scheduler, CI, tests.
**Lane A – Antigravity (AG):** design system, UI, PWA shell, accessibility, browser/e2e verification.

Branch naming: `c/<task-id>-slug` (Codex), `a/<task-id>-slug` (AG). One PR per task. Merge to `main` only after CI is green. Never push to `main` directly.

Each task ends with its **Acceptance criteria (AC)**. A task is not done until every AC is demonstrably met and the PR description lists how each was verified.

---

## Phase 0 – Bootstrap (Lane C first, Lane A waits for C0.1)

### C0.1 Monorepo scaffold
- pnpm workspace: `apps/web` (Next.js App Router, TS strict, Tailwind), `packages/engine`, `workers/scheduler`, `supabase/`.
- ESLint, Prettier, Vitest, Playwright config, `.env.example`, `README` dev instructions.
- GitHub Actions: install, lint, typecheck, unit test, build.
- AC: `pnpm i && pnpm lint && pnpm typecheck && pnpm test && pnpm build` passes on a clean clone. CI green. No secrets committed.

### C0.2 Database schema + RLS
- Migrations for: `profiles`, `user_settings`, `anchors`, `dishes`, `restaurants`, `dish_restaurants`, `eat_history`, `suggestions`, `push_subscriptions`, `feedback`.
- RLS: users can read/write only their own rows; `dishes`/`restaurants` read-only for authenticated users.
- Seed script loads `data/dishes.seed.json`.
- AC: `supabase db reset` runs clean; a test proves user A cannot read user B's `eat_history`; seed yields 21 dishes.

---

## Phase 1 – Engine and core UI (parallel)

### C1.1 Engine package (port from prototype)
- Implement in `packages/engine`: `evaluate(ctx)`, `pick(ctx, seed)`, `reasonsFor(result, ctx)`, `shuffle(ctx, currentId, seed)`, PRNG mulberry32.
- Types: `Dish`, `Restaurant`, `Context` (meal, weather, lunar, settings, history, anchors), `EvalResult`.
- Behaviour must match `MASTER_PLAN.md` section 5 and the prototype exactly (hard filters order, scoring table, weighted sampling by score², max 12 shuffle retries).
- Lunar: wrap an offline Vietnamese lunar-calendar library or implement the well-known Hồ Ngọc Đức algorithm; expose `getLunarDay(date): {day, month, leap}` and `isMung1`, `isRam`.
- AC: ≥ 90% line coverage in `packages/engine`; tests for each hard filter, each weather branch, veg bonus on mùng 1/rằm, determinism for equal seed, shuffle never returns the same dish when ≥ 2 candidates; lunar tests cross-checked against an authoritative calendar for at least 12 known dates (state the source in the test file). No React or DB imports in the package.

### C1.2 Suggestion API
- `GET /api/suggestion?meal=` returns the current suggestion (dish, restaurant, reasons, map links) for the signed-in user; `POST /api/suggestion/shuffle`; `POST /api/history` (eat this).
- Weather via Open-Meteo with 1-hour cache keyed by rounded lat/lng. Timeout and fallback to "dịu mát".
- AC: contract documented in `docs/API.md`; unit tests with mocked weather; response time < 500 ms with warm cache.

### A1.1 Design system
- Tailwind tokens from the prototype (dark navy first, light variant), fonts Space Grotesk + Inter, shadcn/ui primitives themed to match.
- Components: Button, Chip, SegmentedControl, Tabs, Card, Toast, Slider, TimeInput, EmptyState.
- AC: a `/design` route (dev only) shows every component in dark and light; contrast meets WCAG AA; focus rings visible; works at 360 px width with no horizontal scroll.

### A1.2 Lockscreen preview + theme editor
- React components `LockscreenPreview`, `NotificationCard` (layouts: big, compact), `ThemePicker`, `ThemeTuner` (blur, radius). Port the five themes as typed token objects in `apps/web/src/theme/lockscreen.ts`.
- Illustrations: port the SVG dish art from the prototype into a typed `DishArt` component driven by `illustration` data.
- AC: visually matches prototype within reason; theme choice persists via `user_settings` (stub with local state until C2.2 lands); no `dangerouslySetInnerHTML`; Storybook or `/design` examples for all themes.

### A1.3 Home screen
- Shows current suggestion, reasons list, ranking of candidates (with drop reasons), "Đổi món khác", "Tôi chọn món này" with toast.
- Uses the C1.2 API; until it lands, import the engine package directly with mock data.
- AC: matches prototype behaviour for all combinations of meal × weather × lunar; empty state when no candidates; keyboard accessible.

---

## Phase 2 – Auth, settings, push

### C2.1 Auth
- Supabase Auth: email magic link + Google OAuth. Session in Next.js middleware. Profile row created on signup.
- AC: sign-up, sign-in, sign-out e2e test passes; protected routes redirect; account deletion endpoint removes all user rows (verified by test).

### A2.1 Onboarding + settings UI
- Onboarding wizard (4 steps): món kiêng, giờ ăn + nhắc trước, điểm neo (Nhà/Công ty, nhập địa chỉ và tra bằng Nominatim, tuân thủ usage policy của Nominatim), chu kỳ tránh lặp.
- Settings page mirrors the prototype's "Cài đặt" tab.
- Consent step for location (Nghị định 13/2023/NĐ-CP wording supplied by owner; use placeholder text marked `TODO(legal)`).
- AC: completing onboarding writes `user_settings` and `anchors`; can be re-edited later; all copy in Vietnamese; mobile-first.

### C2.2 Settings persistence API
- CRUD for `user_settings`, `anchors` with zod validation. Coordinates rounded to 3 decimals before storing.
- AC: validation tests; RLS test; OpenAPI or `docs/API.md` updated.

### C2.3 Web Push
- VAPID keys via env. `POST /api/push/subscribe`, `DELETE /api/push/subscribe`. Service worker `sw.js` handles `push` and `notificationclick` (deep link to `/s/{id}`).
- Payload: title (dish), body (restaurant · distance · reason), icon, actions limited to what iOS supports.
- AC: manual test on Android Chrome and iOS 16.4+ installed PWA documented with screenshots; expired subscriptions (410/404) are pruned.

### C2.4 Scheduler worker
- Cloudflare Worker cron every 5 minutes: select due users in a 5-minute window without a `sent_at`, build the suggestion via engine with seed `hash(user_id, date, meal)`, insert `suggestions`, send push, mark sent. Idempotent: a retry must not double-send.
- Keep-alive query so Supabase free project does not pause.
- AC: integration test with fake clock covering: due, not due, already sent, user in quiet mode, push failure; documented deploy steps; observed delivery within ±5 minutes in a staging test of ≥ 20 sends.

### A2.2 PWA shell and install guidance
- Manifest, icons, install prompt (Android), iOS "Thêm vào Màn hình chính" guide with illustrations, notification permission flow that explains the benefit before the browser prompt.
- AC: Lighthouse PWA checks pass; the guide detects iOS Safari vs installed standalone and shows the right state.

---

## Phase 3 – Feedback, QA, launch readiness

### C3.1 Feedback loop
- 👍/👎 + reason enum after a meal; store in `feedback`; per-restaurant aggregate view; a rule that two 👎 from one user blacklists that restaurant for that user.
- AC: engine accepts the blacklist; tests updated.

### A3.1 End-to-end and accessibility verification
- Use the browser to run Playwright flows: onboarding → home → shuffle → eat → settings change → re-suggest; test at 360, 390, 768 and 1280 px, dark and light.
- AC: e2e suite in CI; axe-core has no serious or critical violations; screenshots attached to the PR.

### C3.2 Observability and quotas
- Structured logs in worker; dashboard query for deliveries per day, failures, push open rate; alerts when free-tier usage exceeds 70%.
- AC: documented in `docs/OPERATIONS.md`.

### A3.2 Legal pages and delete-account UX
- Privacy policy and terms pages (owner supplies final text; ship placeholders marked `TODO(legal)`), clear delete-account flow.
- AC: delete flow calls C2.1 endpoint and confirms deletion.

### C3.3 Data quality tooling
- Script to validate `data/` curated files: required fields, rating range, duplicates, `verified_at` age. Optional OSM Overpass helper to propose new restaurants for human review.
- AC: `pnpm data:check` fails CI on invalid data.

---

## Dependencies

```
C0.1 → C0.2 → C1.1 → C1.2 → C2.4
C0.1 → A1.1 → A1.2 → A1.3
C2.1 → A2.1, C2.2 → C2.3 → C2.4
A2.2 independent after A1.1
C3.* and A3.* after Phase 2
```

## Handoff protocol between lanes

1. Contracts first: shared TypeScript types live in `packages/engine/src/types.ts` and API contracts in `docs/API.md`. The producing lane merges the contract before the consuming lane depends on it.
2. If a lane needs a change in the other lane's files, open an issue labelled `cross-lane` instead of editing them.
3. Each PR description must have: what changed, how it was verified (commands + results), screenshots for UI, and open questions for the owner.
