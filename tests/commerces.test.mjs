import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { cp, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import test from "node:test";

test("local commerce applications isolate owners and enforce audited approval transitions", { timeout: 180000 }, async () => {
  const scratch = await mkdtemp(join(tmpdir(), "opencode", "commerce-test-"));
  const root = new URL("../", import.meta.url);
  let child;
  let logs = "";
  try {
    for (const path of ["app", "workers", "scripts", "package.json", "pnpm-workspace.yaml", "pnpm-lock.yaml", "wrangler.jsonc", "vite.config.ts", "react-router.config.ts", "tsconfig.json"]) {
      await cp(new URL(path, root), join(scratch, path), { recursive: true });
    }
    await symlink(new URL("node_modules", root), join(scratch, "node_modules"), "junction");
    const run = (file, ...args) => spawnSync(process.execPath, ["--experimental-strip-types", file, ...args], {
      cwd: scratch, encoding: "utf8", timeout: 60000, env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
    });
    for (const command of [["scripts/local-auth.mjs", "setup"], ["scripts/local-commerce.mjs", "setup"]]) {
      const result = run(...command);
      assert.equal(result.status, 0, result.stderr);
    }
    await writeFile(join(scratch, "seed.mjs"), `
      import {readFile} from 'node:fs/promises';
      import {getPlatformProxy} from 'wrangler';
      import {createLocalAuth} from './workers/auth.ts';
      import {createInitialAdmin} from './scripts/initial-admin.mjs';
      const platform=await getPlatformProxy({configPath:'wrangler.jsonc',remoteBindings:false});
      try {
        const db=platform.env.DB;
        const secret=(await readFile('.dev.vars','utf8')).match(/AUTH_SECRET=(\\w+)/)[1];
        const auth=createLocalAuth(db,secret,'http://127.0.0.1:5173');
        await createInitialAdmin(auth,db,{name:'Admin',email:'admin@example.test',password:'Commerce-test-password-829!'});
        for(const name of ['alice','bob']) {
          const user=await auth.api.signUpEmail({body:{name,email:name+'@example.test',password:'Commerce-test-password-829!'}});
          await db.prepare('UPDATE user SET emailVerified = 1 WHERE id = ?').bind(user.user.id).run();
        }
      } finally {await platform.dispose();}
    `);
    const seeded = run("seed.mjs");
    assert.equal(seeded.status, 0, seeded.stderr);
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
    for (let attempt = 0; attempt < 120; attempt++) {
      try { if ((await fetch(origin)).ok) { ready = true; break; } } catch {}
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    assert.ok(ready, `Local server unavailable\n${logs}`);
    const request = (path, cookie = "", method = "GET", body, requestOrigin = origin) => fetch(origin + path, {
      method, headers: { Cookie: cookie, Origin: requestOrigin, "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const cookies = {};
    for (const name of ["alice", "bob", "admin"]) {
      const response = await request("/api/auth/sign-in/email", "", "POST", { email: `${name}@example.test`, password: "Commerce-test-password-829!" });
      assert.equal(response.status, 200);
      cookies[name] = response.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
    }
    assert.equal((await request("/api/commerces")).status, 401);
    const anonymousPage = await fetch(`${origin}/commerces`, { redirect: "manual" });
    assert.equal(anonymousPage.status, 303);
    assert.equal(anonymousPage.headers.get("location"), `${origin}/auth/login`);
    const deniedAdmin = await fetch(`${origin}/admin/applications`, {
      headers: { Cookie: cookies.bob },
      redirect: "manual",
    });
    assert.equal(deniedAdmin.status, 303);
    assert.equal(deniedAdmin.headers.get("location"), `${origin}/commerces`);
    assert.equal((await request("/api/admin/applications", cookies.alice)).status, 403);
    const branch = { name: "Main branch", city: "Test City", mode: "storefront", address: "123 Test Street", whatsapp: "", active: true };
    const input = { name: "Apple Shop", whatsapp: "+5491112345678", branches: [branch] };
    const invalid = await request("/api/commerces", cookies.alice, "POST", { ...input, branches: [{ ...branch, address: "" }] });
    assert.equal(invalid.status, 400);
    assert.equal((await request("/api/commerces", cookies.alice).then((response) => response.json())).length, 0);
    const created = await request("/api/commerces", cookies.alice, "POST", input);
    assert.equal(created.status, 201);
    let commerce = await created.json();
    const id = commerce.id;
    assert.equal(commerce.status, "pending");
    assert.equal(commerce.branches[0].effectiveWhatsapp, input.whatsapp);
    const anonymousEditor = await fetch(`${origin}/commerces/${id}`, { redirect: "manual" });
    assert.equal(anonymousEditor.status, 303);
    assert.equal(anonymousEditor.headers.get("location"), `${origin}/auth/login`);
    assert.equal((await request(`/api/commerces/${id}`, cookies.bob)).status, 404);
    assert.equal((await request(`/api/commerces/${id}`, cookies.bob, "PUT", { ...input, version: commerce.version })).status, 404);
    const ownerInput = (record) => ({ name: record.name, whatsapp: record.whatsapp, version: record.version,
      branches: record.branches.map(({ id, name, city, mode, address, whatsapp, active }) => ({ id, name, city, mode, address, whatsapp, active })) });
    const snapshot = async () => request("/api/admin/applications", cookies.admin).then((response) => response.json());
    async function unchanged(action, status) {
      const before = await snapshot();
      const result = await action();
      assert.equal(result.status, status);
      assert.deepEqual(await snapshot(), before);
    }
    await unchanged(() => request(`/api/commerces/${id}`, cookies.alice, "PUT", { ...ownerInput(commerce), status: "approved" }), 400);
    await unchanged(() => request(`/api/commerces/${id}`, cookies.alice, "PUT", ownerInput(commerce), "https://evil.example"), 403);
    const prepared = ownerInput(commerce);
    prepared.branches.push({ ...branch, name: "Delivery", mode: "delivery", address: "", whatsapp: "+5491198765432" });
    const updated = await request(`/api/commerces/${id}`, cookies.alice, "PUT", prepared);
    assert.equal(updated.status, 200);
    commerce = await updated.json();
    assert.equal(commerce.branches.length, 2);
    assert.equal(commerce.status, "pending");
    await unchanged(() => request(`/api/commerces/${id}`, cookies.alice, "PUT", prepared), 409);
    await unchanged(() => request(`/api/commerces/${id}`, cookies.alice, "PUT", { ...ownerInput(commerce), branches: [ownerInput(commerce).branches[0]] }), 400);
    const other = await request("/api/commerces", cookies.bob, "POST", { ...input, branches: [{ ...branch, mode: "delivery", address: "" }] }).then((response) => response.json());
    assert.notEqual(other.id, id, "Duplicate names must get independent identifiers");
    const foreign = ownerInput(commerce);
    foreign.branches[0].id = other.branches[0].id;
    await unchanged(() => request(`/api/commerces/${id}`, cookies.alice, "PUT", foreign), 400);
    await unchanged(() => request(`/api/admin/applications/${id}/approve`, cookies.alice, "POST", { version: commerce.version }), 403);
    await unchanged(() => request(`/api/admin/applications/${id}/reject`, cookies.admin, "POST", { version: commerce.version, reason: "" }), 400);
    const rejected = await request(`/api/admin/applications/${id}/reject`, cookies.admin, "POST", { version: commerce.version, reason: "Please correct the address." });
    assert.equal(rejected.status, 200);
    commerce = await rejected.json();
    assert.equal(commerce.status, "rejected");
    assert.equal(commerce.reason, "Please correct the address.");
    const correction = ownerInput(commerce);
    correction.name = "Corrected Shop";
    commerce = await request(`/api/commerces/${id}`, cookies.alice, "PUT", correction).then((response) => response.json());
    assert.equal(commerce.status, "rejected", "Owner corrections must never reopen an application");
    await unchanged(() => request(`/api/admin/applications/${id}/approve`, cookies.admin, "POST", { version: commerce.version }), 409);
    commerce = await request(`/api/admin/applications/${id}/reopen`, cookies.admin, "POST", { version: commerce.version }).then((response) => response.json());
    assert.equal(commerce.status, "pending");
    const decision = { version: commerce.version };
    const competing = await Promise.all([
      request(`/api/admin/applications/${id}/approve`, cookies.admin, "POST", decision),
      request(`/api/admin/applications/${id}/reject`, cookies.admin, "POST", { ...decision, reason: "Concurrent rejection" }),
    ]);
    assert.deepEqual(competing.map((response) => response.status).sort(), [200, 409]);
    commerce = await request(`/api/commerces/${id}`, cookies.alice).then((response) => response.json());
    if (commerce.status === "rejected") {
      commerce = await request(`/api/admin/applications/${id}/reopen`, cookies.admin, "POST", { version: commerce.version }).then((response) => response.json());
      commerce = await request(`/api/admin/applications/${id}/approve`, cookies.admin, "POST", { version: commerce.version }).then((response) => response.json());
    }
    const editApproved = ownerInput(commerce);
    editApproved.name = "Approved Shop Updated";
    editApproved.branches[0] = { ...editApproved.branches[0], name: "Updated Main Branch", city: "Updated City", address: "456 Updated Street", active: false };
    commerce = await request(`/api/commerces/${id}`, cookies.alice, "PUT", editApproved).then((response) => response.json());
    assert.equal(commerce.status, "approved");
    assert.equal(commerce.branches.length, 2);
    assert.equal(commerce.branches[0].active, false);
    assert.equal(commerce.name, "Approved Shop Updated");
    assert.equal(commerce.branches[0].name, "Updated Main Branch");
    assert.equal(commerce.branches[0].city, "Updated City");
    assert.equal(commerce.branches[0].address, "456 Updated Street");
    const all = await snapshot();
    const audited = all.find((record) => record.id === id);
    assert.equal(audited.owner?.email, "alice@example.test");
    assert.equal((await request(`/api/commerces/${id}`, cookies.alice).then((response) => response.json())).owner, undefined);
    assert.ok(audited.actions.some((action) => action.action === "reject"));
    assert.ok(audited.actions.some((action) => action.action === "reopen"));
    assert.equal(audited.actions.filter((action) => action.action === "approve").length, 1);
    assert.equal((await request("/api/commerces", cookies.alice).then((response) => response.json())).length, 1);
    assert.equal((await request("/api/commerces", cookies.bob).then((response) => response.json())).length, 1);
    const another = await request("/api/commerces", cookies.alice, "POST", input);
    assert.equal(another.status, 201);
    assert.equal((await request("/api/commerces", cookies.alice).then((response) => response.json())).length, 2);
    assert.equal((await request(`/api/commerces/${id}`, cookies.alice).then((response) => response.json())).status, "approved");
    for (const path of ["/commerces", "/commerces/new", `/commerces/${id}`]) {
      const page = await request(path, cookies.alice);
      assert.equal(page.status, 200);
      assert.equal(page.headers.get("cache-control"), "no-store");
      assert.match(await page.text(), /<h1[\s>]/);
    }
    assert.equal(
      (
        await fetch(`${origin}/admin/applications`, {
          headers: { Cookie: cookies.bob },
          redirect: "manual",
        })
      ).status,
      303,
    );
    assert.equal((await request("/admin/applications", cookies.admin)).status, 200);
    assert.equal((await request(`/shops/${id}`)).status, 404, "No public shop surface exists in this slice");
    assert.doesNotMatch(logs, /Commerce-test-password/);
  } finally {
    if (child && child.exitCode === null) {
      if (process.platform === "win32") spawnSync("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"]);
      else child.kill("SIGTERM");
      await new Promise((resolve) => child.exitCode !== null ? resolve() : child.once("exit", resolve));
    }
    await rm(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
});
