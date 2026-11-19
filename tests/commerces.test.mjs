import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { cp, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import test from "node:test";

test("local commerce applications isolate owners and enforce audited approval transitions", { timeout: 180000 }, async () => {
  const scratch = await mkdtemp(join(await realpath(tmpdir()), "commerce-test-"));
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
        await createInitialAdmin(auth,db,{name:'Admin',email:'admin@example.test',password:'Commerce-test-password-829!'});
        for(const name of ['alice','bob']) {
          const user=await auth.api.signUpEmail({body:{name,email:name+'@example.test',password:'Commerce-test-password-829!'}});
          await db.prepare('UPDATE user SET emailVerified = 1 WHERE id = ?').bind(user.user.id).run();
        }
        const alice=await db.prepare("SELECT id FROM user WHERE email = 'alice@example.test'").first();
        const commerceId=randomUUID();
        const token=randomUUID();
        const now=Date.now();
        await db.batch([
          db.prepare("INSERT INTO commerce (id, owner_id, name, whatsapp, status, version, write_token, created_at) VALUES (?, ?, 'Apple Shop', '+5491112345678', 'pending', 1, ?, ?)").bind(commerceId, alice.id, token, now),
          db.prepare("INSERT INTO branch (id, commerce_id, name, city, mode, address, whatsapp, active, created_at) SELECT ?, id, 'Main branch', 'Test City', 'storefront', '123 Test Street', '', 1, ? FROM commerce WHERE id = ? AND write_token = ?").bind(randomUUID(), now, commerceId, token),
        ]);
        await writeFile('seed-commerce.json', JSON.stringify({commerceId}));
      } finally {await platform.dispose();}
    `);
    const seeded = run("seed.mjs");
    assert.equal(seeded.status, 0, seeded.stderr);
    const seededCommerce = JSON.parse(await readFile(join(scratch, "seed-commerce.json"), "utf8"));
    await writeFile(join(scratch, "set-verified.mjs"), `
      import {getPlatformProxy} from 'wrangler';
      const [email, verified] = process.argv.slice(2);
      const platform=await getPlatformProxy({configPath:'wrangler.jsonc',remoteBindings:false});
      try {
        await platform.env.DB.prepare("UPDATE user SET emailVerified = ? WHERE email = ?").bind(Number(verified), email).run();
      } finally {await platform.dispose();}
    `);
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
    assert.equal(run("set-verified.mjs", "alice@example.test", "0").status, 0);
    assert.equal((await request("/api/commerces", cookies.alice)).status, 403, "Unverified sessions must not reach commerce APIs");
    assert.equal(run("set-verified.mjs", "alice@example.test", "1").status, 0);
    assert.equal((await request("/api/commerces")).status, 401);
    const publicLanding = await fetch(`${origin}/commerces`, { redirect: "manual" });
    assert.equal(publicLanding.status, 200);
    assert.match(await publicLanding.text(), /Solicitar un comercio/);
    const publicRequestPage = await fetch(`${origin}/commerces/new`, { redirect: "manual" });
    assert.equal(publicRequestPage.status, 200);
    const anonymousPanel = await fetch(`${origin}/commerces/mine`, { redirect: "manual" });
    assert.equal(anonymousPanel.status, 303);
    assert.ok(anonymousPanel.headers.get("location").startsWith(`${origin}/auth/login`));
    const deniedAdmin = await fetch(`${origin}/admin/applications`, {
      headers: { Cookie: cookies.bob },
      redirect: "manual",
    });
    assert.equal(deniedAdmin.status, 303);
    assert.equal(deniedAdmin.headers.get("location"), `${origin}/commerces/mine`);
    assert.equal((await request("/api/admin/applications", cookies.alice)).status, 403);
    const branch = { name: "Main branch", city: "Test City", mode: "storefront", address: "123 Test Street", whatsapp: "", active: true };
    const input = { name: "Apple Shop", whatsapp: "+5491112345678", branches: [branch] };

    // Public intake: no session, creates a private request only.
    const requestBody = { contactName: "Bob", commerceName: "Bob Store", email: "bob@example.test", whatsapp: "+5491112345678", city: "Cordoba", mode: "delivery" };
    assert.equal((await request("/api/admin/requests")).status, 401);
    assert.equal((await request("/api/commerce-requests", "", "POST", { ...requestBody, contactName: "" })).status, 400);
    assert.equal((await request("/api/commerce-requests", "", "POST", { ...requestBody, email: "not-an-email" })).status, 400);
    assert.equal((await request("/api/commerce-requests", "", "POST", requestBody, "https://evil.example")).status, 403);
    assert.equal((await request("/api/commerce-requests", "", "POST", requestBody)).status, 201);
    const requests = await request("/api/admin/requests", cookies.admin).then((response) => response.json());
    assert.equal(requests.length, 1);
    assert.equal(requests[0].status, "received");
    assert.equal(requests[0].account?.email, "bob@example.test");
    assert.equal((await request("/api/admin/requests", cookies.alice)).status, 403);
    const requestId = requests[0].id;
    const conversion = {
      accountId: requests[0].account.id,
      commerce: { name: "Bob Store", whatsapp: "+5491112345678", branches: [{ name: "Bob Store", city: "Cordoba", mode: "delivery", address: "", whatsapp: "", active: true }] },
    };
    const converted = await request(`/api/admin/requests/${requestId}/convert`, cookies.admin, "POST", conversion);
    assert.equal(converted.status, 201);
    const bobCommerce = await converted.json();
    assert.equal(bobCommerce.status, "approved");
    assert.equal(bobCommerce.ownerId, requests[0].account.id);
    assert.equal((await request("/api/admin/requests", cookies.admin).then((response) => response.json())).find((item) => item.id === requestId).status, "resolved");
    assert.equal((await request(`/api/admin/requests/${requestId}/convert`, cookies.admin, "POST", conversion)).status, 409);
    assert.equal((await request("/api/commerces", cookies.bob).then((response) => response.json())).length, 1);
    assert.equal((await request(`/api/commerces/${bobCommerce.id}`, cookies.bob)).status, 200);
    assert.equal((await request("/api/admin/applications", cookies.bob)).status, 403);
    assert.equal((await request("/api/auth/get-session", cookies.bob).then((response) => response.json())).user.role, "owner");

    // Discard and reopen a second request without touching the first one.
    assert.equal((await request("/api/commerce-requests", "", "POST", { ...requestBody, commerceName: "Second Store", email: "bob@example.test" })).status, 201);
    const secondId = (await request("/api/admin/requests", cookies.admin).then((response) => response.json())).find((item) => item.commerceName === "Second Store").id;
    assert.equal((await request(`/api/admin/requests/${secondId}/discard`, cookies.admin, "POST")).status, 200);
    assert.equal((await request(`/api/admin/requests/${secondId}/discard`, cookies.admin, "POST")).status, 409);
    assert.equal((await request(`/api/admin/requests/${secondId}/reopen`, cookies.admin, "POST")).status, 200);
    assert.equal((await request("/api/admin/requests", cookies.admin).then((response) => response.json())).find((item) => item.id === secondId).status, "received");

    assert.equal((await request("/api/commerces", cookies.alice, "POST", input)).status, 405, "Direct commerce creation must stay closed");
    assert.equal((await request("/api/commerces", cookies.alice).then((response) => response.json())).length, 1);
    let commerce = await request(`/api/commerces/${seededCommerce.commerceId}`, cookies.alice).then((response) => response.json());
    const id = commerce.id;
    assert.equal(id, seededCommerce.commerceId);
    assert.equal(commerce.status, "pending");
    assert.equal(commerce.branches[0].effectiveWhatsapp, "+5491112345678");
    const anonymousEditor = await fetch(`${origin}/commerces/${id}`, { redirect: "manual" });
    assert.equal(anonymousEditor.status, 303);
    assert.equal(anonymousEditor.headers.get("location").startsWith(`${origin}/auth/login`), true);
    assert.equal((await request(`/api/commerces/${id}`, cookies.bob)).status, 404);
    assert.equal((await request(`/api/commerces/${id}`, cookies.bob, "PUT", { ...input, version: commerce.version })).status, 404);
    const ownerInput = (record) => ({ name: record.name, whatsapp: record.whatsapp, description: record.description,
      phone: record.phone, social: record.social, version: record.version,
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
    assert.notEqual(bobCommerce.id, id, "Different intakes must get independent identifiers");
    const foreign = ownerInput(commerce);
    foreign.branches[0].id = bobCommerce.branches[0].id;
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
    editApproved.description = "Perfil público de prueba";
    editApproved.phone = "+5491198765432";
    editApproved.social = "https://example.test/shop";
    editApproved.branches[0] = { ...editApproved.branches[0], name: "Updated Main Branch", city: "Updated City", address: "456 Updated Street", active: false };
    commerce = await request(`/api/commerces/${id}`, cookies.alice, "PUT", editApproved).then((response) => response.json());
    assert.equal(commerce.status, "approved");
    assert.equal(commerce.branches.length, 2);
    assert.equal(commerce.branches[0].active, false);
    assert.equal(commerce.name, "Approved Shop Updated");
    assert.equal(commerce.description, "Perfil público de prueba");
    assert.equal(commerce.phone, "+5491198765432");
    assert.equal(commerce.social, "https://example.test/shop");
    assert.equal(commerce.branches[0].name, "Updated Main Branch");
    assert.equal(commerce.branches[0].city, "Updated City");
    assert.equal(commerce.branches[0].address, "456 Updated Street");
    const suspended = await request(`/api/admin/applications/${id}/suspend`, cookies.admin, "POST", {
      version: commerce.version,
      reason: "Incumplimiento de prueba",
    });
    assert.equal(suspended.status, 200);
    commerce = await suspended.json();
    assert.equal(commerce.suspended, true);
    assert.equal(commerce.suspensionReason, "Incumplimiento de prueba");
    assert.equal((await request(`/api/admin/applications/${id}/suspend`, cookies.admin, "POST", {
      version: commerce.version,
      reason: "Duplicada",
    })).status, 409);
    assert.equal((await request(`/api/commerces/${id}`, cookies.alice).then((response) => response.json())).suspended, true);
    const reactivated = await request(`/api/admin/applications/${id}/reactivate`, cookies.admin, "POST", {
      version: commerce.version,
    });
    assert.equal(reactivated.status, 200);
    commerce = await reactivated.json();
    assert.equal(commerce.suspended, false);
    const all = await snapshot();
    const audited = all.find((record) => record.id === id);
    assert.equal(audited.owner?.email, "alice@example.test");
    assert.equal((await request(`/api/commerces/${id}`, cookies.alice).then((response) => response.json())).owner, undefined);
    assert.ok(audited.actions.some((action) => action.action === "reject"));
    assert.ok(audited.actions.some((action) => action.action === "reopen"));
    assert.equal(audited.actions.filter((action) => action.action === "approve").length, 1);
    assert.ok(audited.suspensions?.some((action) => action.action === "suspend"));
    assert.ok(audited.suspensions?.some((action) => action.action === "reactivate"));
    assert.equal((await request("/api/commerces", cookies.alice).then((response) => response.json())).length, 1);
    assert.equal((await request("/api/commerces", cookies.bob).then((response) => response.json())).length, 1);
    assert.equal((await request(`/api/commerces/${id}`, cookies.alice).then((response) => response.json())).status, "approved");
    for (const [path, copy] of [["/commerces", "Solicitar un comercio"], ["/commerces/new", "Solicitar un comercio"], ["/commerces/mine", "Mis comercios"], [`/commerces/${id}`, "Editar comercio"]]) {
      const page = await request(path, cookies.alice);
      assert.equal(page.status, 200);
      assert.equal(page.headers.get("cache-control"), "no-store");
      const html = await page.text();
      assert.match(html, /<h1[\s>]/);
      assert.ok(html.includes(copy), `${path} must render Spanish copy: ${copy}`);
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
    assert.ok((await request("/admin/applications", cookies.admin).then((response) => response.text())).includes("Comercios registrados"), "/admin/applications must render Spanish copy");
    assert.equal((await request("/admin/requests", cookies.admin)).status, 200);
    assert.ok((await request("/admin/requests", cookies.admin).then((response) => response.text())).includes("Solicitudes de comercio"), "/admin/requests must render Spanish copy");
    const deniedRequests = await fetch(`${origin}/admin/requests`, { headers: { Cookie: cookies.alice }, redirect: "manual" });
    assert.equal(deniedRequests.status, 303);
    assert.equal(deniedRequests.headers.get("location"), `${origin}/commerces/mine`);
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
