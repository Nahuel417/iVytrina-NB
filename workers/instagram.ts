import { localSession } from './commerces';
import { open, seal } from './instagram-crypto';
import { mockInstagram, type InstagramProvider } from './instagram-provider';

const minute = 60_000;
const day = 1440 * minute;
const callback = '/api/instagram/callback';
const image = '/instagram-demo.svg';
const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
const redirect = (location: string) => new Response(null, { status: 303, headers: { ...headers, Location: location } });
const error = (message: string, status = 409) => json({ message }, status);
const digest = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), n => n.toString(16).padStart(2, '0')).join('');
type Connection = { version: number; account_id: string; username: string; ciphertext: string; key_version: string; issued_at: number; expires_at: number };
type Intent = { id: string; status: string; media_id: string | null; username: string; image_url: string; updated_at: number };
const visible = 'id,status,media_id,username,image_url,updated_at';
const ownerCheck = 'EXISTS(SELECT 1 FROM commerce WHERE id=commerce_id AND owner_id=?)';
const publishable = "EXISTS(SELECT 1 FROM commerce WHERE id=commerce_id AND status='approved' AND suspended=0)";

export async function handleInstagram(request: Request, env: CloudflareEnv & { INSTAGRAM_KEY_V1?: string; INSTAGRAM_KEY_V2?: string }, providerOverride?: InstagramProvider, environment: 'local' | 'staging' | 'unified-local' = 'local') {
  const url = new URL(request.url);
  const returning = url.pathname === callback;
  const route = /^\/api\/commerces\/([\w-]+)\/instagram(?:\/(start|disconnect|prepare|confirm))?$/.exec(url.pathname);
  if (!returning && !route) return error('No disponible.', 404);
  if (environment === 'staging' && (!providerOverride || ![undefined, 'start', 'disconnect'].includes(route?.[2]))) return error('No disponible.', 404);
  if (environment === 'unified-local' && (!providerOverride || returning || !route || ![undefined, 'start', 'disconnect'].includes(route[2]))) return error('No disponible.', 404);
  const go = (id?: string, result = 'error') => redirect(id ? `/commerces/${id}?instagram=${result}` : `/commerces/mine?instagram=${result}`);
  try {
    const session = await localSession(request, env);
    if (!session || !session.user.emailVerified) return returning ? go() : error('Se requiere una sesión verificada.', session ? 403 : 401);
    const user = session.user.id;
    const sid = session.session.id;
    const db = env.DB;
    const sql = (query: string, ...args: (string | number | null)[]) => db.prepare(query).bind(...args);
    const provider = providerOverride ?? mockInstagram(new URL(callback, url).href);
    const now = Date.now();
    const keys: Record<string, string | undefined> = { v1: env.INSTAGRAM_KEY_V1, v2: env.INSTAGRAM_KEY_V2 };
    const keyVersion = keys.v2 ? 'v2' : 'v1';
    const key = keys[keyVersion];
    const aad = (id: string, version: number) => JSON.stringify([environment, id, version]);
    const owned = (id: string) => sql('SELECT id FROM commerce WHERE id=? AND owner_id=?', id, user).first();

    if (returning) {
      if (request.method !== 'GET') return error('Método no permitido.', 405);
      const state = url.searchParams.get('state');
      if (!state || !/^[\da-f-]{73}$/.test(state)) return go();
      const attempt = await sql(`UPDATE instagram_state SET consumed_at=? WHERE digest=? AND owner_id=? AND session_id=?
        AND environment=? AND consumed_at IS NULL AND expires_at>? AND ${ownerCheck}
        AND version=(SELECT version FROM instagram_connection WHERE instagram_connection.commerce_id=instagram_state.commerce_id)
        RETURNING commerce_id,version`, now, await digest(state), user, sid, environment, now, user).first<{ commerce_id: string; version: number }>();
      if (!attempt) return go();
      const { commerce_id: id, version } = attempt;
      const code = url.searchParams.get('code');
      if (!key || !code || code.length > 2048 || url.searchParams.has('error')) return go(id);
      try {
        const account = await provider.connect(code);
        const encrypted = await seal(account.token, key, aad(id, version + 1));
        if ((await localSession(request, env))?.session.id !== sid) return go();
        const saved = await sql(`UPDATE instagram_connection SET version=version+1,account_id=?,username=?,ciphertext=?,key_version=?,issued_at=?,expires_at=?
          WHERE commerce_id=? AND version=? AND ${ownerCheck}`, account.accountId, account.username, encrypted, keyVersion, now, now + account.expiresIn * 1000, id, version, user).run();
        return go(id, saved.meta.changes ? 'connected' : 'error');
      } catch { return go(id); }
    }

    const [, id, action] = route!;
    if (!await owned(id)) return error('Comercio no disponible.', 404);
    if (request.method !== (action ? 'POST' : 'GET')) return error('Método no permitido.', 405);
    if (action && (request.headers.get('Origin') !== url.origin || request.headers.get('Sec-Fetch-Site') === 'cross-site')) return error('Origen no permitido.', 403);
    const connection = () => sql(`SELECT * FROM instagram_connection WHERE commerce_id=? AND ciphertext IS NOT NULL AND ${ownerCheck}`, id, user).first<Connection>();
    const intent = (intentId: string) => sql(`SELECT ${visible} FROM instagram_intent WHERE commerce_id=? AND id=? AND ${ownerCheck}`, id, intentId, user).first<Intent>();

    if (!action) {
      const connected = await connection();
      if (environment === 'staging') return json({ connection: connected ? { username: connected.username, expiresAt: connected.expires_at } : null, intents: [] });
      const history = await sql(`SELECT ${visible} FROM instagram_intent WHERE commerce_id=? AND ${ownerCheck} AND (status <> 'draft' OR (session_id=? AND version=?)) ORDER BY created_at DESC LIMIT 12`, id, user, sid, connected?.version ?? -1).all<Intent>();
      return json({ connection: connected ? { username: connected.username, expiresAt: connected.expires_at } : null,
        intents: history.results.map(item => ({ ...item, status: item.status === 'dispatching' && now - item.updated_at > 5 * minute ? 'unknown' : item.status })) });
    }
    if (action === 'disconnect') {
      await db.batch([
        sql(`UPDATE instagram_connection SET version=version+1,account_id=NULL,username=NULL,ciphertext=NULL,key_version=NULL,issued_at=NULL,expires_at=NULL WHERE commerce_id=? AND ${ownerCheck}`, id, user),
        sql(`DELETE FROM instagram_state WHERE commerce_id=? AND ${ownerCheck}`, id, user),
        sql(`UPDATE instagram_intent SET status='cancelled',updated_at=? WHERE commerce_id=? AND status IN ('draft','preparing') AND ${ownerCheck}`, now, id, user),
      ]);
      return json({ ok: true });
    }
    if (!key) return error('La integración local no está configurada.', 503);
    if (action === 'start') {
      const state = `${crypto.randomUUID()}-${crypto.randomUUID()}`;
      await db.batch([
        sql('DELETE FROM instagram_state WHERE digest IN (SELECT digest FROM instagram_state WHERE expires_at<=? LIMIT 100)', now),
        sql('INSERT OR IGNORE INTO instagram_connection(commerce_id) SELECT id FROM commerce WHERE id=? AND owner_id=?', id, user),
        sql(`INSERT INTO instagram_state SELECT ?,commerce_id,?,?,?,version,?,NULL FROM instagram_connection WHERE commerce_id=? AND ${ownerCheck}`, await digest(state), user, sid, environment, now + 10 * minute, id, user),
      ]);
      return json({ authorize: provider.authorize(state) });
    }

    const connected = await connection();
    // A crashed preparation cannot dispatch after this transition. Do not
    // expire dispatching rows: Meta might already have accepted the request.
    await sql(`UPDATE instagram_intent SET status='failed',updated_at=? WHERE commerce_id=? AND status='preparing' AND updated_at<=? AND ${ownerCheck}`, now, id, now - 5 * minute, user).run();
    if (action === 'prepare') {
      if (!connected || connected.expires_at <= now) return error('Vuelve a conectar Instagram.');
      const draft = crypto.randomUUID();
      const inserted = await sql(`INSERT INTO instagram_intent(id,commerce_id,owner_id,session_id,version,account_id,username,image_url,status,created_at,updated_at)
        SELECT ?,commerce_id,?,?,version,account_id,username,?,'draft',?,? FROM instagram_connection
        WHERE commerce_id=? AND version=? AND expires_at>? AND ${ownerCheck} AND ${publishable}
        AND NOT EXISTS (SELECT 1 FROM instagram_intent p WHERE p.commerce_id=? AND p.account_id=? AND p.image_url=? AND p.status IN ('preparing','dispatching','unknown'))`, draft, user, sid, image, now, now, id, connected.version, now, user, id, connected.account_id, image).run();
      return inserted.meta.changes ? json(await intent(draft), 201) : error('Hay una operación pendiente o cambió la conexión.');
    }

    const intentId = url.searchParams.get('intent');
    if (!intentId || !/^[a-f\d-]{36}$/.test(intentId)) return error('Confirmación no válida.', 400);
    const previous = await intent(intentId);
    if (!previous) return error('Vista previa no disponible.', 404);
    if (previous.status !== 'draft') return json(previous);
    if (!connected || connected.expires_at <= now) return error('Vuelve a conectar Instagram.');
    const claimed = await sql(`UPDATE OR IGNORE instagram_intent SET status='preparing',confirmed_at=?,updated_at=? WHERE id=? AND commerce_id=?
      AND owner_id=? AND session_id=? AND version=? AND status='draft' AND created_at>? AND ${ownerCheck} AND ${publishable}
      AND EXISTS(SELECT 1 FROM instagram_connection c WHERE c.commerce_id=? AND c.version=? AND c.expires_at>?)`, now, now, intentId, id, user, sid, connected.version, now - 15 * minute, user, id, connected.version, now).run();
    if (!claimed.meta.changes) {
      const latest = await intent(intentId);
      return latest && latest.status !== 'draft' ? json(latest) : error('La vista previa no está vigente o hay una publicación pendiente.');
    }
    const set = (from: string, to: string, media: string | null = null) => sql('UPDATE instagram_intent SET status=?,media_id=?,updated_at=? WHERE id=? AND status=?', to, media, Date.now(), intentId, from).run();
    try {
      const oldKey = keys[connected.key_version];
      if (!oldKey) throw new Error('Missing key');
      let token = await open(connected.ciphertext, oldKey, aad(id, connected.version));
      if (now - connected.issued_at >= day && connected.expires_at - now < 7 * day) {
        const fresh = await provider.refresh(token);
        const encrypted = await seal(fresh.token, key, aad(id, connected.version));
        const refreshed = await sql(`UPDATE instagram_connection SET ciphertext=?,key_version=?,issued_at=?,expires_at=? WHERE commerce_id=? AND version=? AND ciphertext=? AND ${ownerCheck}`, encrypted, keyVersion, now, now + fresh.expiresIn * 1000, id, connected.version, connected.ciphertext, user).run();
        if (!refreshed.meta.changes) throw new Error('Connection changed');
        token = fresh.token;
      }
      const container = await provider.create(token, connected.account_id, new URL(previous.image_url, url).href);
      if (await provider.status(token, container) !== 'FINISHED') throw new Error('Container is not ready');
      if ((await localSession(request, env))?.session.id !== sid) throw new Error('Session changed');
      const dispatch = await sql(`UPDATE instagram_intent SET status='dispatching',container_id=?,updated_at=? WHERE id=? AND status='preparing' AND ${ownerCheck} AND ${publishable}
        AND EXISTS(SELECT 1 FROM instagram_connection c WHERE c.commerce_id=? AND c.version=? AND c.expires_at>?)`, container, Date.now(), intentId, user, id, connected.version, Date.now()).run();
      if (dispatch.meta.changes) {
        try {
          const media = await provider.publish(token, connected.account_id, container);
          if (typeof media !== 'string' || !media.trim()) throw new Error('Missing published media identifier');
          await set('dispatching', 'published', media);
        }
        catch { await set('dispatching', 'unknown'); }
      } else {
        await set('preparing', 'cancelled');
      }
    } catch { await set('preparing', 'failed'); }
    return json(await intent(intentId));
  } catch {
    return returning ? go() : error('Instagram no está disponible en este momento.', 503);
  }
}
