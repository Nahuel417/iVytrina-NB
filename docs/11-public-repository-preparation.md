# Public repository transition

Status: local preparation only. No visibility, permission, secret or deployment changes are authorized by this document.

## Exposure review

The previous signature scan covered reachable local history and the remote merge
commits inspected through GitHub. Literal credential candidates were test fixtures,
mock values or interpolated references rather than confirmed live credentials.
Git author metadata uses a GitHub noreply address. Public identifiers and the
staging hostname are not secrets. Ignored `.dev.vars`, `.wrangler` and `build` must
never be uploaded or attached to issues.

Four historical image blobs include two shadcn logos and the two visual references
under `references/`, despite that directory now being ignored. The JPEG references
match the historical blobs and contain no non-JFIF metadata segments in the local
inspection. They are UI mockups; one includes a portrait/avatar whose provenance
is not established. Confirm redistribution rights for these images and vendored
skills before publication. Deleting a file from HEAD does not remove it from history.
Keep bundled license notices. No root license has been selected; public visibility
does not itself grant an open-source license. Do not invent license grants for
third-party assets or rewrite history without separate authorization.

There is no confirmed live credential requiring rotation from this review.
Arbitrary secret formats, deleted remote objects, unavailable old Actions attempts
and removed artifacts cannot be conclusively cleared by pattern scanning.

## Secret transition (manual, separately authorized)

1. Pause deployment workflow execution before changing secret scopes or visibility.
   Wait for running jobs to finish; do not assume disabling stops existing jobs.
2. Retain Meta/encryption secrets in the `staging` Environment. Create or confirm
   `CLOUDFLARE_STAGING_ACCOUNT_ID` and `CLOUDFLARE_STAGING_API_TOKEN` there using
   the credential owner or password manager, never logs or chat. GitHub cannot
   reveal an existing secret for copying. Do not generate a replacement without
   authorization if the original is unavailable.
3. Remove repository/organization grants exposing deployment credentials to this
   repository. Do not delete the Worker secrets in Cloudflare.
4. Both OFF and connect-only jobs now use Environment `staging`; OFF injects only
   Cloudflare credentials. CI receives no real credentials. Keep deployment
   paused and do not run untrusted code while protections are unavailable.

## Visibility and rules

Review collaborators and installed applications first. Publish only after resolving
asset rights and accepting the historical metadata exposure. While deployments
remain paused, activate rulesets targeting `develop`, `staging` and `main`:

- Active enforcement, exact branch targets, no bypass actors.
- Require pull requests, zero mandatory independent approvals.
- Require conversation resolution; block deletion and non-fast-forward updates.
- Require the actual GitHub Actions contexts `verify`, `e2e`, `db`, bound to
  GitHub Actions, exclusively for `develop` and `main`. PRs to `staging` do not
  run CI and must not require these contexts. Their merged push runs CD only.
- Require branches to be up to date before merging. Do not require signed commits
  or linear history unless separately chosen and supported by the existing flow.

Do not enable a generic update restriction that also prevents authorized PR merges.
Apply rules to administrators as well. Verify effective rules, not just saved UI.
Zero independent approvals allows the principal developer to merge their own PR;
it does not protect against that developer's compromised account or malicious
changes approved by the same person. Administrators can still change policy.

In Settings > Actions, keep the default token read-only and PR approval permission
disabled. Require approval for outside-contributor fork workflows; never send
write tokens or secrets to fork PRs. Do not add `pull_request_target` execution of
PR code. Limit allowed actions to the active pinned dependencies. The production
workflow is unchanged and disabled; its old floating action refs must be reviewed
before any future activation. Active action pins require upstream identity/content
verification before integration; the local preparation does not query upstream.

## Integration and automatic rollout

Integrate the current feature PR into `develop` after its required CI contexts
pass, then promote via an authorized `develop` to `staging` PR without rerunning CI.
Confirm that the
branch rules and Environment secret isolation are effective before resuming the
deployment workflow. Set Environment deployment branches to exactly `staging`,
removing the temporary PR merge-ref exception only after the push-trigger workflow
is installed. Do not rerun old PR-trigger runs with deployment credentials.

The push-trigger admission must still prove the exact merged promotion SHA, source
tree and current staging tip. Its checks supplement branch protection, not replace
it. Verify the resulting version, traffic and auth guards before separately
authorizing OAuth. No migration, Worker secret reload or Meta reconfiguration is
part of this transition.
