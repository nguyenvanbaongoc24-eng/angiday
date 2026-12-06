# GEMINI.md – Antigravity (Lane A)

Read `AGENTS.md` first. It applies in full. This file only adds what is specific to Antigravity.

## Your lane
You own the **user interface and browser verification**: design system, components, lockscreen preview, theme editor, onboarding, settings, PWA shell, accessibility, and end-to-end tests. Tasks: `A1.1`, `A1.2`, `A1.3`, `A2.1`, `A2.2`, `A3.1`, `A3.2` in `docs/TASKS.md`.

Codex owns the engine, database, API, push and scheduler. Do not edit those. Consume them through `packages/engine/src/types.ts` and `docs/API.md`. If a contract is missing, mock it behind an interface and open a `cross-lane` issue.

## How to use the prototype
`prototype/angiday-demo.html` is a single-file demo. Open it in the browser, try every control, and treat it as the visual and behavioural reference. Rebuild it as typed React components. Do not copy its inline script or CSS wholesale.

## Use the browser to verify, not just to build
- Angiday is **mobile-only**: run the server and check every screen at **360, 390, and 430 px**, dark and light (on wide screens, pages render a centered mobile column `max-width: 430px` with no laptop/desktop layout).
- Attach mobile screenshots to PRs when UI changes are significant.
- Write Playwright flows for: onboarding, home suggestion, shuffle, eat-this (history changes the next suggestion), settings change, theme change.
- Run axe-core on each page; fix serious and critical issues.

## Design checklist
- Tokens from the prototype (`:root` variables), Space Grotesk for headings, Inter for body.
- Cards only where an element needs to stand apart; avoid uniform rounded boxes everywhere.
- Motion is subtle and optional; honour `prefers-reduced-motion`.
- Vietnamese copy only in the UI, short and specific. Errors say what happened and how to fix it.
- The lockscreen preview is a **preview inside the app**. Add a small note that real system notifications follow the phone's own style.
