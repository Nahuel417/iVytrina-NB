import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { access, mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const USER = "staging-qa";
const PASS = "synthetic-staging-pass-7f3c1a";

async function hasStagingBuild() {
  try {
    await access("build/server/wrangler.json");
    const { readFile } = await import("node:fs/promises");
    const config = JSON.parse(await readFile("build/server/wrangler.json", "utf8"));
    return config?.vars?.APP_ENV === "staging";
  } catch {
    return false;
  }
}

async function freePort() {
  const socket = createServer();
  await new Promise((resolve, reject) => {
    socket.once("error", reject);
    socket.listen(0, "127.0.0.1", resolve);
  });
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

function stop(child) {
  if (process.platform === "win32") {
    spawnSync("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], { encoding: "utf8" });
  } else {
    child.kill("SIGTERM");
  }
  return new Promise((resolve) => {
    if (child.exitCode !== null) return resolve();
    child.once("exit", resolve);
  });
}

async function removeWithRetry(path) {
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      await rm(path, { recursive: true, force: true });
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }
}

test("staging without Basic Auth secrets fails closed", { timeout: 120000 }, async (t) => {
  if (!(await hasStagingBuild())) {
    assert.fail("Missing staging build. Run $env:CLOUDFLARE_ENV='staging'; pnpm run build; Remove-Item Env:CLOUDFLARE_ENV");
  }

  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const persist = await mkdtemp(join(tmpdir(), "staging-failclosed-"));

  const child = spawn(
    process.execPath,
    [
      "node_modules/wrangler/bin/wrangler.js",
      "dev",
      "--config",
      "build/server/wrangler.json",
      "--local",
      "--ip",
      "127.0.0.1",
      "--port",
      String(port),
      "--persist-to",
      persist,
    ],
    {
      env: { ...process.env, CI: "true", WRANGLER_SEND_METRICS: "false" },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let logs = "";
  child.stdout.on("data", (data) => { logs = (logs + data).slice(-16000); });
  child.stderr.on("data", (data) => { logs = (logs + data).slice(-16000); });

  try {
    let ready = false;
    for (let attempt = 0; attempt < 120; attempt++) {
      if (child.exitCode !== null) throw new Error(`Server exited: ${child.exitCode}\n${logs}`);
      try {
        await fetch(origin, { signal: AbortSignal.timeout(2000) });
        ready = true;
        break;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
    assert.ok(ready, `Server did not become ready\n${logs}`);

    for (const path of ["/", "/api/auth/get-session", "/favicon.svg"]) {
      const response = await fetch(origin + path);
      assert.equal(response.status, 503, `${path} must fail closed without secrets\n${logs}`);
      assert.equal(response.headers.get("cache-control"), "no-store");
    }
  } finally {
    await stop(child);
    await removeWithRetry(persist);
  }
});

for (const instagramMode of ['off', 'connect-only']) test(`staging ${instagramMode} requires HTTP Basic Auth before SSR, APIs and assets`, { timeout: 120000 }, async (t) => {
  if (!(await hasStagingBuild())) {
    assert.fail("Missing staging build. Run $env:CLOUDFLARE_ENV='staging'; pnpm run build; Remove-Item Env:CLOUDFLARE_ENV");
  }

  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const valid = `Basic ${Buffer.from(`${USER}:${PASS}`).toString("base64")}`;
  const invalid = `Basic ${Buffer.from(`${USER}:wrong-password`).toString("base64")}`;
  const persist = await mkdtemp(join(tmpdir(), "staging-preview-"));

  // Applying the versioned migrations to an empty local database proves the
  // schema is deployable and gives the preview Worker a usable D1.
  const migrated = spawnSync(
    process.execPath,
    [
      "node_modules/wrangler/bin/wrangler.js",
      "d1",
      "migrations",
      "apply",
      "DB",
      "--local",
      "--config",
      "build/server/wrangler.json",
      "--persist-to",
      persist,
    ],
    { encoding: "utf8", env: { ...process.env, CI: "true", WRANGLER_SEND_METRICS: "false" }, timeout: 60000 },
  );
  assert.equal(migrated.status, 0, migrated.stderr + migrated.stdout);
  const { hashPassword } = await import('better-auth/crypto');
  const fixturePassword = 'Synthetic-owner-password-1234';
  const hash = await hashPassword(fixturePassword);
  const now = Date.now();
  const seed = spawnSync(process.execPath, [
    'node_modules/wrangler/bin/wrangler.js', 'd1', 'execute', 'DB', '--local',
    '--config', 'build/server/wrangler.json', '--persist-to', persist,
    '--command', `INSERT INTO user(id,name,email,emailVerified,createdAt,updatedAt,role) VALUES ('fixture-owner','Synthetic Owner','owner@example.test',1,${now},${now},'user'); INSERT INTO account(id,accountId,providerId,userId,password,createdAt,updatedAt) VALUES ('fixture-account','fixture-owner','credential','fixture-owner','${hash}',${now},${now});`,
  ], { encoding: 'utf8', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  assert.equal(seed.status, 0, 'Synthetic authentication seed must succeed');

  const child = spawn(
    process.execPath,
    [
      "node_modules/wrangler/bin/wrangler.js",
      "dev",
      "--config",
      "build/server/wrangler.json",
      "--local",
      "--ip",
      "127.0.0.1",
      "--port",
      String(port),
      "--persist-to",
      persist,
      "--var",
      `STAGING_BASIC_USER:${USER}`,
      "--var",
      `STAGING_BASIC_PASS:${PASS}`,
      "--var",
      "AUTH_SECRET:synthetic-preview-auth-fixture-not-for-deployment",
      '--var', `INSTAGRAM_MODE:${instagramMode}`,
    ],
    {
      env: { ...process.env, CI: "true", WRANGLER_SEND_METRICS: "false" },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let logs = "";
  child.stdout.on("data", (data) => { logs = (logs + data).slice(-16000); });
  child.stderr.on("data", (data) => { logs = (logs + data).slice(-16000); });

  try {
    let ready = false;
    for (let attempt = 0; attempt < 120; attempt++) {
      if (child.exitCode !== null) throw new Error(`Server exited: ${child.exitCode}\n${logs}`);
      try {
        await fetch(origin, { signal: AbortSignal.timeout(2000) });
        ready = true;
        break;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
    assert.ok(ready, `Server did not become ready\n${logs}`);

    // No credentials: SSR, the API and static files are all rejected.
    for (const path of ["/", "/api/auth/get-session", "/favicon.svg", "/does-not-exist"]) {
      const response = await fetch(origin + path);
      assert.equal(response.status, 401, `${path} must require credentials\n${logs}`);
      assert.match(response.headers.get("www-authenticate") ?? "", /^Basic realm=/);
      assert.doesNotMatch(await response.text(), /<html/i);
    }

    // Wrong credentials and non-Basic schemes are rejected too.
    assert.equal((await fetch(origin, { headers: { Authorization: invalid } })).status, 401);
    assert.equal((await fetch(origin, { headers: { Authorization: "Bearer staging-token" } })).status, 401);

    // Valid credentials unlock SSR.
    const home = await fetch(origin, { headers: { Authorization: valid } });
    assert.equal(home.status, 200, logs);
    assert.match(home.headers.get("content-type") ?? "", /text\/html/);
    const html = await home.text();
    assert.match(html, /<html lang="es"/);
    assert.match(html, /<h1[^>]*>iVytrina<\/h1>/);
    assert.doesNotMatch(html, /Buzón local/);

    // Static assets are reachable only with credentials.
    const assetPath = html.match(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+)"/)?.[1];
    assert.ok(assetPath, "SSR document must preload a client module");
    assert.equal((await fetch(new URL(assetPath, origin))).status, 401, "assets must be behind the guard");
    const asset = await fetch(new URL(assetPath, origin), { headers: { Authorization: valid } });
    assert.equal(asset.status, 200);
    assert.ok((await asset.text()).length > 0);

    // Staging disables the local mailbox and public registration.
    assert.equal((await fetch(`${origin}/local-mailbox`, { headers: { Authorization: valid } })).status, 404);
    assert.equal((await fetch(`${origin}/api/local-mailbox`, { headers: { Authorization: valid } })).status, 404);
    assert.equal((await fetch(`${origin}/auth/register`, { headers: { Authorization: valid } })).status, 404);
    const signUp = await fetch(`${origin}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { Authorization: valid, "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify({ name: "Synthetic", email: "synthetic@example.test", password: "Synthetic-pass-1234" }),
    });
    assert.ok(signUp.status >= 400 && signUp.status < 500, `sign-up disabled, got ${signUp.status}`);

    // Login stays available in staging and the migrated D1 answers sessions.
    assert.equal((await fetch(`${origin}/auth/login`, { headers: { Authorization: valid } })).status, 200);
    assert.equal((await fetch(`${origin}/api/auth/get-session`, { headers: { Authorization: valid } })).status, 200);
    const data = await fetch(`${origin}/commerces/mine.data`, { headers: { Authorization: valid }, redirect: 'manual' });
    assert.equal(data.status, 202, 'React Router encodes data redirects, not an outer HTTP 303');
    const encoded = await data.text();
    assert.doesNotMatch(encoded, /<!doctype|<html/i);
    assert.match(encoded, /%2Fcommerces%2Fmine/);
    assert.doesNotMatch(encoded, /mine\.data/);
    const filtered = await fetch(`${origin}/commerces/mine.data?_routes=routes/my-commerces`, { headers: { Authorization: valid }, redirect: 'manual' });
    assert.equal(filtered.status, 202);
    assert.match(await filtered.text(), /%2Fcommerces%2Fmine/);
    const direct = await fetch(`${origin}/commerces/mine`, { headers: { Authorization: valid }, redirect: 'manual' });
    assert.equal(direct.status, 303);
    assert.equal(new URL(direct.headers.get('location'), origin).searchParams.get('next'), '/commerces/mine');
    const { chromium } = await import('@playwright/test');
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
      const context = await browser.newContext({ httpCredentials: { username: USER, password: PASS } });
      const page = await context.newPage();
      await page.goto(origin);
      await page.waitForLoadState('networkidle');
      const link = page.locator('a[href="/commerces/mine"]').first();
      await link.click();
      await page.waitForURL('**/auth/login?next=*');
      await page.locator('input[type="password"]').waitFor();
      assert.equal(new URL(page.url()).searchParams.get('next'), '/commerces/mine');
      assert.equal(await page.getByRole('heading', { name: 'Algo salió mal', exact: true }).count(), 0);
      assert.ok(await page.locator('input[type="password"]').count());
      await page.locator('input[type="email"]').fill('owner@example.test');
      await page.locator('input[type="password"]').fill(fixturePassword);
      await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
      await page.waitForURL('**/commerces/mine');
      await page.getByRole('heading', { name: 'Mis comercios', exact: true }).waitFor();
      const denied = await context.request.get(`${origin}/api/admin/applications`);
      assert.equal(denied.status(), 403);
      await context.close();
    } finally { await browser.close(); }

    // The sanitized request keeps method, body and origin headers: the public
    // intake API must still validate and persist a well-formed request.
    const intake = await fetch(`${origin}/api/commerce-requests`, {
      method: "POST",
      headers: { Authorization: valid, "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify({
        contactName: "Contacto sintético",
        commerceName: "Comercio sintético",
        email: "synthetic@example.test",
        whatsapp: "+5491100000000",
        city: "Ciudad sintética",
        mode: "delivery",
      }),
    });
    assert.equal(intake.status, 201, logs);
    assert.deepEqual(await intake.json(), { ok: true });
  } finally {
    await stop(child);
    await removeWithRetry(persist);
  }
});
