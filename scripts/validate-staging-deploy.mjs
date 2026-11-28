import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

// Admission checks run before dependency installation and again before publishing.
export function validateEvent(event, repository, candidate) {
  const pr = event.pull_request;
  assert.equal(event.action, "closed");
  assert.equal(pr?.merged, true);
  assert.equal(pr.base.ref, "staging");
  assert.equal(pr.head.ref, "develop");
  assert.equal(pr.base.repo.full_name, repository);
  assert.equal(pr.head.repo.full_name, repository);
  assert.match(candidate, /^[a-f0-9]{40}$/);
  assert.equal(pr.merge_commit_sha, candidate);
  assert.match(pr.head.sha, /^[a-f0-9]{40}$/);
  return pr.head.sha;
}

export function validateConfig(c) {
  assert.equal(c.name, "ivytrina-social-staging");
  assert.equal(c.targetEnvironment, "staging");
  const vars = c.vars;
  assert.ok(vars && Object.getPrototypeOf(vars) === Object.prototype && vars.APP_ENV === "staging", "Invalid staging variables");
  const keys = Object.keys(vars);
  assert.ok(keys.includes("APP_ENV"), "Invalid staging variables");
  if (keys.length !== 1) {
    assert.ok(keys.length === 5 && ["META_APP_ID", "META_LOGIN_CONFIG_ID", "INSTAGRAM_MODE", "INSTAGRAM_REDIRECT_URI"].every(key => keys.includes(key)), "Unexpected or incomplete staging variables");
    assert.ok(vars.INSTAGRAM_MODE === "connect-only", "Invalid Instagram mode");
    for (const id of [vars.META_APP_ID, vars.META_LOGIN_CONFIG_ID]) {
      assert.ok(typeof id === "string" && /^[0-9]+$/.test(id) && !/\s/.test(id), "Invalid Meta identifier");
    }
    assert.ok(vars.INSTAGRAM_REDIRECT_URI === "https://ivytrina-social-staging.banconahuel417.workers.dev/api/instagram/callback", "Invalid Instagram redirect URI");
    assert.ok(c.observability?.redact_query_string === true, "Instagram connect-only requires query string redaction");
    const { enabled, logs, traces, issues } = c.observability;
    assert.ok(enabled === false && logs?.enabled === false && logs.invocation_logs === false &&
      logs.persist === false && traces?.enabled === false && issues?.enabled === false &&
      [logs.destinations, traces.destinations].every(v => v == null || Array.isArray(v) && v.length === 0),
    "Instagram connect-only requires observability capture to be disabled");
  }
  assert.equal(c.assets?.binding, "ASSETS");
  assert.equal(c.assets?.run_worker_first, true);
  assert.equal(c.preview_urls, false);
  assert.equal(c.d1_databases?.length, 1);
  const db = c.d1_databases[0];
  assert.equal(db.binding, "DB");
  assert.equal(db.database_name, "ivytrina-nb-staging");
  assert.equal(db.database_id, "ba1f35fc-6047-4bcc-939d-0c931634f0ec");
  assert.deepEqual([...c.secrets.required].sort(), ["AUTH_SECRET", "STAGING_BASIC_PASS", "STAGING_BASIC_USER"]);
  for (const key of ["r2_buckets", "services", "routes", "kv_namespaces", "hyperdrive", "queues", "durable_objects", "dispatch_namespaces", "analytics_engine_datasets", "workflows", "mtls_certificates", "send_email", "browser", "ai", "vectorize", "unsafe"]) {
    const value = c[key];
    const empty = v => v == null || (Array.isArray(v) ? v.length === 0 : typeof v === "object" && Object.values(v).every(empty));
    assert.ok(empty(value), `Unexpected binding: ${key}`);
  }
  assert.ok(!c.env);
}

export function validateRevision(candidate, checkout, integratedTree, sourceTree, tip) {
  assert.equal(checkout, candidate, "Unexpected checkout SHA");
  assert.equal(integratedTree, sourceTree, "Integrated tree differs from PR head");
  assert.equal(tip, candidate, "Stale staging candidate");
}

export function validatePush(event, repository, candidate, pulls) {
  assert.equal(event.ref, 'refs/heads/staging');
  assert.equal(event.deleted, false);
  assert.equal(event.forced, false);
  assert.equal(event.repository.full_name, repository);
  assert.equal(event.after, candidate);
  assert.match(candidate, /^[a-f0-9]{40}$/);
  const matches = pulls.filter(pr => pr.merge_commit_sha === candidate && pr.merged === true);
  assert.equal(matches.length, 1, 'Exactly one merged promotion must own the pushed revision');
  return validateEvent({ action: 'closed', pull_request: matches[0] }, repository, candidate);
}

export function reconcilePR(event, live, repository, candidate) {
  assert.equal(live.number, event.number);
  assert.equal(validateEvent({ action: "closed", pull_request: live }, repository, candidate), event.pull_request.head.sha);
}

async function get(url, token) {
  assert.ok(token, "Missing API credential");
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`Read-only API request failed: HTTP ${response.status}`);
  return response.json();
}

export function activeTagMatches(deployment, version, candidate) {
  assert.equal(deployment.versions.length, 1, "Unexpected split deployment");
  assert.equal(deployment.versions[0].percentage, 100);
  assert.equal(version.id, deployment.versions[0].version_id);
  return version.annotations?.["workers/tag"] === candidate;
}

if (process.argv[1]?.endsWith("validate-staging-deploy.mjs")) {
  if (process.argv[2] === "mode") {
    const { vars } = JSON.parse(readFileSync("wrangler.jsonc", "utf8")).env.staging;
    const mode = vars.INSTAGRAM_MODE ?? "off";
    assert.ok(mode === "off" || mode === "connect-only", "Invalid staging mode");
    writeFileSync(process.env.GITHUB_OUTPUT, `mode=${mode}\n`, { flag: "a" });
  } else if (process.argv[2] === "config") {
    // The Vite adapter omits this setting from its flattened output.
    const source = JSON.parse(readFileSync("wrangler.jsonc", "utf8"));
    assert.equal(source.env.staging.preview_urls, false);
    const config = JSON.parse(readFileSync("build/server/wrangler.json", "utf8"));
    config.preview_urls ??= false;
    validateConfig(config);
    if (process.env.EXPECTED_MODE) assert.equal(config.vars.INSTAGRAM_MODE ?? "off", process.env.EXPECTED_MODE);
    writeFileSync("build/server/wrangler.json", JSON.stringify(config, null, 2));
    if (process.env.GITHUB_OUTPUT) {
      writeFileSync(process.env.GITHUB_OUTPUT, `instagram_mode=${config.vars.INSTAGRAM_MODE ?? "off"}\n`, { flag: "a" });
    }
  } else if (process.argv[2] === "replay") {
    const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token, CANDIDATE_SHA: candidate, GITHUB_OUTPUT: output } = process.env;
    assert.equal(account, "db33280b69e75577cd03a973c4affb80");
    assert.match(candidate, /^[a-f0-9]{40}$/);
    const api = `https://api.cloudflare.com/client/v4/accounts/${account}/workers/scripts/ivytrina-social-staging`;
    const deployments = await get(`${api}/deployments`, token);
    assert.equal(deployments.success, true);
    const active = deployments.result.deployments[0];
    const id = active.versions[0].version_id;
    assert.match(id, /^[a-f0-9-]{36}$/);
    const version = await get(`${api}/versions/${id}`, token);
    assert.equal(version.success, true);
    writeFileSync(output, `already_active=${activeTagMatches(active, version.result, candidate)}\n`, { flag: "a" });
  } else {
    const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
    const repository = process.env.GITHUB_REPOSITORY;
    const candidate = process.env.CANDIDATE_SHA;
    const linked = await get(`https://api.github.com/repos/${repository}/commits/${candidate}/pulls?per_page=100`, process.env.GH_TOKEN);
    assert.ok(Array.isArray(linked) && linked.length < 100, 'Ambiguous PR association');
    const pulls = await Promise.all(linked.filter(pr => pr.merge_commit_sha === candidate).map(pr => {
      assert.ok(Number.isSafeInteger(pr.number) && pr.number > 0);
      return get(`https://api.github.com/repos/${repository}/pulls/${pr.number}`, process.env.GH_TOKEN);
    }));
    const head = validatePush(event, repository, candidate, pulls);
    const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
    validateRevision(process.env.CANDIDATE_SHA, git("rev-parse", "HEAD"), git("rev-parse", "HEAD^{tree}"), git("rev-parse", `${head}^{tree}`), git("ls-remote", "origin", "refs/heads/staging").split(/\s/)[0]);
  }
  console.log("Staging admission passed.");
}
