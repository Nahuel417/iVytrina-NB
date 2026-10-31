import { createLocalAuth } from "./auth";
import type { Branch, Commerce } from "../app/lib/commerce";

type Row = { id: string; owner_id: string; name: string; whatsapp: string; status: Commerce["status"]; reason: string; version: number };
type BranchRow = Omit<Branch, "active"> & { active: number };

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
    const admin = url.pathname.startsWith("/api/admin/");
    const session = await localSession(request, env);
    if (!session) return json({ message: "Sign in to manage commerce applications." }, 401);
    if (admin && session.user.role !== "admin") return json({ message: "Administrator access required." }, 403);
    if (!["GET", "POST", "PUT"].includes(request.method)) return json({ message: "Method not allowed." }, 405);
    if (request.method !== "GET" && (request.headers.get("Origin") !== url.origin || request.headers.get("Sec-Fetch-Site") === "cross-site")) {
      return json({ message: "Same-origin requests are required." }, 403);
    }
    const db = env.DB;
    if (request.method === "GET" && url.pathname === "/api/commerces") {
      const rows = await db.prepare("SELECT * FROM commerce WHERE owner_id = ? ORDER BY created_at, id").bind(session.user.id).all<Row>();
      return json(await Promise.all(rows.results.map((row) => present(db, row))));
    }
    if (request.method === "GET" && url.pathname === "/api/admin/applications") {
      const rows = await db.prepare("SELECT * FROM commerce ORDER BY created_at, id").all<Row>();
      return json(await Promise.all(rows.results.map((row) => present(db, row, true))));
    }
    if (request.method === "POST" && url.pathname === "/api/commerces") {
      const body = await readBody(request);
      only(body, ["name", "whatsapp", "branches"]);
      const input = validateCommerce(body);
      const id = crypto.randomUUID();
      const token = crypto.randomUUID();
      const time = Date.now();
      await db.batch([
        db.prepare("INSERT INTO commerce (id, owner_id, name, whatsapp, status, version, write_token, created_at) VALUES (?, ?, ?, ?, 'pending', 1, ?, ?)")
          .bind(id, session.user.id, input.name, input.whatsapp, token, time),
        ...input.branches.map((branch) => insertBranch(db, id, token, branch, time)),
      ]);
      return json(await present(db, (await find(db, id))!), 201);
    }
    const ownMatch = url.pathname.match(/^\/api\/commerces\/([a-f0-9-]+)$/);
    if (ownMatch) {
      const row = await find(db, ownMatch[1]);
      if (!row || row.owner_id !== session.user.id) return json({ message: "Commerce not found." }, 404);
      if (request.method === "GET") return json(await present(db, row));
      if (request.method !== "PUT") return json({ message: "Method not allowed." }, 405);
      const body = await readBody(request);
      only(body, ["name", "whatsapp", "version", "branches"]);
      const version = validateVersion(body.version);
      const input = validateCommerce(body, true);
      if (version !== row.version) fail(409, "This application changed. Reload it before saving.");
      const current = await db.prepare("SELECT id FROM branch WHERE commerce_id = ?").bind(row.id).all<{ id: string }>();
      const existingIds = new Set(current.results.map((branch) => branch.id));
      const providedIds = input.branches.filter((branch) => branch.id).map((branch) => branch.id!);
      if (providedIds.length !== existingIds.size || new Set(providedIds).size !== providedIds.length || providedIds.some((id) => !existingIds.has(id))) {
        fail(400, "Keep all existing branches; deactivate a branch instead of deleting it.");
      }
      const token = crypto.randomUUID();
      const batch = await db.batch([
        db.prepare("UPDATE commerce SET name = ?, whatsapp = ?, version = version + 1, write_token = ? WHERE id = ? AND owner_id = ? AND version = ?")
          .bind(input.name, input.whatsapp, token, row.id, session.user.id, version),
        ...input.branches.map((branch) => branch.id
          ? db.prepare("UPDATE branch SET name = ?, city = ?, mode = ?, address = ?, whatsapp = ?, active = ? WHERE id = ? AND commerce_id = ? AND EXISTS (SELECT 1 FROM commerce WHERE id = ? AND write_token = ?)")
              .bind(branch.name, branch.city, branch.mode, branch.address, branch.whatsapp, Number(branch.active), branch.id, row.id, row.id, token)
          : insertBranch(db, row.id, token, branch, Date.now())),
      ]);
      if (!batch[0].meta.changes) fail(409, "This application changed. Reload it before saving.");
      return json(await present(db, (await find(db, row.id))!));
    }
    const actionMatch = url.pathname.match(/^\/api\/admin\/applications\/([a-f0-9-]+)\/(approve|reject|reopen)$/);
    if (actionMatch && request.method === "POST") {
      const row = await find(db, actionMatch[1]);
      if (!row) fail(404, "Application not found.");
      const body = await readBody(request);
      only(body, actionMatch[2] === "reject" ? ["version", "reason"] : ["version"]);
      const version = validateVersion(body.version);
      const action = actionMatch[2];
      const expected = action === "reopen" ? "rejected" : "pending";
      if (row.status !== expected || row.version !== version) fail(409, "The application state changed. Reload before deciding.");
      const reason = action === "reject" ? text(body.reason, "Rejection reason", 1000) : "";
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
      if (!batch[0].meta.changes) fail(409, "The application state changed. Reload before deciding.");
      return json(await present(db, (await find(db, row.id))!, true));
    }
    return json({ message: "Not found." }, 404);
  } catch (error) {
    if (error instanceof InputError) return json({ message: error.message }, error.status);
    return json({ message: "Commerce service unavailable. Check local setup and try again." }, 503);
  }
}

async function find(db: D1Database, id: string) {
  return db.prepare("SELECT * FROM commerce WHERE id = ?").bind(id).first<Row>();
}
async function present(db: D1Database, row: Row, audit = false): Promise<Commerce> {
  const branches = await db.prepare("SELECT id, name, city, mode, address, whatsapp, active FROM branch WHERE commerce_id = ? ORDER BY created_at, id").bind(row.id).all<BranchRow>();
  const result: Commerce = {
    id: row.id, ownerId: row.owner_id, name: row.name, whatsapp: row.whatsapp, status: row.status, reason: row.reason, version: row.version,
    branches: branches.results.map((branch) => ({ ...branch, active: Boolean(branch.active), effectiveWhatsapp: branch.whatsapp || row.whatsapp })),
  };
  if (audit) {
    result.actions = (await db.prepare("SELECT id, actor_id AS actorId, action, reason, created_at AS createdAt FROM commerce_action WHERE commerce_id = ? ORDER BY created_at, id").bind(row.id).all<NonNullable<Commerce["actions"]>[number]>()).results;
    const owner = await db.prepare("SELECT name, email FROM user WHERE id = ?").bind(row.owner_id).first<{ name: string; email: string }>();
    if (owner) result.owner = owner;
  }
  return result;
}
function insertBranch(db: D1Database, commerceId: string, token: string, branch: Branch, time: number) {
  return db.prepare("INSERT INTO branch (id, commerce_id, name, city, mode, address, whatsapp, active, created_at) SELECT ?, id, ?, ?, ?, ?, ?, ?, ? FROM commerce WHERE id = ? AND write_token = ?")
    .bind(crypto.randomUUID(), branch.name, branch.city, branch.mode, branch.address, branch.whatsapp, Number(branch.active), time, commerceId, token);
}
function only(body: Record<string, unknown>, fields: string[]) {
  if (Object.keys(body).some((key) => !fields.includes(key))) fail(400, "Unexpected fields are not allowed.");
}
function text(value: unknown, label: string, max: number) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max || /[\u0000-\u001f]/.test(value)) fail(400, `${label} is required and must be valid text (maximum ${max} characters).`);
  return value.trim();
}
function phone(value: unknown, optional = false) {
  if (optional && (value === "" || value === undefined)) return "";
  if (typeof value !== "string" || !/^\+?[1-9]\d{6,14}$/.test(value.trim())) fail(400, "WhatsApp must include country code and 7–15 digits, without spaces.");
  return `+${value.trim().replace(/^\+/, "")}`;
}
function validateVersion(value: unknown) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) fail(400, "A valid application version is required.");
  return value;
}
function validateCommerce(body: Record<string, unknown>, allowIds = false) {
  const name = text(body.name, "Commerce name", 120);
  const whatsapp = phone(body.whatsapp);
  if (!Array.isArray(body.branches) || body.branches.length === 0) fail(400, "At least one branch is required.");
  const branches: Branch[] = body.branches.map((value: unknown) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) fail(400, "Invalid branch.");
    const branch = value as Record<string, unknown>;
    only(branch, allowIds ? ["id", "name", "city", "mode", "address", "whatsapp", "active"] : ["name", "city", "mode", "address", "whatsapp", "active"]);
    if (branch.id !== undefined && (typeof branch.id !== "string" || !/^[a-f0-9-]{36}$/.test(branch.id))) fail(400, "Invalid branch identifier.");
    if (branch.mode !== "storefront" && branch.mode !== "delivery") fail(400, "Choose storefront or delivery-only.");
    if (typeof branch.active !== "boolean") fail(400, "Branch activity must be true or false.");
    const address = branch.mode === "storefront" || (typeof branch.address === "string" && branch.address.trim())
      ? text(branch.address, "Public address", 240) : "";
    if (branch.address !== undefined && typeof branch.address !== "string") fail(400, "Address must be text.");
    return { ...(branch.id ? { id: branch.id as string } : {}), name: text(branch.name, "Branch name", 120), city: text(branch.city, "City", 120), mode: branch.mode, address, whatsapp: phone(branch.whatsapp, true), active: branch.active };
  });
  return { name, whatsapp, branches };
}
async function readBody(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get("Content-Type")?.startsWith("application/json")) fail(415, "Use JSON requests.");
  const reader = request.body?.getReader();
  if (!reader) fail(400, "Request body required.");
  let size = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 32768) { await reader.cancel(); fail(413, "Application is too large (maximum 32 KiB)."); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  let body;
  try { body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); } catch { fail(400, "Invalid JSON request."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) fail(400, "An application object is required.");
  return body;
}
