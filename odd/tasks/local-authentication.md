# Local authentication
Objective: implement the approved local authentication slice. No Git, commits or remote services authorized.
Route: inline; runner: pnpm test (node:test), typecheck, build. Forecast: 700–1000 authored lines; no PR planned.

## Specs
- S1: "apruebo diseno minimo, para probar local google y correo real quedaran como pendiente por el momento". Better Auth with user/session/account/verification tables in local D1; public registration never grants administrator privileges.
- S2: Approved minimum: registration, sign-in, sign-out, email verification and password recovery; local-only test mailbox, no real sends and no token logging. Verify rejection before verification, session invalidation, one-use recovery and mailbox disabled outside development.
- S3: "si apruebo, no quiero confirmacion de mail ni nada para mi cuenta"; "si" to email/password. Controlled local command creates the initial administrator with a password hash and verified email. No public bootstrap endpoint or registration exception.
- S4: No external services, Git initialization, branches or commits. Google and real mail remain pending, not removed from the MVP. Free Workers CPU suitability is unproven.

## Tasks
- T1 [S1,S2,S4] inline — checked: local D1/auth/mailbox with public-interface regression tests; no commit authorized. Risk: items 2,5.
- T2 [S2,S3] inline — checked: minimal functional screens and controlled local setup/admin commands, tests and docs; no commit authorized. Risk: item 2.
- T3 [S1–S4] inline + independent verification — checked: full checks and isolated security verification, both original blockers resolved. Manual browser/TTY checks deferred explicitly; no commit authorized. Risk: items 2,5.

## Log
- L1: User: "si" after proposal to advance local authentication and local test mailbox without real sends or disabling verification.
- L2: User approved: "apruebo diseno minimo, para probar local google y correo real quedaran como pendiente por el momento".
- L3: Explorer found Better Auth 1.7.14 direct D1 support. Validate getPlatformProxy bootstrap rather than exposing an HTTP setup endpoint. No Git baseline exists; use an external pre-change snapshot for comparison. Mail delivery/Google/production readiness remain pending.
- L4: RED observed: new integration test failed before implementation (missing scripts). GREEN: full pnpm test 6/6 in dev and preview modes, typecheck/build pass; audit has no known findings. Test verifies admin hash/verified login, no second admin or public role override, unverified login rejection, verification, logout, reset one-use/session invalidation, foreign-origin rejection and preview exclusion. Existing SSR home/assets/404 remain covered. Mechanical UI detector returned no findings. Browser hydration not yet tested.
- L5: Baseline snapshot: external auth-baseline-629b7d6365554adea8a7ed2891bf962d under approved temporary root. Implementation is inline; no writer trigger applies. Independent verifier required for item 2 (identity/bootstrap/mailbox) and item 5 (dependencies). No commit or PR will be made; user explicitly excluded them.
- L6: Independent verifier reproduced a flaky assertion comparing D1 timing metadata and lacked a TTY to prove the full admin command. One correction batch compares logical rows and adds explicit bounded JSON stdin support to the local command (no secrets in argv). The verifier's limited recheck passed the integration test and real pnpm auth:admin --stdin, rejected malformed/extra/oversized input and duplicate admin with rows unchanged. Interactive hidden-password prompt and browser hydration remain manually unverified, documented rather than claimed. Baseline/current SSR home and 404 matched; a client-asset 403 appeared in both baseline and candidate in verifier scratch (pre-existing), while parent full suites passed.
- L7: Final parent pnpm test passed 6/6 after correction. Typecheck/build passed; dev/preview 6/6 and audit without known vulnerabilities observed before the CLI-only correction. Actual pnpm auth:setup succeeded, creating only the local database and ignored secret file; no real administrator was created. Removed the baseline and verifier scratch directories. Google, real mail/domain, staging/production and Workers Free CPU suitability remain pending. No remote operations, Git, commits or running app server left behind.
