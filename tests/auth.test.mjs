import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, cp, realpath, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import test from "node:test";

test("local authentication verifies email, revokes sessions and protects the test mailbox", { timeout: 180000 }, async () => {
  const root = new URL("../", import.meta.url);
  const scratch = await mkdtemp(join(await realpath(tmpdir()), "auth-test-"));
  let child;
  let logs = "";
  try {
    for (const path of ["app", "workers", "scripts", "package.json", "pnpm-workspace.yaml", "pnpm-lock.yaml", "wrangler.jsonc", "vite.config.ts", "react-router.config.ts", "tsconfig.json"]) {
      await cp(new URL(path, root), join(scratch, path), { recursive: true });
    }
    // Link existing immutable dependencies, but isolate all runtime data and generated files.
    const { symlink } = await import("node:fs/promises");
    await symlink(new URL("node_modules", root), join(scratch, "node_modules"), "junction");
    const setup = spawnSync(process.execPath, ["--experimental-strip-types", "scripts/local-auth.mjs", "setup"], {
      cwd: scratch, encoding: "utf8", env: { ...process.env, WRANGLER_SEND_METRICS: "false" }, timeout: 60000,
    });
    assert.equal(setup.status, 0, setup.stderr);
    const adminCommand = spawnSync(process.execPath, ["--experimental-strip-types", "scripts/local-auth.mjs", "create-admin", "--stdin"], {
      cwd: scratch, encoding: "utf8", timeout: 60000,
      env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
      input: JSON.stringify({ name: "Admin", email: "admin@example.test", password: "Initial-local-admin-829!" }),
    });
    assert.equal(adminCommand.status, 0, adminCommand.stderr);
    assert.doesNotMatch(adminCommand.stdout + adminCommand.stderr, /Initial-local-admin-829/);
    await writeFile(join(scratch, "bootstrap-test.mjs"), `import assert from 'node:assert/strict';
        import {readFile} from 'node:fs/promises';
        import {getPlatformProxy} from 'wrangler';
        import {createLocalAuth} from './workers/auth.ts';
        import {createInitialAdmin} from './scripts/initial-admin.mjs';
        const platform=await getPlatformProxy({configPath:'wrangler.jsonc',remoteBindings:false});
        try {
          const db=platform.env.DB;
          const secret=(await readFile('.dev.vars','utf8')).match(/AUTH_SECRET=(\\w+)/)[1];
          const auth=createLocalAuth(db,secret,'http://127.0.0.1:5180');
          const input={name:'Admin',email:'admin@example.test',password:'Initial-local-admin-829!'};
          const id=(await db.prepare('SELECT id FROM user WHERE email = ?').bind(input.email).first()).id;
          const user=await db.prepare('SELECT role,emailVerified FROM user WHERE id = ?').bind(id).first();
          assert.equal(user.role,'superadmin'); assert.equal(Boolean(user.emailVerified),true);
          const account=await db.prepare('SELECT password FROM account WHERE userId = ?').bind(id).first();
          assert.ok(account.password); assert.notEqual(account.password,input.password);
          const before=await db.prepare('SELECT * FROM user ORDER BY id').all();
          await assert.rejects(createInitialAdmin(auth,db,{...input,email:'other@example.test'}));
          assert.deepEqual((await db.prepare('SELECT * FROM user ORDER BY id').all()).results,before.results);
          assert.equal((await db.prepare('SELECT * FROM local_mail').all()).results.length,0);
        } finally {await platform.dispose();}`);
    const bootstrap = spawnSync(process.execPath, ["--experimental-strip-types", "bootstrap-test.mjs"], {
      cwd: scratch, encoding: "utf8", env: { ...process.env, WRANGLER_SEND_METRICS: "false" }, timeout: 60000,
    });
    assert.equal(bootstrap.status, 0, bootstrap.stderr);
    const socket = createServer();
    await new Promise((resolve) => socket.listen(0, "127.0.0.1", resolve));
    const port = socket.address().port;
    await new Promise((resolve) => socket.close(resolve));
    const origin = `http://127.0.0.1:${port}`;
    child = spawn(process.execPath, ["node_modules/@react-router/dev/bin.cjs", "dev", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
      cwd: scratch, env: { ...process.env, WRANGLER_SEND_METRICS: "false" }, stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.on("data", (data) => { logs = (logs + data).slice(-16000); });
    child.stderr.on("data", (data) => { logs = (logs + data).slice(-16000); });
    let ready = false;
    for (let i = 0; i < 120; i++) {
      try { if ((await fetch(origin)).ok) { ready = true; break; } } catch {}
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    assert.ok(ready, `Local test server did not start\n${logs}`);
    for (const path of ["/auth/register", "/auth/login", "/auth/forgot", "/auth/reset", "/local-mailbox"]) {
      const page = await fetch(origin + path);
      assert.equal(page.status, 200);
      assert.equal(page.headers.get("cache-control"), "no-store");
      assert.match(await page.text(), /<h1[\s>]/);
    }
    const post = (path, body, cookie = "", requestOrigin = origin) => fetch(`${origin}/api/auth/${path}`, {
      method: "POST", headers: { "Content-Type": "application/json", Origin: requestOrigin, Cookie: cookie }, body: JSON.stringify(body),
    });
    const email = "owner@example.test";
    const password = "Original-local-password-874!";
    const adminSignin = await post("sign-in/email", { email: "admin@example.test", password: "Initial-local-admin-829!" });
    assert.equal(adminSignin.status, 200, "Initial superadmin must sign in without email confirmation");
    assert.equal((await adminSignin.json()).user.role, "superadmin");
    const signup = await post("sign-up/email", { name: "Owner", email, password, role: "superadmin", emailVerified: true });
    assert.equal(signup.status, 200, "Signup failed");
    assert.equal((await signup.json()).user.role, "user");
    assert.equal((await post("sign-in/email", { email, password })).status, 403);
    assert.equal((await fetch(`${origin}/api/local-mailbox`)).status, 403);
    assert.equal((await fetch(`${origin}/api/local-mailbox`, { headers: { "X-Local-Mailbox": "1", Origin: "https://evil.example" } })).status, 403);
    for (const init of [
      { method: "POST", headers: { "X-Local-Mailbox": "1" } },
      { headers: { "X-Local-Mailbox": "1", "Sec-Fetch-Site": "cross-site" } },
    ]) assert.equal((await fetch(`${origin}/api/local-mailbox`, init)).status, 403);
    const inbox = async () => {
      const response = await fetch(`${origin}/api/local-mailbox`, { headers: { "X-Local-Mailbox": "1" } });
      assert.equal(response.headers.get("cache-control"), "no-store");
      return response.json();
    };
    let messages = await inbox();
    const verification = messages.find((message) => message.kind === "verification");
    assert.ok(verification);
    assert.equal((await fetch(verification.url, { redirect: "manual" })).status < 400, true);
    const signin = await post("sign-in/email", { email, password });
    assert.equal(signin.status, 200);
    const cookie = signin.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
    assert.ok(cookie.includes("session_token"));
    const session = () => fetch(`${origin}/api/auth/get-session`, { headers: { Cookie: cookie } }).then((response) => response.json());
    assert.equal((await session()).user.role, "user");
    assert.equal((await post("sign-out", {}, cookie)).status, 200);
    assert.equal(await session(), null);
    await new Promise((resolve) => setTimeout(resolve, 11000));
    const secondSignin = await post("sign-in/email", { email, password });
    assert.equal(secondSignin.status, 200);
    const activeCookie = secondSignin.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
    await post("request-password-reset", { email, redirectTo: `${origin}/auth/reset` });
    messages = await inbox();
    const reset = messages.find((message) => message.kind === "reset");
    assert.ok(reset);
    const resetRedirect = await fetch(reset.url, { redirect: "manual" });
    const token = new URL(resetRedirect.headers.get("location")).searchParams.get("token");
    assert.ok(token);
    const newPassword = "Replacement-local-password-295!";
    assert.equal((await post("reset-password", { token, newPassword })).status, 200);
    assert.equal(await fetch(`${origin}/api/auth/get-session`, { headers: { Cookie: activeCookie } }).then((response) => response.json()), null);
    assert.ok((await post("reset-password", { token, newPassword })).status >= 400);
    // Preserve Better Auth's stricter sign-in throttle instead of weakening it for tests.
    await new Promise((resolve) => setTimeout(resolve, 11000));
    assert.equal((await post("sign-in/email", { email, password })).status, 401);
    assert.equal((await post("sign-in/email", { email, password: newPassword })).status, 200);
    assert.ok((await post("create-admin", { email: "attacker@example.test", password })).status >= 400);
    assert.ok((await post("sign-up/email", { name: "Bad", email: "bad@example.test", password }, "", "https://evil.example")).status >= 400);
    assert.doesNotMatch(logs, /token=[A-Za-z0-9_-]{16}|Original-local-password|Replacement-local-password/);
  } finally {
    if (child && child.exitCode === null) {
      if (process.platform === "win32") spawnSync("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"]);
      else child.kill("SIGTERM");
      await new Promise((resolve) => child.exitCode !== null ? resolve() : child.once("exit", resolve));
    }
    await rm(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
});
