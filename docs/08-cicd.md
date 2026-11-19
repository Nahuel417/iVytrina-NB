# Git and CI/CD delivery

Status: local preparation only. Both deployment jobs are unconditionally disabled.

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

Staging admission reconciles the close event with the GitHub PR API and requires a same-repository merged develop-to-staging PR,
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

GitHub private Free branch rules remain operational policy, not enforced protection.
Repository secrets are accessible to trusted workflow authors, not isolated by branch.
The replay guard reads the active Cloudflare version and skips deployment when its
tag matches the integrated SHA. This is not a history-wide guarantee after a manual
rollback. Runtime API compatibility and acceptance in GitHub remain unverified;
do not activate either job based solely on local tests.
