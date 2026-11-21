import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { cp, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, parse } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:net";
import { chromium } from "@playwright/test";

export const password = "Commerce-test-password-829!";

async function freePort() {
  const socket = createServer();
  await new Promise((resolve) => socket.listen(0, "127.0.0.1", resolve));
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

/**
 * Creates an isolated project copy, seeds it, starts the local Worker and
 * launches Edge. Every runtime artifact stays in the scratch directory.
 */
export async function createHarness({ label = "m1-e2e", seed, instagram = false, configure, httpCredentials } = {}) {
  const root = new URL("../../", import.meta.url);
  let scratchParent = await realpath(tmpdir());
  if (process.platform === "win32") {
    const volume = (directory) => parse(directory).root.toLowerCase();
    const dependencies = await realpath(new URL("node_modules", root));
    // Vite's CSS rebasing can emit malformed font URLs across Windows volumes.
    if (volume(scratchParent) !== volume(dependencies)) {
      // Keep the isolated project outside the checkout and on its volume.
      scratchParent = await realpath(fileURLToPath(new URL("../", root)));
      assert.equal(volume(scratchParent), volume(dependencies), "E2E workspace and dependencies must share a Windows volume");
    }
  }
  const scratch = await mkdtemp(join(scratchParent, `${label}-`));
  let child;
  let browser;
  let logs = "";

  const close = async () => {
    if (browser) await browser.close().catch(() => {});
    if (child && child.exitCode === null) {
      if (process.platform === "win32") {
        spawnSync("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"]);
      } else {
        child.kill("SIGTERM");
      }
      await new Promise((resolve) => (child.exitCode !== null ? resolve() : child.once("exit", resolve)));
    }
    await rm(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  };

  try {
    for (const path of ["app", "public", "workers", "scripts", "package.json", "pnpm-workspace.yaml", "pnpm-lock.yaml", "wrangler.jsonc", "vite.config.ts", "react-router.config.ts", "tsconfig.json"]) {
      await cp(new URL(path, root), join(scratch, path), { recursive: true });
    }
    await symlink(new URL("node_modules", root), join(scratch, "node_modules"), "junction");

    const run = (file, ...args) => spawnSync(process.execPath, ["--experimental-strip-types", file, ...args], {
      cwd: scratch,
      encoding: "utf8",
      timeout: 60000,
      env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
    });
    for (const command of [["scripts/local-auth.mjs", "setup"], ["scripts/local-commerce.mjs", "setup"]]) {
      const result = run(...command);
      assert.equal(result.status, 0, result.stderr);
    }
    if (instagram) {
      const vars = await import('node:fs/promises');
      const { randomBytes } = await import('node:crypto');
      await vars.appendFile(join(scratch, '.dev.vars'), `\nINSTAGRAM_KEY_V1=${randomBytes(32).toString('base64')}\n`);
      await cp(new URL('migrations/0003_instagram.sql', root), join(scratch, 'instagram.sql'));
    }
    if (seed) {
      await writeFile(join(scratch, "seed.mjs"), seed);
      const result = run("seed.mjs");
      assert.equal(result.status, 0, result.stderr);
    }

    const port = await freePort();
    const origin = `http://127.0.0.1:${port}`;
    await configure?.({ scratch, origin });
    const auth = httpCredentials ? { Authorization: `Basic ${Buffer.from(`${httpCredentials.username}:${httpCredentials.password}`).toString('base64')}` } : {};
    child = spawn(process.execPath, ["node_modules/@react-router/dev/bin.cjs", "dev", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
      cwd: scratch,
      env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.on("data", (data) => { logs = (logs + data).slice(-16000); });
    child.stderr.on("data", (data) => { logs = (logs + data).slice(-16000); });
    let ready = false;
    for (let attempt = 0; attempt < 120; attempt++) {
      try {
        if ((await fetch(origin, { headers: auth })).ok) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    assert.ok(ready, `Local server unavailable\n${logs}`);

    browser = await chromium.launch({ channel: "msedge", headless: true });

    // Warm the dev server before tests attach error listeners. The first Vite
    // request can still be optimizing dependencies and would be noise here.
    const warmContext = await browser.newContext({ httpCredentials });
    const warm = await warmContext.newPage();
    await warm.goto(origin);
    await warm.waitForTimeout(2500);
    await warm.goto(`${origin}/auth/login`);
    await warm.waitForTimeout(2500);
    await warm.reload();
    await warm.waitForTimeout(1500);
    await warmContext.close();

    const pageErrors = [];
    const consoleErrors = [];
    const failedResponses = [];

    async function newPage(context) {
      const page = await context.newPage();
      page.on("response", (response) => {
        if (response.status() < 400) return;
        const url = new URL(response.url());
        const request = response.request();
        // Omit query strings, request bodies and headers from CI diagnostics.
        const target = url.origin === origin ? url.pathname : url.origin;
        failedResponses.push(`${response.status()} ${request.method()} ${request.resourceType()} ${target}`);
        if (failedResponses.length > 100) failedResponses.shift();
      });
      page.on("pageerror", (error) => pageErrors.push(error.message));
      page.on("console", (message) => {
        const text = message.text();
        // Expected conflicts, permission probes and local dev artifacts are
        // asserted by the flows themselves; unexpected errors still fail.
        if (message.type() === "error" && !/401 \(Unauthorized\)|403 \(Forbidden\)|409 \(Conflict\)|429 \(Too Many Requests\)|504|Outdated Optimize Dep|Failed to fetch dynamically imported module/.test(text)) {
          consoleErrors.push(text);
        }
      });
      return page;
    }

    async function signIn(page, email, next, secret = password) {
      await page.goto(`${origin}/auth/login`);
      await page.waitForTimeout(1500);
      await page.goto(`${origin}/auth/login?next=${encodeURIComponent(next)}`);
      await page.waitForTimeout(750);
      if ((await page.getByLabel("Correo electrónico").count()) === 0) {
        await page.reload();
      }
      await page.getByLabel("Correo electrónico").fill(email);
      await page.getByLabel("Contraseña").fill(secret);
      await page.getByRole("button", { name: "Iniciar sesión" }).click();
      await page.waitForURL(`**${next}`, { timeout: 20000 });
    }

    return {
      scratch,
      origin,
      run,
      newPage,
      signIn,
      pageErrors,
      consoleErrors,
      reportFailures: (t) => {
        for (const line of new Set(failedResponses)) t.diagnostic(line);
      },
      logs: () => logs,
      newContext: (options) => browser.newContext(options),
      close,
    };
  } catch (error) {
    await close();
    throw error;
  }
}
