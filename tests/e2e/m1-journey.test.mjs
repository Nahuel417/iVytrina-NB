import assert from "node:assert/strict";
import test from "node:test";
import { createHarness, password } from "./support.mjs";

const ownerEmail = "journey-owner@example.test";
const newPassword = "Journey-replacement-password-947!";

test("M1 journey: public request, verified account, assisted intake and owner edit", { timeout: 240000 }, async (t) => {
  const h = await createHarness({
    label: "m1-journey",
    seed: `
      import {readFile} from 'node:fs/promises';
      import {getPlatformProxy} from 'wrangler';
      import {createLocalAuth} from './workers/auth.ts';
      import {createInitialAdmin} from './scripts/initial-admin.mjs';
      const platform=await getPlatformProxy({configPath:'wrangler.jsonc',remoteBindings:false});
      try {
        const db=platform.env.DB;
        const secret=(await readFile('.dev.vars','utf8')).match(/AUTH_SECRET=(\\w+)/)[1];
        const auth=createLocalAuth(db,secret,'http://127.0.0.1:5180');
        await createInitialAdmin(auth,db,{name:'Admin E2E',email:'admin@example.test',password:'${password}'});
      } finally {await platform.dispose();}
    `,
  });

  try {
    // 1. Anonymous visitor submits the public request.
    const visitorContext = await h.newContext();
    const visitor = await h.newPage(visitorContext);
    await visitor.goto(`${h.origin}/commerces/new`);
    await visitor.getByLabel("Tu nombre").fill("Journey Owner");
    await visitor.getByLabel("Nombre del comercio").fill("Journey Shop");
    await visitor.getByLabel("Correo electrónico").fill(ownerEmail);
    await visitor.getByLabel("WhatsApp").fill("+5491112345678");
    await visitor.getByLabel("Ciudad").fill("Rosario");
    await visitor.getByRole("button", { name: "Enviar solicitud" }).click();
    await visitor.getByText(/Solicitud recibida/).waitFor();

    // 2. The future owner registers and confirms the email in the local mailbox.
    const ownerContext = await h.newContext();
    const owner = await h.newPage(ownerContext);
    await owner.goto(`${h.origin}/auth/register`);
    await owner.getByLabel("Nombre").fill("Journey Owner");
    await owner.getByLabel("Correo electrónico").fill(ownerEmail);
    await owner.getByLabel("Contraseña").fill(password);
    await owner.getByRole("button", { name: "Crear una cuenta" }).click();
    await owner.getByText("Registro recibido. Revisa el buzón local para confirmar tu correo antes de iniciar sesión.").waitFor();

    await owner.goto(`${h.origin}/local-mailbox`);
    await owner.getByRole("button", { name: "Cargar mensajes" }).click();
    await owner.getByText(ownerEmail).waitFor();
    const verificationUrl = await owner.getByRole("link", { name: "Confirmar correo" }).getAttribute("href");
    assert.ok(verificationUrl, "The verification link must be available in the local mailbox");
    const verification = await owner.goto(verificationUrl);
    assert.ok(verification && verification.status() < 400, "Email verification must succeed");

    // 3. The administrator finds the request and performs the assisted intake.
    const adminContext = await h.newContext();
    const admin = await h.newPage(adminContext);
    await h.signIn(admin, "admin@example.test", "/admin/requests");
    await admin.getByRole("heading", { name: "Solicitudes de comercio" }).waitFor();
    await admin.getByRole("heading", { name: "Journey Shop", exact: true }).waitFor();
    await admin.getByRole("link", { name: "Dar de alta" }).click();
    await admin.getByRole("heading", { name: "Dar de alta un comercio" }).waitFor();
    // The request already displays the email; wait for the verified account card.
    await admin.locator("p.font-medium").and(admin.getByText("Journey Owner", { exact: true })).waitFor();
    await admin.getByLabel("Dirección pública").fill("Av. Siempre Viva 742");
    const [conversion] = await Promise.all([
      admin.waitForResponse((response) => response.request().method() === "POST" &&
        /^\/api\/admin\/requests\/[^/]+\/convert$/.test(new URL(response.url()).pathname), { timeout: 20000 }),
      admin.getByRole("button", { name: "Confirmar alta aprobada" }).click(),
    ]);
    assert.ok(conversion.ok(), `Assisted intake returned HTTP ${conversion.status()}`);
    await admin.waitForURL(/\/commerces\/[a-f0-9-]+\?from=admin/, { timeout: 20000 });
    const journeyId = new URL(admin.url()).pathname.split("/").pop();
    assert.ok(journeyId, "Assisted intake must redirect to the created commerce");
    await admin.getByRole("heading", { name: "Editar comercio" }).waitFor();

    // 4. The owner sees only the assigned commerce and persists profile edits.
    await h.signIn(owner, ownerEmail, "/commerces/mine");
    await owner.getByRole("heading", { name: "Mis comercios" }).waitFor();
    await owner.getByRole("link", { name: "Journey Shop" }).waitFor();
    await owner.goto(`${h.origin}/commerces/${journeyId}`);
    await owner.getByRole("heading", { name: "Editar comercio" }).waitFor();
    await owner.getByLabel("Nombre comercial").fill("Journey Shop Updated");
    await owner.getByLabel("Descripción").fill("Perfil del recorrido completo");
    await owner.getByLabel("Teléfono").fill("+5491198765432");
    await owner.getByLabel("Redes o sitio").fill("https://example.test/journey");
    await owner.getByRole("button", { name: "Guardar cambios" }).click();
    await owner.getByText("Cambios guardados. El estado administrativo no cambió.").waitFor();
    await owner.reload();
    await owner.getByLabel("Nombre comercial").waitFor();
    assert.equal(await owner.getByLabel("Nombre comercial").inputValue(), "Journey Shop Updated");
    assert.equal(await owner.getByLabel("Descripción").inputValue(), "Perfil del recorrido completo");
    assert.equal(await owner.getByLabel("Teléfono").inputValue(), "+5491198765432");
    assert.equal(await owner.getByLabel("Redes o sitio").inputValue(), "https://example.test/journey");

    // 5. The server redirects an owner away from the administration panel.
    await owner.goto(`${h.origin}/admin/applications`);
    await owner.getByRole("heading", { name: "Mis comercios" }).waitFor();
    assert.match(owner.url(), /\/commerces\/mine$/, "An owner must be redirected to their own commerce list");

    // 6. Password recovery works from the local mailbox and the new password signs in.
    // Sign-out is exercised over the same browser session; the HTTP suite covers
    // the UI notice so the recovery flow does not depend on auth-page throttling.
    const signOutStatus = await owner.evaluate(async () =>
      (await fetch("/api/auth/sign-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      })).status,
    );
    assert.equal(signOutStatus, 200, "The owner session must close before recovery");
    for (let attempt = 0; ; attempt++) {
      try {
        await owner.goto(`${h.origin}/auth/forgot`);
        break;
      } catch (error) {
        if (attempt === 2) throw error;
        await owner.waitForTimeout(1000);
      }
    }
    await owner.getByLabel("Correo electrónico").fill(ownerEmail);
    await owner.getByRole("button", { name: "Recuperar contraseña" }).click();
    await owner.getByText("Si la cuenta existe, el enlace de recuperación está disponible en el buzón local.").waitFor();
    await owner.goto(`${h.origin}/local-mailbox`);
    await owner.getByRole("button", { name: "Cargar mensajes" }).click();
    const resetUrl = await owner.getByRole("link", { name: "Restablecer contraseña" }).getAttribute("href");
    assert.ok(resetUrl, "The reset link must be available in the local mailbox");
    const reset = await owner.goto(resetUrl);
    assert.ok(reset && reset.status() < 400, "Password reset page must load");
    await owner.getByLabel("Contraseña").fill(newPassword);
    await owner.getByRole("button", { name: "Establecer una nueva contraseña" }).click();
    await owner.getByText("Contraseña actualizada. Inicia sesión con tu nueva contraseña.").waitFor();
    await h.signIn(owner, ownerEmail, "/commerces/mine", newPassword);
    await owner.getByRole("heading", { name: "Mis comercios" }).waitFor();
    await owner.getByRole("link", { name: "Journey Shop Updated" }).waitFor();

    assert.deepEqual(h.pageErrors, [], "Browser must not raise uncaught errors");
    assert.deepEqual(h.consoleErrors, [], "Browser console must stay clean apart from expected permission probes");
    assert.doesNotMatch(h.logs(), new RegExp(password.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.doesNotMatch(h.logs(), new RegExp(newPassword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  } catch (error) {
    h.reportFailures(t);
    throw error;
  } finally {
    await h.close();
  }
});
