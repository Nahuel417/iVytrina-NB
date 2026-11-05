import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { cp, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import test from "node:test";
import { chromium } from "@playwright/test";

const password = "Commerce-test-password-829!";

test("M1 acceptance: approval, two tabs, profile and suspension", { timeout: 240000 }, async () => {
  const scratch = await mkdtemp(join(tmpdir(), "opencode", "m1-e2e-"));
  const root = new URL("../../", import.meta.url);
  let child;
  let browser;
  let logs = "";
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
    await writeFile(join(scratch, "seed.mjs"), `
      import {readFile, writeFile} from 'node:fs/promises';
      import {randomUUID} from 'node:crypto';
      import {getPlatformProxy} from 'wrangler';
      import {createLocalAuth} from './workers/auth.ts';
      import {createInitialAdmin} from './scripts/initial-admin.mjs';
      const platform=await getPlatformProxy({configPath:'wrangler.jsonc',remoteBindings:false});
      try {
        const db=platform.env.DB;
        const secret=(await readFile('.dev.vars','utf8')).match(/AUTH_SECRET=(\\w+)/)[1];
        const auth=createLocalAuth(db,secret,'http://127.0.0.1:5180');
        await createInitialAdmin(auth,db,{name:'Admin E2E',email:'admin@example.test',password:'${password}'});
        const owner=await auth.api.signUpEmail({body:{name:'Alice E2E',email:'alice@example.test',password:'${password}'}});
        await db.prepare('UPDATE user SET emailVerified = 1 WHERE id = ?').bind(owner.user.id).run();
        const commerceId=randomUUID();
        const token=randomUUID();
        const now=Date.now();
        await db.batch([
          db.prepare("INSERT INTO commerce (id, owner_id, name, whatsapp, status, version, write_token, created_at) VALUES (?, ?, 'E2E Shop', '+5491112345678', 'pending', 1, ?, ?)").bind(commerceId, owner.user.id, token, now),
          db.prepare("INSERT INTO branch (id, commerce_id, name, city, mode, address, whatsapp, active, created_at) SELECT ?, id, 'Main branch', 'Cordoba', 'storefront', '123 Test Street', '', 1, ? FROM commerce WHERE id = ? AND write_token = ?").bind(randomUUID(), now, commerceId, token),
        ]);
        await writeFile('e2e-commerce.json', JSON.stringify({commerceId}));
      } finally {await platform.dispose();}
    `);
    const seeded = run("seed.mjs");
    assert.equal(seeded.status, 0, seeded.stderr);
    const { commerceId } = JSON.parse(await readFile(join(scratch, "e2e-commerce.json"), "utf8"));

    const socket = createServer();
    await new Promise((resolve) => socket.listen(0, "127.0.0.1", resolve));
    const port = socket.address().port;
    await new Promise((resolve) => socket.close(resolve));
    const origin = `http://127.0.0.1:${port}`;
    child = spawn(process.execPath, ["node_modules/@react-router/dev/bin.cjs", "dev", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
      cwd: scratch,
      env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.on("data", (data) => { logs = (logs + data).slice(-16000); });
    child.stderr.on("data", (data) => { logs = (logs + data).slice(-16000); });
    let ready = false;
    for (let attempt = 0; attempt < 120; attempt++) {
      try { if ((await fetch(origin)).ok) { ready = true; break; } } catch {}
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    assert.ok(ready, `Local server unavailable\n${logs}`);

    browser = await chromium.launch({ channel: "msedge", headless: true });
    const pageErrors = [];
    const consoleErrors = [];
    async function withErrors(page) {
      page.on("pageerror", (error) => pageErrors.push(error.message));
      page.on("console", (message) => {
        const text = message.text();
        if (message.type() === "error" && !/504|Outdated Optimize Dep|409 \(Conflict\)|429 \(Too Many Requests\)|Failed to fetch dynamically imported module/.test(text)) {
          consoleErrors.push(text);
        }
      });
      return page;
    }
    async function signIn(page, email, next) {
      await page.goto(`${origin}/auth/login`);
      await page.waitForTimeout(2000);
      await page.goto(`${origin}/auth/login?next=${encodeURIComponent(next)}`);
      await page.waitForTimeout(1000);
      if ((await page.getByLabel("Correo electrónico").count()) === 0) {
        await page.reload();
      }
      try {
        await page.getByLabel("Correo electrónico").waitFor({ timeout: 15000 });
      } catch (error) {
        console.log("AUTH PAGE", page.url(), (await page.locator("body").innerText()).slice(0, 1200), consoleErrors);
        throw error;
      }
      await page.getByLabel("Correo electrónico").fill(email);
      await page.getByLabel("Contraseña").fill(password);
      await page.getByRole("button", { name: "Iniciar sesión" }).click();
      await page.waitForURL(`**${next}`, { timeout: 20000 });
    }

    const warmContext = await browser.newContext();
    const warm = await warmContext.newPage();
    await warm.goto(origin);
    await warm.waitForTimeout(2500);
    await warm.goto(`${origin}/auth/login`);
    await warm.waitForTimeout(2500);
    await warm.reload();
    await warm.waitForTimeout(1500);
    await warmContext.close();

    const adminContext = await browser.newContext();
    const admin = await withErrors(await adminContext.newPage());
    await admin.goto(origin);
    await admin.waitForTimeout(1500);
    await signIn(admin, "admin@example.test", "/admin/applications");
    await admin.getByRole("heading", { name: "Comercios registrados" }).waitFor();
    await admin.getByRole("heading", { name: "E2E Shop", exact: true }).waitFor();

    const staleAdmin = await withErrors(await adminContext.newPage());
    await staleAdmin.goto(`${origin}/admin/applications`);
    await staleAdmin.getByRole("heading", { name: "E2E Shop", exact: true }).waitFor();
    await admin.getByRole("button", { name: "Aprobar E2E Shop" }).click();
    await admin.getByText("Aprobado", { exact: true }).waitFor();
    await staleAdmin.getByRole("button", { name: "Aprobar E2E Shop" }).click();
    await staleAdmin.getByText(/El estado de la solicitud cambió/).waitFor();
    await staleAdmin.close();

    const ownerContext = await browser.newContext();
    const owner = await withErrors(await ownerContext.newPage());
    await signIn(owner, "alice@example.test", `/commerces/${commerceId}`);
    await owner.getByRole("heading", { name: "Editar comercio" }).waitFor();
    const secondOwner = await withErrors(await ownerContext.newPage());
    await secondOwner.goto(`${origin}/commerces/${commerceId}`);
    await secondOwner.getByRole("heading", { name: "Editar comercio" }).waitFor();

    await owner.getByLabel("Nombre comercial").fill("E2E Shop A");
    await owner.getByLabel("Descripción").fill("Descripción E2E");
    await owner.getByLabel("Teléfono").fill("+5491112345678");
    await owner.getByLabel("Redes o sitio").fill("https://example.test/shop");
    await owner.getByRole("button", { name: "Guardar cambios" }).click();
    await owner.getByText("Cambios guardados. El estado administrativo no cambió.").waitFor();
    await secondOwner.getByLabel("Nombre comercial").fill("E2E Shop B");
    await secondOwner.getByRole("button", { name: "Guardar cambios" }).click();
    await secondOwner.getByText(/Esta solicitud cambió/).waitFor();
    await secondOwner.close();
    await owner.reload();
    await owner.getByLabel("Nombre comercial").waitFor();
    assert.equal(await owner.getByLabel("Nombre comercial").inputValue(), "E2E Shop A");
    assert.equal(await owner.getByLabel("Descripción").inputValue(), "Descripción E2E");

    await admin.reload();
    await admin.getByRole("heading", { name: "E2E Shop A", exact: true }).waitFor();
    await admin.getByLabel("Motivo de la suspensión de E2E Shop A").fill("Incumplimiento de prueba");
    await admin.getByRole("button", { name: "Suspender E2E Shop A" }).click();
    await admin.getByText("Suspendido", { exact: true }).waitFor();
    await owner.reload();
    await owner.getByText("Comercio suspendido").waitFor();
    await owner.getByText("Incumplimiento de prueba").waitFor();
    await admin.getByRole("button", { name: "Reactivar E2E Shop A" }).click();
    await admin.getByText("Aprobado", { exact: true }).waitFor();
    await owner.reload();
    await owner.getByText("Aprobado", { exact: true }).waitFor();

    assert.deepEqual(pageErrors, [], "Browser must not raise uncaught errors");
    assert.deepEqual(consoleErrors, [], "Browser console must stay clean apart from expected conflicts and rate limits");
    assert.doesNotMatch(logs, new RegExp(password));
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (child && child.exitCode === null) {
      if (process.platform === "win32") spawnSync("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"]);
      else child.kill("SIGTERM");
      await new Promise((resolve) => child.exitCode !== null ? resolve() : child.once("exit", resolve));
    }
    await rm(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
});
