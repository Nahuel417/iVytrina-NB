# META G1: local simulated journey

Run `node --test tests/e2e/instagram.test.mjs` with the project's pinned Node and Microsoft Edge. The harness provisions temporary Worker state, seeds two verified owners and their stores, applies the Instagram schema, generates a throwaway key and disposes of its fixture. It does not use the developer database or send requests to Meta.

For manual development, use a disposable project copy with local auth and commerce initialized, apply `migrations/0003_instagram.sql` to that local D1 only, and set `INSTAGRAM_KEY_V1` to a securely generated base64-encoded 32-byte value in the copy's ignored `.dev.vars`. Open a commerce as its verified owner. Connect, prepare the fixed image, explicitly confirm and disconnect. A failed OAuth attempt must start again. The local SVG is only a simulation fixture.

Never retry an uncertain dispatch. Refresh the status and verify the outcome independently; preserve the operation for investigation. Disconnect removes locally usable credentials and cancels pending preparation, but cannot recall an already dispatched publication. Never put token material, keys, authorization URLs or OAuth callback URLs in operational logs.

## Local verification

Run `node --experimental-strip-types --test tests/instagram-faults.test.mjs tests/instagram-provider.test.mjs tests/instagram-schema.test.mjs` (21 passing cases). The fault suite uses temporary configuration, ephemeral D1 and an injected provider that never uses the network. It covers renewal success, expiry, simulated revocation and provider errors, absent or invalid keys, concurrent confirmation and disconnect during renewal. It also covers timeout, unreadable and empty results, a D1 result-write failure and disconnect after dispatch. Owner status reads do not call Meta. A dispatch record whose final write failed displays as unknown after five minutes and stays blocked from replay.

On Windows, use the installed pnpm tree and let the harness isolate D1 and Edge state. Independent verification could not load Wrangler from a copied pnpm tree: symlink creation failed, and the dereferenced copy could not resolve esbuild. The same fault tests passed with the installed tree. Run the D1 regressions serially with `node --test --test-concurrency=1 tests/auth.test.mjs tests/commerces.test.mjs tests/d1-migrations.test.mjs` if parallel dev servers contend for inspector port 9229. Typecheck, build, the Edge Instagram journey and both M1 Edge regressions passed locally.

Residual risk: simulated renewal failures prove no publish and no credential overwrite, not how live Meta classifies revocation. An uncertain result cannot be resolved automatically by local status reads. Live callback behavior and Meta delivery are unverified.

## Staging gate

Staging declares `observability.enabled: true` and `observability.redact_query_string: true`. Wrangler documents removal of query strings from request URLs in logs and traces. The deploy validator requires the boolean `true` for connect-only, but this only checks declared configuration. It does not establish protection for outgoing subrequests, stored events, exceptions, exports, Logpush, or live diagnostic tools. It does not redact bodies, headers, custom messages, or historical records.

OAuth callbacks carry `code` and `state` in the query; Meta exchanges and renewal may put access tokens and the app secret in outgoing URLs. The code exchange also uses a form body. Do not capture full URLs, bodies, authentication headers, cookies, raw errors, or browser traces during real OAuth.

Before activation, obtain separate approval for deployment, synthetic traffic and narrowly scoped event inspection. Keep Instagram off. Inventory active channels and sampling, then send one Basic-Auth-protected callback request containing unique fictitious `code` and `state` markers. Expect a 404, no Meta calls and no D1 writes. For outbound coverage, separately approve a temporary Basic Auth and Better Auth protected probe that performs one HTTPS request with a fictitious query marker to an approved non-Meta destination, without forwarding credentials; remove the probe after testing. Correlate by request or trace ID and a short time window, not by a query value. Use only the new correlated events, check storage and each active destination, and record pass/fail without exporting raw events. A missing event without a correlated positive control is inconclusive. If a channel leaks or cannot be verified, disable affected invocation logging, tracing or exports and verify again. Until every relevant channel is covered or disabled, keep OAuth off.

Run `node --test tests/e2e/instagram.test.mjs` to exercise connect-only in Edge. The disposable Worker uses `APP_ENV=staging`, an isolated D1 and a loopback callback; browser authorization and server token exchanges are intercepted. The test covers both authentication layers, connect/read/disconnect, hidden publication controls and blocked publication routes. It does not validate the deployed HTTPS origin or live Meta.

Separate follow-ups before activation:

1. Approve and update deployment validation for the Instagram variables.
2. Declare the staging configuration separately; this change leaves `wrangler.jsonc` untouched.
3. Verify that Cloudflare observability excludes sensitive OAuth data.
4. Apply and verify the remote D1 migration under separate authorization.
5. Provision staging secrets and configure the Meta app and callback.
6. Authorize and run the first real connection and disconnection without publication.

The Phase A configuration defaults to off when `INSTAGRAM_MODE` is absent. `wrangler.jsonc` is unchanged: the deployment validator accepts only `APP_ENV` in staging variables, and a regression check parses the file as strict JSON. The future staging declaration must set `INSTAGRAM_MODE=connect-only`, a valid `INSTAGRAM_APP_ID` and `INSTAGRAM_REDIRECT_URI=https://ivytrina-social-staging.banconahuel417.workers.dev/api/instagram/callback`. This requires a separately approved validator change. The Worker also needs staging-only `INSTAGRAM_APP_SECRET` and `INSTAGRAM_KEY_V1`, alongside the existing authentication secrets. Check Cloudflare observability separately before activation: request URLs and outgoing traces may contain OAuth codes, tokens or client secrets even though the application does not log them. Never activate while those values can be captured. The Worker denies publishing in connect-only mode; the panel cannot prepare or confirm a post.

The real adapter is not selected by the Worker. Before staging, obtain separate approval for the destination, credentials, migration, configuration, secrets and deployment. Select the real adapter only under an explicitly enabled protected staging policy; keep production off. Register the exact HTTPS callback, provision a professional test account with the appropriate app role, use an immutable public JPEG, and confirm the top-level redirect through unchanged Basic Auth and Better Auth. Validate wiring, provider errors and read-only reconciliation before any real publish. Actual publication needs separate authorization for the exact account and image and explicit confirmation in the UI.
