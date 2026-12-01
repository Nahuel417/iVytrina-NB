# Git and CI/CD delivery

Status: staging uses promotion admission; production remains unconditionally disabled.

The current policy supersedes earlier direct-push staging instructions:
`feat/* → develop → staging → main`, using human PR merges.
CI runs only for opened, synchronize and reopened PR events targeting develop or main,
on Windows. Staging CD builds but does not run tests or migrations.

CI uses three independent `windows-latest` jobs with frozen pnpm installs and
dependency caching. To reproduce each job with dependencies installed:

| Job | Local sequence |
| --- | --- |
| `verify` | `pnpm run typecheck`, `pnpm test:verify`, `pnpm run build` |
| `e2e` | `pnpm test:e2e`, build with `CLOUDFLARE_ENV=staging`, `pnpm test:preview` |
| `db` | `pnpm test:db` |

Run preview only after the staging build; in PowerShell, set
`$env:CLOUDFLARE_ENV='staging'` for the build and clear it afterward.
The `db` job tests auth and commerce persistence plus ordered D1 migrations,
schema integrity and rejected foreign-key and check-constraint violations.
All test databases are isolated and local. `pnpm test` is unchanged for local development.

Staging runs on pushes exclusively to `staging`. Before exposing deployment credentials,
admission resolves the event SHA's associated PRs through the GitHub API and requires
exactly one same-repository merged develop-to-staging PR owning that merge SHA,
the exact resulting SHA, equality with the PR head tree, and the current staging tip.
The tip is checked again before deployment. Concurrency serializes deployments;
pending runs may be replaced and ordering is not guaranteed. A merge arriving after
the last check can still race with publication. Manual deployments must not compete.
Tree equality intentionally rejects merge resolutions differing from the source tree.

The build validator rejects unexpected bindings and sets `preview_urls: false`
in the generated artifact, because the Vite adapter omits that source setting.
Secrets are preserved by Wrangler; never upload the temporary secret JSON to GitHub.
Production remains blocked and needs real, separately authorized resource identifiers
and credential isolation before any activation. Its placeholder validation is not approval.

Before activation: publish only after authorized commits/push/PR, prove CI on Windows,
exercise closed merged events without deployment credentials, validate token resource
scope, then authorize a first controlled deployment. Record PR, SHA, run, version and URL.
Check Basic Auth separately after publishing. An uncertain deploy requires read-only
inspection before retry. No automatic migrations or restoration are allowed.

The Environment may restrict deployments exclusively to the `staging` branch:
push runs use `refs/heads/staging`, not a PR merge ref. Remove the temporary
PR-ref exception manually only after authorizing the updated workflow.

Branch rules must require reviewed PRs and disallow direct/force pushes and bypass
for all actors able to change staging or its workflow/validator. This cannot be
enforced by a workflow stored in the branch it protects: a permitted direct push
could replace the admission script itself. Verify effective rules and bypass lists
before relying on this guarantee. If the hosting plan cannot enforce these rules,
that remains an operational security limitation, not a guarantee of this validator.
Repository secrets are accessible to trusted workflow authors, not isolated by branch.
The replay guard reads the active Cloudflare version and skips deployment when its
tag matches the integrated SHA. This is not a history-wide guarantee after a manual
rollback. Runtime API compatibility and acceptance in GitHub remain unverified;
do not activate either job based solely on local tests.

## Recovering a promotion missed while staging CD was disabled

Re-enabling the staging workflow does not replay a push that happened while it was
disabled. Do not push directly to `staging`, manually deploy, or rerun an older
workflow run to compensate.

Recover through a new, authorized promotion:

1. Confirm the staging workflow is enabled, the `staging` Environment accepts only
   the `staging` branch, and the branch protections and deployment secrets remain
   in effect.
2. If `develop` has no new, useful change to promote, first merge a useful change
   into `develop` through its normal PR and required CI checks. Do not create a
   no-op change solely to trigger deployment.
3. Open a new PR from `develop` to `staging` and merge it through the protected
   promotion process. Staging does not run CI; this merge's push is the CD trigger.
4. Confirm the new run validates the merged PR and current `staging` tip, then
   record the PR, merge SHA, run, and deployed Cloudflare version. Verify the
   expected version is active before treating recovery as complete.

If no run starts, or admission or deployment fails, stop and inspect the event,
PR, branch tip, and run logs before taking another action. Do not bypass admission
or use an old run as a substitute for a new promotion.
