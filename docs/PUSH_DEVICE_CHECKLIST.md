# Physical Web Push acceptance checklist

Status: **not yet run**. Complete this on a staging environment after the subscription UI in issue #35 and the C2.4 sender are deployed. Use synthetic or owner-approved accounts and test data. Never capture email addresses, access tokens, subscription endpoints, private keys, or exact coordinates in screenshots or logs.

## Prerequisites

- Staging is reachable over HTTPS; Supabase migrations, the Edge scheduler, Vault/Edge secrets, VAPID public key and cron have been configured according to [SETUP.md](SETUP.md).
- A test user has consented to a rounded anchor, selected a meal anchor and has a notification due within the next few minutes. Mark placeholder restaurants visibly; do not fabricate real directions.
- Record device model, OS/browser version, date, staging commit, scheduled time and observed time. Screenshots should show only the necessary UI and notification, with private information obscured.

## Android Chrome

1. Open staging in Chrome, sign in and opt in to notifications from the user-initiated UI. Verify the browser permission prompt and successful subscription state.
2. Background the app, wait for the scheduled notification, and capture a redacted screenshot. Record scheduled and observed times.
3. Tap the notification and verify the same-origin `/s/{id}` screen opens. Verify unknown/placeholder distance does not show a directions button.
4. Opt out in the app, confirm browser permission/subscription state as applicable, and verify a later scheduled run does not produce a notification. Record results without exposing subscription details.

## iOS 16.4+ installed PWA

1. Open staging in Safari, add it to the Home Screen, launch the installed PWA, sign in, and opt in from a user action. Record OS version and installation state.
2. Background the installed app, observe the scheduled system notification, and capture a redacted screenshot. Record scheduled and observed times.
3. Tap and verify the same-origin `/s/{id}` screen opens. Do not expect custom system-notification layouts or unsupported action buttons.
4. Opt out and verify a later scheduled run does not notify. Record the result and any permission or network error handling.

Attach the redacted screenshots and actual times to PR #22. For C2.4 separately record at least 20 actual staging sends and whether each was within five minutes; do not treat emulation or a mock push as physical delivery evidence.
