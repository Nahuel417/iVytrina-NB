# META G1: local simulated journey

Run `node --test tests/e2e/instagram.test.mjs` with the project's pinned Node and Microsoft Edge. The harness provisions temporary Worker state, seeds two verified owners and their stores, applies the Instagram schema, generates a throwaway key and disposes of its fixture. It does not use the developer database or send requests to Meta.

For manual development, use a disposable project copy with local auth and commerce initialized, apply `migrations/0003_instagram.sql` to that local D1 only, and set `INSTAGRAM_KEY_V1` to a securely generated base64-encoded 32-byte value in the copy's ignored `.dev.vars`. Open a commerce as its verified owner. Connect, prepare the fixed image, explicitly confirm and disconnect. A failed OAuth attempt must start again. The local SVG is only a simulation fixture.

Never retry an uncertain dispatch. Refresh the status and verify the outcome independently; preserve the operation for investigation. Disconnect removes locally usable credentials and cancels pending preparation, but cannot recall an already dispatched publication. Never put token material, keys, authorization URLs or OAuth callback URLs in operational logs.

## Local verification

Run `node --experimental-strip-types --test tests/instagram-faults.test.mjs tests/instagram-provider.test.mjs tests/instagram-schema.test.mjs` (21 passing cases). The fault suite uses temporary configuration, ephemeral D1 and an injected provider that never uses the network. It covers renewal success, expiry, simulated revocation and provider errors, absent or invalid keys, concurrent confirmation and disconnect during renewal. It also covers timeout, unreadable and empty results, a D1 result-write failure and disconnect after dispatch. Owner status reads do not call Meta. A dispatch record whose final write failed displays as unknown after five minutes and stays blocked from replay.

On Windows, use the installed pnpm tree and let the harness isolate D1 and Edge state. Independent verification could not load Wrangler from a copied pnpm tree: symlink creation failed, and the dereferenced copy could not resolve esbuild. The same fault tests passed with the installed tree. Run the D1 regressions serially with `node --test --test-concurrency=1 tests/auth.test.mjs tests/commerces.test.mjs tests/d1-migrations.test.mjs` if parallel dev servers contend for inspector port 9229. Typecheck, build, the Edge Instagram journey and both M1 Edge regressions passed locally.

Residual risk: simulated renewal failures prove no publish and no credential overwrite, not how live Meta classifies revocation. An uncertain result cannot be resolved automatically by local status reads. Live callback behavior and Meta delivery are unverified.

## Staging gate

The real adapter is not selected by the Worker. Before staging, obtain separate approval for the destination, credentials, migration, configuration, secrets and deployment. Select the real adapter only under an explicitly enabled protected staging policy; keep production off. Register the exact HTTPS callback, provision a professional test account with the appropriate app role, use an immutable public JPEG, and confirm the top-level redirect through unchanged Basic Auth and Better Auth. Validate wiring, provider errors and read-only reconciliation before any real publish. Actual publication needs separate authorization for the exact account and image and explicit confirmation in the UI.
