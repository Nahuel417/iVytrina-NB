import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { createHarness, password } from "./support.mjs";

test("M1 acceptance: approval, two tabs, profile and suspension", { timeout: 240000 }, async (t) => {
  const h = await createHarness({
    label: "m1-e2e",
    seed: `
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
    `,
  });

  try {
    const { commerceId } = JSON.parse(await readFile(join(h.scratch, "e2e-commerce.json"), "utf8"));

    const adminContext = await h.newContext();
    const admin = await h.newPage(adminContext);
    await h.signIn(admin, "admin@example.test", "/admin/applications");
    await admin.getByRole("heading", { name: "Comercios registrados" }).waitFor();
    await admin.getByRole("heading", { name: "E2E Shop", exact: true }).waitFor();

    const staleAdmin = await h.newPage(adminContext);
    await staleAdmin.goto(`${h.origin}/admin/applications`);
    await staleAdmin.getByRole("heading", { name: "E2E Shop", exact: true }).waitFor();
    await admin.getByRole("button", { name: "Aprobar E2E Shop" }).click();
    await admin.getByText("Aprobado", { exact: true }).waitFor();
    await staleAdmin.getByRole("button", { name: "Aprobar E2E Shop" }).click();
    await staleAdmin.getByText(/El estado de la solicitud cambió/).waitFor();
    await staleAdmin.close();

    const ownerContext = await h.newContext();
    const owner = await h.newPage(ownerContext);
    await h.signIn(owner, "alice@example.test", `/commerces/${commerceId}`);
    await owner.getByRole("heading", { name: "Editar comercio" }).waitFor();
    const secondOwner = await h.newPage(ownerContext);
    await secondOwner.goto(`${h.origin}/commerces/${commerceId}`);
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

    assert.deepEqual(h.pageErrors, [], "Browser must not raise uncaught errors");
    assert.deepEqual(h.consoleErrors, [], "Browser console must stay clean apart from expected conflicts and rate limits");
    assert.doesNotMatch(h.logs(), new RegExp(password));
  } catch (error) {
    h.reportFailures(t);
    throw error;
  } finally {
    await h.close();
  }
});
