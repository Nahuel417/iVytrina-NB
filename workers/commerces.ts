import { createLocalAuth } from "./auth";
import { isSuperadmin } from "../app/lib/roles";
import type { Branch, Commerce, CommerceRequest } from "../app/lib/commerce";

type Row = {
  id: string;
  owner_id: string;
  name: string;
  whatsapp: string;
  description: string;
  phone: string;
  social: string;
  status: Commerce["status"];
  suspended: number;
  suspension_reason: string;
  reason: string;
  version: number;
};
type BranchRow = Omit<Branch, "active"> & { active: number };
type RequestRow = {
  id: string;
  contact_name: string;
  commerce_name: string;
  email: string;
  whatsapp: string;
  city: string;
  mode: Branch["mode"];
  status: CommerceRequest["status"];
  commerce_id: string | null;
  created_at: number;
  updated_at: number;
};
type AccountRow = { id: string; name: string; email: string; role: string };

class InputError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
function fail(status: number, message: string): never { throw new InputError(status, message); }
const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" } });

export async function localSession(request: Request, env: CloudflareEnv) {
  if (!env.AUTH_SECRET) return null;
  return createLocalAuth(env.DB, env.AUTH_SECRET, new URL(request.url).origin).api.getSession({ headers: request.headers });
}

export async function handleCommerceRequest(request: Request, env: CloudflareEnv) {
  try {
    const url = new URL(request.url);

    // Public intake: anyone may ask for a commerce. It never creates a commerce,
    // a permission or an account; the superadmin handles the alta afterwards.
    if (url.pathname === "/api/commerce-requests") {
      if (request.method !== "POST") return json({ message: "Método no permitido." }, 405);
      if (request.headers.get("Origin") !== url.origin || request.headers.get("Sec-Fetch-Site") === "cross-site") {
        return json({ message: "Se requieren solicitudes del mismo origen." }, 403);
      }
      const body = await readBody(request);
      only(body, ["contactName", "commerceName", "email", "whatsapp", "city", "mode"]);
      const input = validateRequest(body);
      const now = Date.now();
      await env.DB.prepare(
        "INSERT INTO commerce_request (id, contact_name, commerce_name, email, whatsapp, city, mode, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'received', ?, ?)",
      ).bind(crypto.randomUUID(), input.contactName, input.commerceName, input.email, input.whatsapp, input.city, input.mode, now, now).run();
      return json({ ok: true }, 201);
    }

    const session = await localSession(request, env);
    if (!session) return json({ message: "Inicia sesión para gestionar solicitudes de comercio." }, 401);
    if (session.user.emailVerified !== true) {
      return json({ message: "Confirma tu correo electrónico antes de gestionar comercios." }, 403);
    }
    const admin = url.pathname.startsWith("/api/admin/");
    if (admin && !isSuperadmin(session.user.role)) return json({ message: "Se requiere acceso de superadministrador." }, 403);
    if (!["GET", "POST", "PUT"].includes(request.method)) return json({ message: "Método no permitido." }, 405);
    if (request.method !== "GET" && (request.headers.get("Origin") !== url.origin || request.headers.get("Sec-Fetch-Site") === "cross-site")) {
      return json({ message: "Se requieren solicitudes del mismo origen." }, 403);
    }
    const db = env.DB;

    if (request.method === "GET" && url.pathname === "/api/admin/requests") {
      const rows = await db.prepare("SELECT * FROM commerce_request ORDER BY created_at DESC, id").all<RequestRow>();
      return json(await Promise.all(rows.results.map(async (row) => {
        const account = await db.prepare("SELECT id, name, email, role FROM user WHERE lower(email) = ? AND emailVerified = 1").bind(row.email).first<AccountRow>();
        return presentRequest(row, account ?? null);
      })));
    }

    if (request.method === "GET" && url.pathname === "/api/admin/accounts") {
      const email = (url.searchParams.get("email") ?? "").trim().toLowerCase();
      if (!email || email.length > 254) fail(400, "El correo electrónico es obligatorio.");
      const account = await db.prepare("SELECT id, name, email, role FROM user WHERE lower(email) = ? AND emailVerified = 1").bind(email).first<AccountRow>();
      if (!account) fail(404, "No se encontró una cuenta verificada con ese correo.");
      return json(account);
    }

    const requestActionMatch = url.pathname.match(/^\/api\/admin\/requests\/([a-f0-9-]+)\/(discard|reopen)$/);
    if (requestActionMatch && request.method === "POST") {
      const [, requestId, action] = requestActionMatch;
      const row = await findRequest(db, requestId);
      if (!row) fail(404, "Solicitud no encontrada.");
      const now = Date.now();
      const from = action === "discard" ? "received" : "discarded";
      const to = action === "discard" ? "discarded" : "received";
      const batch = await db.batch([
        db.prepare("UPDATE commerce_request SET status = ?, updated_at = ? WHERE id = ? AND status = ?").bind(to, now, requestId, from),
        db.prepare("INSERT INTO commerce_request_action (id, request_id, actor_id, action, created_at) SELECT ?, id, ?, ?, ? FROM commerce_request WHERE id = ? AND status = ? AND updated_at = ?")
          .bind(crypto.randomUUID(), session.user.id, action, now, requestId, to, now),
      ]);
      if (!batch[0].meta.changes) fail(409, "La solicitud cambió. Recarga antes de decidir.");
      return json({ ok: true });
    }

    const convertMatch = url.pathname.match(/^\/api\/admin\/requests\/([a-f0-9-]+)\/convert$/);
    if (convertMatch && request.method === "POST") {
      const requestRow = await findRequest(db, convertMatch[1]);
      if (!requestRow) fail(404, "Solicitud no encontrada.");
      if (requestRow.status !== "received") fail(409, "La solicitud ya fue resuelta o descartada.");
      const body = await readBody(request);
      only(body, ["accountId", "commerce"]);
      const accountId = typeof body.accountId === "string" ? body.accountId : "";
      const account = await db.prepare("SELECT id, name, email, role FROM user WHERE id = ? AND emailVerified = 1").bind(accountId).first<AccountRow>();
      if (!account) fail(400, "La cuenta del propietario debe existir y tener el correo verificado.");
      const commerceBody = body.commerce;
      if (!commerceBody || typeof commerceBody !== "object" || Array.isArray(commerceBody)) fail(400, "Los datos del comercio son obligatorios.");
      const commerceInput = commerceBody as Record<string, unknown>;
      only(commerceInput, ["name", "whatsapp", "description", "phone", "social", "branches"]);
      const input = validateCommerce(commerceInput);
      const id = crypto.randomUUID();
      const token = crypto.randomUUID();
      const now = Date.now();
      const batch = await db.batch([
        db.prepare("INSERT INTO commerce (id, owner_id, name, whatsapp, description, phone, social, status, version, write_token, created_at) SELECT ?, id, ?, ?, ?, ?, ?, 'approved', 1, ?, ? FROM user WHERE id = ? AND emailVerified = 1 AND EXISTS (SELECT 1 FROM commerce_request WHERE id = ? AND status = 'received')")
          .bind(id, input.name, input.whatsapp, input.description, input.phone, input.social, token, now, account.id, requestRow.id),
        ...input.branches.map((branch) => insertBranch(db, id, token, branch, now)),
        db.prepare("UPDATE user SET role = 'owner' WHERE id = ? AND role = 'user' AND EXISTS (SELECT 1 FROM commerce WHERE id = ? AND write_token = ?)")
          .bind(account.id, id, token),
        db.prepare("UPDATE commerce_request SET status = 'resolved', commerce_id = ?, updated_at = ? WHERE id = ? AND status = 'received' AND EXISTS (SELECT 1 FROM commerce WHERE id = ? AND write_token = ?)")
          .bind(id, now, requestRow.id, id, token),
        db.prepare("INSERT INTO commerce_request_action (id, request_id, actor_id, action, created_at) SELECT ?, id, ?, 'resolve', ? FROM commerce_request WHERE id = ? AND status = 'resolved' AND commerce_id = ?")
          .bind(crypto.randomUUID(), session.user.id, now, requestRow.id, id),
      ]);
      if (!batch[0].meta.changes || !batch[batch.length - 2].meta.changes) fail(409, "La solicitud cambió. Recarga antes de confirmar.");
      return json(await present(db, (await find(db, id))!, true), 201);
    }

    if (request.method === "GET" && url.pathname === "/api/commerces") {
      const rows = await db.prepare("SELECT * FROM commerce WHERE owner_id = ? ORDER BY created_at, id").bind(session.user.id).all<Row>();
      return json(await Promise.all(rows.results.map((row) => present(db, row))));
    }
    if (request.method === "GET" && url.pathname === "/api/admin/applications") {
      const rows = await db.prepare("SELECT * FROM commerce ORDER BY created_at, id").all<Row>();
      return json(await Promise.all(rows.results.map((row) => present(db, row, true))));
    }
    if (request.method === "POST" && url.pathname === "/api/commerces") {
      return json({ message: "El alta directa de comercios está deshabilitada. Usa el flujo de solicitud asistida." }, 405);
    }
    const ownMatch = url.pathname.match(/^\/api\/commerces\/([a-f0-9-]+)$/);
    if (ownMatch) {
      const row = await find(db, ownMatch[1]);
      const allowed = Boolean(row) && (row!.owner_id === session.user.id || isSuperadmin(session.user.role));
      if (!row || !allowed) return json({ message: "Comercio no encontrado." }, 404);
      if (request.method === "GET") return json(await present(db, row));
      if (request.method !== "PUT") return json({ message: "Método no permitido." }, 405);
      const body = await readBody(request);
      only(body, ["name", "whatsapp", "description", "phone", "social", "version", "branches"]);
      const version = validateVersion(body.version);
      const input = validateCommerce(body, true);
      if (version !== row.version) fail(409, "Esta solicitud cambió. Recárgala antes de guardar.");
      const current = await db.prepare("SELECT id FROM branch WHERE commerce_id = ?").bind(row.id).all<{ id: string }>();
      const existingIds = new Set(current.results.map((branch) => branch.id));
      const providedIds = input.branches.filter((branch) => branch.id).map((branch) => branch.id!);
      if (providedIds.length !== existingIds.size || new Set(providedIds).size !== providedIds.length || providedIds.some((id) => !existingIds.has(id))) {
        fail(400, "Conserva todas las sucursales existentes; desactiva una sucursal en lugar de eliminarla.");
      }
      const token = crypto.randomUUID();
      const time = Date.now();
      const editingOther = row.owner_id !== session.user.id;
      const batch = await db.batch([
        db.prepare("UPDATE commerce SET name = ?, whatsapp = ?, description = ?, phone = ?, social = ?, version = version + 1, write_token = ? WHERE id = ? AND version = ?")
          .bind(input.name, input.whatsapp, input.description, input.phone, input.social, token, row.id, version),
        ...input.branches.map((branch) => branch.id
          ? db.prepare("UPDATE branch SET name = ?, city = ?, mode = ?, address = ?, whatsapp = ?, active = ? WHERE id = ? AND commerce_id = ? AND EXISTS (SELECT 1 FROM commerce WHERE id = ? AND write_token = ?)")
              .bind(branch.name, branch.city, branch.mode, branch.address, branch.whatsapp, Number(branch.active), branch.id, row.id, row.id, token)
          : insertBranch(db, row.id, token, branch, Date.now())),
        ...(editingOther ? [
          db.prepare("INSERT INTO commerce_edit (id, commerce_id, actor_id, fields, created_at) SELECT ?, id, ?, ?, ? FROM commerce WHERE id = ? AND write_token = ?")
            .bind(crypto.randomUUID(), session.user.id, "name,whatsapp,branches", time, row.id, token),
        ] : []),
      ]);
      if (!batch[0].meta.changes) fail(409, "Esta solicitud cambió. Recárgala antes de guardar.");
      return json(await present(db, (await find(db, row.id))!));
    }
    const suspensionMatch = url.pathname.match(/^\/api\/admin\/applications\/([a-f0-9-]+)\/(suspend|reactivate)$/);
    if (suspensionMatch && request.method === "POST") {
      const [, id, action] = suspensionMatch;
      const row = await find(db, id);
      if (!row) fail(404, "Comercio no encontrado.");
      if (row.status !== "approved") fail(409, "Solo se pueden suspender o reactivar comercios aprobados.");
      const body = await readBody(request);
      only(body, action === "suspend" ? ["version", "reason"] : ["version"]);
      const version = validateVersion(body.version);
      if (version !== row.version) fail(409, "Este comercio cambió. Recarga antes de decidir.");
      const alreadySuspended = Boolean(row.suspended);
      if ((action === "suspend") === alreadySuspended) fail(409, alreadySuspended ? "El comercio ya está suspendido." : "El comercio no está suspendido.");
      const reason = action === "suspend" ? text(body.reason, "Motivo de la suspensión", 1000) : "";
      const token = crypto.randomUUID();
      const now = Date.now();
      const batch = await db.batch([
        db.prepare("UPDATE commerce SET suspended = ?, suspension_reason = ?, suspended_at = ?, version = version + 1, write_token = ? WHERE id = ? AND version = ? AND suspended = ?")
          .bind(action === "suspend" ? 1 : 0, reason, action === "suspend" ? now : null, token, id, version, alreadySuspended ? 1 : 0),
        db.prepare("INSERT INTO commerce_suspension (id, commerce_id, actor_id, action, reason, created_at) SELECT ?, id, ?, ?, ?, ? FROM commerce WHERE id = ? AND write_token = ?")
          .bind(crypto.randomUUID(), session.user.id, action, reason, now, id, token),
      ]);
      if (!batch[0].meta.changes) fail(409, "El estado del comercio cambió. Recarga antes de decidir.");
      return json(await present(db, (await find(db, id))!, true));
    }
    const actionMatch = url.pathname.match(/^\/api\/admin\/applications\/([a-f0-9-]+)\/(approve|reject|reopen)$/);
    if (actionMatch && request.method === "POST") {
      const row = await find(db, actionMatch[1]);
      if (!row) fail(404, "Solicitud no encontrada.");
      const body = await readBody(request);
      only(body, actionMatch[2] === "reject" ? ["version", "reason"] : ["version"]);
      const version = validateVersion(body.version);
      const action = actionMatch[2];
      const expected = action === "reopen" ? "rejected" : "pending";
      if (row.status !== expected || row.version !== version) fail(409, "El estado de la solicitud cambió. Recarga antes de decidir.");
      const reason = action === "reject" ? text(body.reason, "Motivo del rechazo", 1000) : "";
      if (action === "approve") {
        const current = await present(db, row);
        validateCommerce({ name: current.name, whatsapp: current.whatsapp, branches: current.branches.map(({ effectiveWhatsapp, ...branch }) => branch) }, true);
      }
      const status = action === "approve" ? "approved" : action === "reject" ? "rejected" : "pending";
      const token = crypto.randomUUID();
      const batch = await db.batch([
        db.prepare("UPDATE commerce SET status = ?, reason = ?, version = version + 1, write_token = ? WHERE id = ? AND status = ? AND version = ?")
          .bind(status, reason, token, row.id, expected, version),
        db.prepare("INSERT INTO commerce_action (id, commerce_id, actor_id, action, reason, created_at) SELECT ?, id, ?, ?, ?, ? FROM commerce WHERE id = ? AND write_token = ?")
          .bind(crypto.randomUUID(), session.user.id, action, reason, Date.now(), row.id, token),
      ]);
      if (!batch[0].meta.changes) fail(409, "El estado de la solicitud cambió. Recarga antes de decidir.");
      return json(await present(db, (await find(db, row.id))!, true));
    }
    return json({ message: "No encontrado." }, 404);
  } catch (error) {
    if (error instanceof InputError) return json({ message: error.message }, error.status);
    return json({ message: "El servicio de comercios no está disponible. Revisa la configuración local y vuelve a intentarlo." }, 503);
  }
}

async function find(db: D1Database, id: string) {
  return db.prepare("SELECT * FROM commerce WHERE id = ?").bind(id).first<Row>();
}
async function findRequest(db: D1Database, id: string) {
  return db.prepare("SELECT * FROM commerce_request WHERE id = ?").bind(id).first<RequestRow>();
}
async function present(db: D1Database, row: Row, audit = false): Promise<Commerce> {
  const branches = await db.prepare("SELECT id, name, city, mode, address, whatsapp, active FROM branch WHERE commerce_id = ? ORDER BY created_at, id").bind(row.id).all<BranchRow>();
  const result: Commerce = {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    whatsapp: row.whatsapp,
    description: row.description,
    phone: row.phone,
    social: row.social,
    status: row.status,
    suspended: Boolean(row.suspended),
    suspensionReason: row.suspension_reason,
    reason: row.reason,
    version: row.version,
    branches: branches.results.map((branch) => ({ ...branch, active: Boolean(branch.active), effectiveWhatsapp: branch.whatsapp || row.whatsapp })),
  };
  if (audit) {
    result.actions = (await db.prepare("SELECT id, actor_id AS actorId, action, reason, created_at AS createdAt FROM commerce_action WHERE commerce_id = ? ORDER BY created_at, id").bind(row.id).all<NonNullable<Commerce["actions"]>[number]>()).results;
    result.suspensions = (await db.prepare("SELECT id, actor_id AS actorId, action, reason, created_at AS createdAt FROM commerce_suspension WHERE commerce_id = ? ORDER BY created_at, id").bind(row.id).all<NonNullable<Commerce["suspensions"]>[number]>()).results;
    const owner = await db.prepare("SELECT name, email FROM user WHERE id = ?").bind(row.owner_id).first<{ name: string; email: string }>();
    if (owner) result.owner = owner;
  }
  return result;
}
function presentRequest(row: RequestRow, account: AccountRow | null): CommerceRequest {
  return {
    id: row.id,
    contactName: row.contact_name,
    commerceName: row.commerce_name,
    email: row.email,
    whatsapp: row.whatsapp,
    city: row.city,
    mode: row.mode,
    status: row.status,
    commerceId: row.commerce_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    account,
  };
}
function insertBranch(db: D1Database, commerceId: string, token: string, branch: Branch, time: number) {
  return db.prepare("INSERT INTO branch (id, commerce_id, name, city, mode, address, whatsapp, active, created_at) SELECT ?, id, ?, ?, ?, ?, ?, ?, ? FROM commerce WHERE id = ? AND write_token = ?")
    .bind(crypto.randomUUID(), branch.name, branch.city, branch.mode, branch.address, branch.whatsapp, Number(branch.active), time, commerceId, token);
}
function only(body: Record<string, unknown>, fields: string[]) {
  if (Object.keys(body).some((key) => !fields.includes(key))) fail(400, "No se permiten campos inesperados.");
}
function text(value: unknown, label: string, max: number) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max || /[\u0000-\u001f]/.test(value)) fail(400, `${label} es obligatorio y debe ser texto válido (máximo ${max} caracteres).`);
  return value.trim();
}
function emailText(value: unknown, max: number) {
  if (typeof value !== "string") fail(400, "El correo electrónico no es válido.");
  const email = value.trim().toLowerCase();
  if (!email || email.length > max || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, "El correo electrónico no es válido.");
  return email;
}
function phone(value: unknown, optional = false) {
  if (optional && (value === "" || value === undefined)) return "";
  if (typeof value !== "string" || !/^\+?[1-9]\d{6,14}$/.test(value.trim())) fail(400, "WhatsApp debe incluir el código de país y entre 7 y 15 dígitos, sin espacios.");
  return `+${value.trim().replace(/^\+/, "")}`;
}
function validateVersion(value: unknown) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) fail(400, "Se requiere una versión válida de la solicitud.");
  return value;
}
function validateRequest(body: Record<string, unknown>) {
  if (body.mode !== "storefront" && body.mode !== "delivery") fail(400, "Elige local físico o solo envío.");
  return {
    contactName: text(body.contactName, "Nombre del contacto", 100),
    commerceName: text(body.commerceName, "Nombre del comercio", 120),
    email: emailText(body.email, 254),
    whatsapp: phone(body.whatsapp),
    city: text(body.city, "Ciudad", 120),
    mode: body.mode,
  };
}
function optionalText(value: unknown, label: string, max: number) {
  if (value === undefined || value === null || value === "") return "";
  return text(value, label, max);
}
function validateCommerce(body: Record<string, unknown>, allowIds = false) {
  const name = text(body.name, "Nombre del comercio", 120);
  const whatsapp = phone(body.whatsapp);
  const description = optionalText(body.description, "Descripción", 1000);
  const contactPhone = phone(body.phone, true);
  const social = optionalText(body.social, "Redes o sitio", 240);
  if (!Array.isArray(body.branches) || body.branches.length === 0) fail(400, "Se requiere al menos una sucursal.");
  const branches: Branch[] = body.branches.map((value: unknown) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) fail(400, "Sucursal no válida.");
    const branch = value as Record<string, unknown>;
    only(branch, allowIds ? ["id", "name", "city", "mode", "address", "whatsapp", "active"] : ["name", "city", "mode", "address", "whatsapp", "active"]);
    if (branch.id !== undefined && (typeof branch.id !== "string" || !/^[a-f0-9-]{36}$/.test(branch.id))) fail(400, "Identificador de sucursal no válido.");
    if (branch.mode !== "storefront" && branch.mode !== "delivery") fail(400, "Elige local físico o solo envío.");
    if (typeof branch.active !== "boolean") fail(400, "La actividad de la sucursal debe ser verdadera o falsa.");
    const address = branch.mode === "storefront" || (typeof branch.address === "string" && branch.address.trim())
      ? text(branch.address, "Dirección pública", 240) : "";
    if (branch.address !== undefined && typeof branch.address !== "string") fail(400, "La dirección debe ser texto.");
    return { ...(branch.id ? { id: branch.id as string } : {}), name: text(branch.name, "Nombre de la sucursal", 120), city: text(branch.city, "Ciudad", 120), mode: branch.mode, address, whatsapp: phone(branch.whatsapp, true), active: branch.active };
  });
  return { name, whatsapp, description, phone: contactPhone, social, branches };
}
async function readBody(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get("Content-Type")?.startsWith("application/json")) fail(415, "Usa solicitudes JSON.");
  const reader = request.body?.getReader();
  if (!reader) fail(400, "Se requiere un cuerpo en la solicitud.");
  let size = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 32768) { await reader.cancel(); fail(413, "La solicitud es demasiado grande (máximo 32 KiB)."); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  let body;
  try { body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); } catch { fail(400, "Solicitud JSON no válida."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) fail(400, "Se requiere un objeto de solicitud.");
  return body;
}
