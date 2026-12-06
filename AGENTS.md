# AGENTS.md – Angiday

Rules for any coding agent (Codex, Antigravity, others) working in this repository. Keep this file at the repo root.

## What this project is
Angiday is a Vietnamese web app (PWA first) that tells people what to eat for breakfast, lunch and dinner, with a nearby well-rated place and a directions button, delivered as a push notification 30 minutes before mealtime. Suggestions depend on weather, the Vietnamese lunar calendar (e.g. avoid duck and dog meat on the 1st lunar day), diet exclusions, and a no-repeat window.

Start with:
1. `docs/MASTER_PLAN.md` – product, decisions, engine rules, risks.
2. `docs/TASKS.md` – your lane and task list with acceptance criteria.
3. `prototype/angiday-demo.html` – working reference for UI look and engine behaviour.
4. `data/dishes.seed.json` – seed data (restaurant names are placeholders).

## Lanes and ownership
- **Codex lane (C):** `packages/engine`, `workers/scheduler`, `supabase/`, `apps/web/src/app/api`, `apps/web/src/lib/server`, CI, tests for these.
- **Antigravity lane (A):** `apps/web/src/components`, `apps/web/src/theme`, `apps/web/src/app/(pages)`, `apps/web/public`, styling, PWA shell, e2e and accessibility checks.
- Do not edit files owned by the other lane. Open an issue labelled `cross-lane` instead.
- Shared contracts: `packages/engine/src/types.ts` and `docs/API.md`.

## Stack (fixed, do not swap without owner approval)
Next.js App Router, TypeScript strict, TailwindCSS, shadcn/ui, lucide-react, Supabase (Postgres, Auth, RLS), pnpm, Vitest, Playwright, Cloudflare Workers cron, Web Push (VAPID), Open-Meteo, offline Vietnamese lunar library.

## Hard rules
- **Free first.** Do not add a paid service, paid API key or a dependency that needs billing. If a free option is not enough, stop and ask the owner.
- **No Google Places bulk calls or caching of Places content.** Maps are deep links only (`https://www.google.com/maps/dir/?api=1&destination=LAT,LNG`, `https://maps.apple.com/?daddr=LAT,LNG`).
- **Engine is pure.** `packages/engine` has no React, DB, network or `Date.now()` calls; pass time, weather and history in. Equal inputs and seed must give equal output.
- **Do not change engine rules** defined in `docs/MASTER_PLAN.md` section 5 without owner approval. Port the prototype's behaviour; if you think a rule is wrong, raise it, do not silently change it.
- **Privacy.** Never store real-time location. Round stored coordinates to 3 decimals. Never log tokens, emails or coordinates. Provide account deletion.
- **No secrets in git.** Use `.env.local`; keep `.env.example` current.
- **Honesty about OS limits.** System notifications cannot be restyled. Never write product copy that promises a custom lockscreen pop-up before native widgets exist.
- **Placeholders for legal text** must be marked `TODO(legal)`; do not invent legal wording.
- **Restaurant data is placeholder** until the owner verifies it. Do not present seed restaurant names as real in production builds.

## Language and copy
- UI copy, errors and notification text are **Vietnamese**, friendly, short, active voice. Code, comments, commit messages and docs for developers in **English**.
- Vietnamese diacritics must be preserved everywhere; save files as UTF-8.
- Times in `Asia/Ho_Chi_Minh`; store timestamps in UTC.

## Design direction
Enterprise SaaS feel with a modern security-tech look: dark navy, cyan and violet accents, light glassmorphism, restrained motion, clear hierarchy. **Mobile-only** targeting 360, 390, and 430 px viewports; on wider screens render a centered mobile column (`max-width: 430px`) with no separate tablet/desktop layout. Dark and light themes. WCAG AA contrast, visible focus, `prefers-reduced-motion` respected. Primary touch targets >= 44px. Do not use emoji as UI icons; use lucide-react.

## Definition of done (every task)
- All acceptance criteria in `docs/TASKS.md` are met and the PR says how each was verified.
- `pnpm lint && pnpm typecheck && pnpm test && pnpm build` pass; CI is green.
- UI changes are verified at 360, 390, and 430 px, dark and light (zero horizontal overflow, zero serious/critical axe-core violations).
- No new `any`, no `// @ts-ignore` without a comment explaining why.
- Docs updated when behaviour or contracts change.

## Working agreements
- Small PRs, one task each, branch names `c/<id>-slug` or `a/<id>-slug`. Never push to `main`.
- Conventional commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`).
- Ask the owner (do not guess) when: a rule in the plan conflicts with a task, a free tier limit blocks you, legal wording is needed, or a decision is hard to reverse.
- Prefer deleting code to adding it. Do not build features not in `docs/TASKS.md`.
