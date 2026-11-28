import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { activeTagMatches, reconcilePR, validateConfig, validateEvent, validateRevision, validatePush } from "../scripts/validate-staging-deploy.mjs";

test('push admits only a merged same-repository promotion owning the exact revision', () => {
  const sha = 'a'.repeat(40), repo = 'example/private';
  const event = { ref: 'refs/heads/staging', after: sha, deleted: false, forced: false, repository: { full_name: repo } };
  const pr = { merged: true, merge_commit_sha: sha, base: { ref: 'staging', repo: { full_name: repo } }, head: { ref: 'develop', sha, repo: { full_name: repo } } };
  assert.equal(validatePush(event, repo, sha, [pr]), sha);
  assert.throws(() => validatePush(event, repo, sha, []));
  assert.throws(() => validatePush(event, repo, sha, [pr, pr]));
  for (const patch of [{ merged: false }, { merge_commit_sha: 'b'.repeat(40) },
    { head: { ...pr.head, ref: 'other' } }, { head: { ...pr.head, repo: { full_name: 'fork/private' } } },
    { base: { ...pr.base, ref: 'main' } }]) {
    assert.throws(() => validatePush(event, repo, sha, [{ ...pr, ...patch }]));
  }
  for (const patch of [{ forced: true }, { deleted: true }, { ref: 'refs/heads/develop' }, { after: 'b'.repeat(40) }]) {
    assert.throws(() => validatePush({ ...event, ...patch }, repo, sha, [pr]));
  }
});

test("only a same-repository develop to staging merged PR is admitted", () => {
  const repository = "example/private";
  const sha = "a".repeat(40);
  const event = { action: "closed", pull_request: { merged: true, merge_commit_sha: sha, base: { ref: "staging", repo: { full_name: repository } }, head: { ref: "develop", sha, repo: { full_name: repository } } } };
  assert.equal(validateEvent(event, repository, sha), sha);
  event.number = 7;
  const live = { ...event.pull_request, number: 7 };
  reconcilePR(event, live, repository, sha);
  assert.throws(() => reconcilePR(event, { ...live, merged: false }, repository, sha));
  assert.throws(() => reconcilePR(event, { ...live, number: 8 }, repository, sha));
  for (const mutate of [e => e.action = "opened", e => e.pull_request.merged = false, e => e.pull_request.base.ref = "main", e => e.pull_request.head.ref = "other", e => e.pull_request.head.repo.full_name = "fork/private", e => e.pull_request.merge_commit_sha = "b".repeat(40)]) {
    const invalid = structuredClone(event);
    mutate(invalid);
    assert.throws(() => validateEvent(invalid, repository, sha));
  }
});

test("rejects a wrong checkout, different tree, or stale tip", () => {
  validateRevision("sha", "sha", "tree", "tree", "sha");
  for (const index of [1, 2, 4]) {
    const args = ["sha", "sha", "tree", "tree", "sha"];
    args[index] = "wrong";
    assert.throws(() => validateRevision(...args));
  }
});

test("skips only the matching fully active Cloudflare version", () => {
  const deployment = { versions: [{ version_id: "version", percentage: 100 }] };
  const version = { id: "version", annotations: { "workers/tag": "sha" } };
  assert.equal(activeTagMatches(deployment, version, "sha"), true);
  assert.equal(activeTagMatches(deployment, version, "other"), false);
  assert.throws(() => activeTagMatches(deployment, { ...version, id: "wrong" }, "sha"));
  assert.throws(() => activeTagMatches({ versions: [...deployment.versions, ...deployment.versions] }, version, "sha"));
});

test("requires staging resources, worker-first assets and previews explicitly off", () => {
  const source = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url)));
  const config = { ...source.env.staging, targetEnvironment: "staging" };
  validateConfig(config);
  for (const patch of [{ preview_urls: true }, { name: "production" }, { d1_databases: [] }, { r2_buckets: [{}] }, { assets: { binding: "ASSETS", run_worker_first: false } }, { routes: ["example.test/*"] }, { d1_databases: [{ ...config.d1_databases[0], database_id: "wrong" }] }]) {
    assert.throws(() => validateConfig({ ...config, ...patch }));
  }
});

test("admits only complete connect-only Instagram staging variables", () => {
  const source = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url)));
  const config = { ...source.env.staging, targetEnvironment: "staging" };
  const vars = { APP_ENV: "staging", INSTAGRAM_MODE: "connect-only", META_APP_ID: "123", META_LOGIN_CONFIG_ID: "789", INSTAGRAM_REDIRECT_URI: "https://ivytrina-social-staging.banconahuel417.workers.dev/api/instagram/callback" };
  validateConfig(config);
  const observability = {
    enabled: false, redact_query_string: true,
    logs: { enabled: false, invocation_logs: false, persist: false },
    traces: { enabled: false }, issues: { enabled: false },
  };
  validateConfig({ ...config, vars, observability });
  for (const override of [
    { enabled: true }, { logs: { ...observability.logs, invocation_logs: true } },
    { logs: { ...observability.logs, persist: true } }, { traces: { enabled: true } },
    { issues: { enabled: true } }, { logs: { ...observability.logs, destinations: ["unexpected"] } },
  ]) {
    assert.throws(() => validateConfig({ ...config, vars, observability: { ...observability, ...override } }), /capture to be disabled/);
  }
  for (const observability of [undefined, { enabled: true }, { enabled: true, redact_query_string: false }, { enabled: true, redact_query_string: "true" }]) {
    assert.throws(() => validateConfig({ ...config, vars, observability }), /requires query string redaction/);
  }
  for (const key of Object.keys(vars)) {
    const partial = { ...vars };
    delete partial[key];
    assert.throws(() => validateConfig({ ...config, vars: partial }));
  }
  for (const patch of [{ APP_ENV: "production" }, { META_APP_ID: "123\n" }, { META_APP_ID: 123 },
    { INSTAGRAM_MODE: "publish" }, { INSTAGRAM_REDIRECT_URI: `${vars.INSTAGRAM_REDIRECT_URI}?x=1` },
    { META_APP_SECRET: "fixture" }, { INSTAGRAM_KEY_V1: "fixture" }, { INSTAGRAM_PUBLISH: "true" }]) {
    assert.throws(() => validateConfig({ ...config, vars: { ...vars, ...patch } }), error => !error.message.includes("fixture"));
  }
});

test("workflow triggers and deployment interlocks remain fixed", () => {
  const workflow = name => readFileSync(new URL(`../.github/workflows/${name}.yml`, import.meta.url), "utf8");
  assert.match(workflow("ci"), /on:\s+pull_request:\s+branches: \[develop, main\]\s+types: \[opened, synchronize, reopened\]/);
  const ci = workflow("ci");
  assert.deepEqual([...ci.matchAll(/^  (\w+):\r?\n    runs-on: windows-latest$/gm)].map(match => match[1]), ["verify", "e2e", "db"]);
  assert.doesNotMatch(ci, /^    needs:|^  push:/m);
  const scripts = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).scripts;
  const jobs = { verify: ["test:verify"], e2e: ["test:e2e", "test:preview"], db: ["test:db"] };
  const files = { verify: ["package-manager", "smoke", "cicd", "basic-auth"], e2e: ["e2e/m1", "e2e/m1-journey", "staging-guard"], db: ["auth", "commerces", "d1-migrations"] };
  for (const [job, commands] of Object.entries(jobs)) {
    const body = ci.split(`\n  ${job}:`)[1].split(/\n  \w+:/)[0];
    assert.deepEqual([...body.matchAll(/- run: pnpm (test[^\s]*)/g)].map(match => match[1]), commands);
    assert.deepEqual(commands.flatMap(key => scripts[key].match(/tests\/[^\s]+\.test\.mjs/g)).sort(), files[job].map(name => `tests/${name}.test.mjs`).sort());
  }
  for (const [name, branch] of [["deploy-staging", "staging"], ["deploy-production", "main"]]) {
    const text = workflow(name);
    assert.ok(text.includes(`branches: [${branch}]`));
    if (branch === "main") {
      assert.match(text, /on:\s+pull_request:[\s\S]*?types: \[closed\]/);
      assert.match(text, /^    if: \$\{\{ false \}\}\s*$/m);
      assert.doesNotMatch(text, /--secrets-file|META_APP_SECRET|INSTAGRAM_KEY_V1/);
    } else {
      assert.match(text, /on:\s+push:\s+branches: \[staging\]/);
      assert.doesNotMatch(text, /^  (pull_request|workflow_dispatch|pull_request_target):/m);
      assert.match(text, /if: github.ref == 'refs\/heads\/staging' && github.event.deleted == false && github.event.forced == false/);
      assert.ok(text.indexOf('Admit promotion before reading candidate') < text.indexOf('Read declared staging mode'));
      assert.ok(text.indexOf('Admit exact current integrated tree') < text.indexOf('secrets.CLOUDFLARE_STAGING_API_TOKEN'));
      assert.match(text, /Reject stale candidate immediately before deployment/);
      assert.match(text, /CANDIDATE_SHA: \$\{\{ github.sha \}\}/);
      const [off, connect] = text.split("- name: Deploy connect-only");
      assert.match(off, /instagram_mode == 'off'/);
      assert.doesNotMatch(off, /--secrets-file|META_APP_SECRET|INSTAGRAM_KEY_V1/);
      assert.match(connect, /instagram_mode == 'connect-only'/);
      assert.match(connect, /--secrets-file \$file \*> \$null/);
      assert.match(connect, /finally\s*\{\s*Remove-Item -LiteralPath \$directory/);
    }
    assert.doesNotMatch(text, /migrations apply|pnpm test/);
  }
});

test('public CI is credential-free and active actions are immutable', () => {
  const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const cd = readFileSync(new URL('../.github/workflows/deploy-staging.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(ci, /secrets\.|pull_request_target|self-hosted|id-token:\s*write/);
  assert.match(ci, /permissions:\s+contents: read/);
  for (const text of [ci, cd]) {
    for (const [, action] of text.matchAll(/uses:\s*([^\s#]+)/g)) assert.match(action, /^[\w.-]+\/[\w.-]+@[a-f0-9]{40}$/);
    assert.equal([...text.matchAll(/uses: actions\/checkout@/g)].length, [...text.matchAll(/persist-credentials: false/g)].length);
  }
  const off = cd.split('\n  deploy:')[1].split('\n  deploy-connect-only:')[0];
  assert.match(off, /environment: staging/);
  const ordinaryStep = off.split('- name: Deploy connect-only')[0];
  assert.doesNotMatch(ordinaryStep, /secrets\.(META_APP_SECRET|INSTAGRAM_KEY_V1)/);
  const connect = cd.split('\n  deploy-connect-only:')[1];
  assert.match(connect, /environment: staging/);
});
