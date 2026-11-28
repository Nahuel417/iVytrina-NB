import { STAGING_CALLBACK } from './instagram-mode';
import { localSession } from './commerces';
import { open, seal } from './instagram-crypto';
import { handleInstagram } from './instagram';
import type { InstagramProvider, UnifiedInstagramAccount, UnifiedInstagramConnection, UnifiedInstagramProvider } from './instagram-provider';

const callback = '/api/instagram/callback';

const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
const redirect = (location: string) => new Response(null, { status: 303, headers: { ...headers, Location: location } });
const error = (message: string, status = 409) => json({ message }, status);
const digest = async (value: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))), byte => byte.toString(16).padStart(2, '0')).join('');
const ownerCheck = 'EXISTS(SELECT 1 FROM commerce WHERE id=commerce_id AND owner_id=?)';

type UnifiedEnv = CloudflareEnv & { INSTAGRAM_KEY_V1?: string; INSTAGRAM_KEY_V2?: string };
type Sql = (query: string, ...args: (string | number | null)[]) => D1PreparedStatement;
type AccountRow = { id: string; username: string };
type ConnectionRow = {
  version: number;
  account_id: string | null;
  username: string | null;
  ciphertext: string | null;
  key_version: string | null;
  issued_at: number | null;
  expires_at: number | null;
};
type PendingEnvelope = {
  phase: 'select-account';
  stateDigest: string;
  selectionId: string;
  accessToken: string;
  clientBusinessId: string;
  loginConfigId: string;
  accounts: UnifiedInstagramAccount[];
  issuedAt: number;
  expiresAt: number | null;
};
type StoredEnvelope = { accessToken: string; clientBusinessId: string; loginConfigId: string };

const aad = (environment: string, commerceId: string, version: number) => JSON.stringify([environment, commerceId, version]);
const keysFor = (env: UnifiedEnv) => ({ v1: env.INSTAGRAM_KEY_V1, v2: env.INSTAGRAM_KEY_V2 });
const activeKey = (keys: Record<string, string | undefined>) => keys.v2 ? { version: 'v2', key: keys.v2 } : { version: 'v1', key: keys.v1 };

function validAccount(value: unknown): value is UnifiedInstagramAccount {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === 'string' && item.id.length > 0 && item.id.length <= 512 &&
    typeof item.username === 'string' && item.username.length > 0 && item.username.length <= 512;
}

function validConnection(value: UnifiedInstagramConnection): boolean {
  return typeof value.token === 'string' && value.token.length > 0 && value.token.length <= 8192 &&
    typeof value.clientBusinessId === 'string' && value.clientBusinessId.length > 0 && value.clientBusinessId.length <= 512 &&
    typeof value.loginConfigId === 'string' && value.loginConfigId.length > 0 && value.loginConfigId.length <= 512 &&
    Array.isArray(value.accounts) && value.accounts.length > 0 && value.accounts.length <= 10_000 && value.accounts.every(validAccount) &&
    (value.expiresIn === null || (Number.isSafeInteger(value.expiresIn) && value.expiresIn > 0));
}

function expiryAt(issuedAt: number, expiresIn: number | null): number | null {
  if (expiresIn === null) return null;
  const expiry = issuedAt + expiresIn * 1000;
  return Number.isSafeInteger(expiry) && expiry > issuedAt ? expiry : null;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
}

const selectionPath = (id: string) => `/api/commerces/${id}/instagram/select`;

function accountSelector(selectionId: string, id: string, accounts: UnifiedInstagramAccount[]): Response {
  const options = accounts.map(account => `<label><input required type="radio" name="account_id" value="${escapeHtml(account.id)}"> @${escapeHtml(account.username)}</label>`).join('\n');
  const html = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Elegir cuenta de Instagram</title><body><main><h1>Elegí la cuenta de Instagram</h1><p>Seleccioná la cuenta comercial que querés conectar con ${escapeHtml(id)}.</p><form method="post" action="${selectionPath(id)}"><input type="hidden" name="selection_id" value="${escapeHtml(selectionId)}"><fieldset><legend>Cuentas disponibles</legend>${options}</fieldset><button type="submit">Conectar cuenta seleccionada</button></form></main></body></html>`;
  return new Response(html, { status: 200, headers: {
    ...headers,
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': "default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  } });
}

function pendingEnvelope(value: string): PendingEnvelope | null {
  try {
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
    const candidate = parsed as Record<string, unknown>;
    if (candidate.phase !== 'select-account' || typeof candidate.stateDigest !== 'string' || !/^[a-f0-9]{64}$/.test(candidate.stateDigest) ||
        typeof candidate.selectionId !== 'string' || typeof candidate.accessToken !== 'string' ||
        typeof candidate.clientBusinessId !== 'string' || typeof candidate.loginConfigId !== 'string' ||
        !Array.isArray(candidate.accounts) || !candidate.accounts.every(validAccount) ||
        typeof candidate.issuedAt !== 'number' ||
        !(candidate.expiresAt === null || typeof candidate.expiresAt === 'number')) return null;
    return candidate as PendingEnvelope;
  } catch { return null; }
}

async function readSelection(request: Request): Promise<{ selectionId: string; accountId: string } | null> {
  if (request.headers.get('Content-Type')?.split(';', 1)[0]?.trim().toLowerCase() !== 'application/x-www-form-urlencoded') return null;
  const length = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(length) && length > 8192) return null;
  const body = await request.text();
  if (new TextEncoder().encode(body).length > 8192) return null;
  const params = new URLSearchParams(body);
  if ([...params.keys()].some(key => !['selection_id', 'account_id'].includes(key))) return null;
  const ids = params.getAll('selection_id');
  const accountIds = params.getAll('account_id');
  if (ids.length !== 1 || !/^[a-f0-9-]{36}$/.test(ids[0]) || accountIds.length !== 1 ||
      !accountIds[0] || accountIds[0].length > 512) return null;
  return { selectionId: ids[0], accountId: accountIds[0] };
}

function loginProvider(provider: UnifiedInstagramProvider): InstagramProvider {
  const unsupported = async (): Promise<never> => { throw new Error('Unified Login is connection-only'); };
  return {
    authorize: state => provider.authorize(state),
    connect: unsupported,
    refresh: unsupported,
    create: unsupported,
    status: unsupported,
    publish: unsupported,
  };
}

export async function handleUnifiedInstagram(request: Request, env: UnifiedEnv, provider: UnifiedInstagramProvider, environment: 'unified-local' | 'staging' = 'unified-local') {
  const url = new URL(request.url);
  const returning = url.pathname === callback;
  const route = /^\/api\/commerces\/([\w-]+)\/instagram(?:\/(start|disconnect|select))?$/.exec(url.pathname);
  if (!returning && !route) return error('No disponible.', 404);
  if (environment === 'unified-local' ? url.hostname !== '127.0.0.1' : url.origin !== new URL(STAGING_CALLBACK).origin) return error('No disponible.', 404);
  const selecting = route?.[2] === 'select';
  if (selecting && url.search) return redirect(selectionPath(route![1]));
  if (selecting ? !['GET', 'POST'].includes(request.method) : request.method !== (route?.[2] ? 'POST' : 'GET')) return error('Método no permitido.', 405);
  if (request.method === 'POST' && (request.headers.get('Origin') !== url.origin || request.headers.get('Sec-Fetch-Site') === 'cross-site')) {
    return error('Origen no permitido.', 403);
  }
  const go = (id?: string, result = 'error') => redirect(id ? `/commerces/${id}?instagram=${result}` : '/commerces/mine?instagram=error');

  try {
    const session = await localSession(request, env);
    if (!session || !session.user.emailVerified) return returning ? redirect('/commerces/mine?instagram=error') : error('Se requiere una sesión verificada.', session ? 403 : 401);
    const user = session.user.id;
    const sessionId = session.session.id;
    const db = env.DB;
    const sql: Sql = (query, ...args) => db.prepare(query).bind(...args);
    const now = Date.now();
    const keys: Record<string, string | undefined> = keysFor(env);
    const currentKey = activeKey(keys);
    const owned = (id: string) => sql('SELECT id FROM commerce WHERE id=? AND owner_id=?', id, user).first();

    if (returning) {
        const state = url.searchParams.get('state');
        if (!state || !/^[\da-f-]{73}$/.test(state)) return go();
        const stateDigest = await digest(state);
        const attempt = await sql(`UPDATE instagram_state SET consumed_at=?,version=version+1 WHERE digest=? AND owner_id=? AND session_id=?
          AND environment=? AND consumed_at IS NULL AND expires_at>? AND ${ownerCheck}
          AND version=(SELECT version FROM instagram_connection WHERE instagram_connection.commerce_id=instagram_state.commerce_id)
           RETURNING commerce_id,version`, now, stateDigest, user, sessionId, environment, now, user)
          .first<{ commerce_id: string; version: number }>();
        if (!attempt) return go();
        const id = attempt.commerce_id;
        const code = url.searchParams.get('code');
        if (!currentKey.key || !code || code.length > 2048 || url.searchParams.has('error')) return go(id);
        try {
          const accountData = await provider.connect(code);
          if (!validConnection(accountData) || (await localSession(request, env))?.session.id !== sessionId) return go(id);
          const issuedAt = now;
          const expiresAt = expiryAt(issuedAt, accountData.expiresIn);
          const baseVersion = attempt.version - 1;
          const selected = accountData.accounts.length === 1 ? accountData.accounts[0] : null;
          if (selected) {
            const saved = await saveSelected(sql, {
              id, user, sessionId, environment, stateDigest, stateVersion: attempt.version,
              expectedVersion: baseVersion, account: selected,
              envelope: { accessToken: accountData.token, clientBusinessId: accountData.clientBusinessId, loginConfigId: accountData.loginConfigId },
              key: currentKey.key, keyVersion: currentKey.version, issuedAt, expiresAt, now: Date.now(),
            });
            return go(id, saved ? 'connected' : 'error');
          }

          const pending: PendingEnvelope = {
            phase: 'select-account', stateDigest, selectionId: crypto.randomUUID(), accessToken: accountData.token, clientBusinessId: accountData.clientBusinessId,
            loginConfigId: accountData.loginConfigId, accounts: accountData.accounts, issuedAt, expiresAt,
          };
          const encrypted = await seal(JSON.stringify(pending), currentKey.key, aad(environment, id, attempt.version));
          const saved = await sql(`UPDATE instagram_connection SET version=version+1,account_id=NULL,username=NULL,ciphertext=?,key_version=?,issued_at=?,expires_at=NULL
            WHERE commerce_id=? AND version=? AND ${ownerCheck}`, encrypted, currentKey.version, issuedAt, id, baseVersion, user).run();
          if (!saved.meta.changes) return go(id);
          return redirect(selectionPath(id));
        } catch { return go(id); }
    }

    const [, id, action] = route!;
    if (!await owned(id)) return error('Comercio no disponible.', 404);
    if (selecting) {
      const row = await sql(`SELECT version,ciphertext,key_version FROM instagram_connection
        WHERE commerce_id=? AND account_id IS NULL AND ciphertext IS NOT NULL AND ${ownerCheck}`, id, user)
        .first<{ version: number; ciphertext: string; key_version: string }>();
      if (!row) return error('La selección de cuenta venció o ya se completó.', 400);
      const oldKey = keys[row.key_version];
      if (!oldKey) return error('La selección de cuenta no está disponible. Inicia un flujo nuevo.', 409);
      const pending = pendingEnvelope(await open(row.ciphertext, oldKey, aad(environment, id, row.version)));
      if (!pending) return error('La selección de cuenta no está disponible. Inicia un flujo nuevo.', 409);
      const eligible = await sql(`SELECT 1 FROM instagram_state WHERE digest=? AND commerce_id=? AND owner_id=? AND session_id=? AND environment=?
        AND consumed_at IS NOT NULL AND version=? AND expires_at>?`, pending.stateDigest, id, user, sessionId, environment, row.version, Date.now()).first();
      if (!eligible || (pending.expiresAt !== null && pending.expiresAt <= Date.now())) return error('La selección de cuenta venció o ya no está disponible.', 400);
      if (request.method === 'GET') return accountSelector(pending.selectionId, id, pending.accounts);
      const selection = await readSelection(request);
      if (!selection || selection.selectionId !== pending.selectionId || !currentKey.key) return error('La selección de cuenta no es válida.', 400);
      const account = pending.accounts.find(candidate => candidate.id === selection.accountId);
      if (!account) return error('La cuenta seleccionada no está asignada a este negocio.', 400);
      if ((await localSession(request, env))?.session.id !== sessionId) return error('La sesión cambió. Inicia un flujo nuevo.', 401);
      const saved = await saveSelected(sql, {
         id, user, sessionId, environment, stateDigest: pending.stateDigest, stateVersion: row.version,
        expectedVersion: row.version, account,
        envelope: { accessToken: pending.accessToken, clientBusinessId: pending.clientBusinessId, loginConfigId: pending.loginConfigId },
        key: currentKey.key, keyVersion: currentKey.version, issuedAt: pending.issuedAt, expiresAt: pending.expiresAt, now: Date.now(),
        expectedCiphertext: row.ciphertext,
      });
      return saved ? go(id, 'connected') : error('La conexión cambió. Inicia un flujo nuevo.', 409);
    }

    if (action === 'start') {
      const current = await sql(`SELECT account_id,ciphertext,expires_at FROM instagram_connection WHERE commerce_id=? AND ${ownerCheck}`, id, user)
        .first<{ account_id: string | null; ciphertext: string | null; expires_at: number | null }>();
      if (current?.account_id && current.ciphertext && (current.expires_at === null || current.expires_at > now)) {
        return error('Desconecta la cuenta actual antes de conectar otra.', 409);
      }
      const adapter = loginProvider(provider);
      if (current?.ciphertext && !current.account_id) {
        const clear = new Request(new URL(`${url.pathname.replace(/\/start$/, '/disconnect')}`, url), { method: 'POST', headers: request.headers });
        const cleared = await handleInstagram(clear, env, adapter, environment);
        if (!cleared.ok) return error('No se pudo reiniciar la selección anterior.', 409);
      }
      return handleInstagram(request, env, adapter, environment);
    }
    if (action === 'disconnect') return handleInstagram(request, env, loginProvider(provider), environment);
    if (action) return error('No disponible.', 404);

    const connected = await sql(`SELECT username,expires_at FROM instagram_connection WHERE commerce_id=? AND account_id IS NOT NULL AND ciphertext IS NOT NULL AND ${ownerCheck}`, id, user)
      .first<{ username: string; expires_at: number | null }>();
    return json({
      connection: connected ? { username: connected.username, ...(connected.expires_at === null ? {} : { expiresAt: connected.expires_at }) } : null,
      intents: [],
    });
  } catch {
    return returning ? go() : error('Instagram no está disponible en este momento.', 503);
  }
}

async function saveSelected(sql: Sql, options: {
  id: string;
  user: string;
  sessionId: string;
  stateDigest: string;
  stateVersion: number;
  environment: string;
  expectedVersion: number;
  account: UnifiedInstagramAccount;
  envelope: StoredEnvelope;
  key: string;
  keyVersion: string;
  issuedAt: number;
  expiresAt: number | null;
  now: number;
  expectedCiphertext?: string;
}): Promise<boolean> {
  const nextVersion = options.expectedVersion + 1;
  if (options.expiresAt !== null && options.expiresAt <= options.now) return false;
  const encrypted = await seal(JSON.stringify(options.envelope), options.key, aad(options.environment, options.id, nextVersion));
  const ciphertextGuard = options.expectedCiphertext === undefined ? '' : ' AND ciphertext=?';
  const binds: (string | number | null)[] = [
    options.account.id, options.account.username, encrypted, options.keyVersion, options.issuedAt, options.expiresAt,
    options.id, options.expectedVersion, options.user,
  ];
  if (options.expectedCiphertext !== undefined) binds.push(options.expectedCiphertext);
  binds.push(options.stateDigest, options.user, options.sessionId, options.environment, options.stateVersion, options.now);
  const result = await sql(`UPDATE instagram_connection SET version=version+1,account_id=?,username=?,ciphertext=?,key_version=?,issued_at=?,expires_at=?
    WHERE commerce_id=? AND version=? AND ${ownerCheck}${ciphertextGuard}
     AND EXISTS(SELECT 1 FROM instagram_state s WHERE s.commerce_id=instagram_connection.commerce_id AND s.digest=? AND s.owner_id=? AND s.session_id=? AND s.environment=?
      AND s.consumed_at IS NOT NULL AND s.version=? AND s.expires_at>?)`, ...binds).run();
  return result.meta.changes > 0;
}
