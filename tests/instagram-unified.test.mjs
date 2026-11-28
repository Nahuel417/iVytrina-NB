import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getPlatformProxy } from 'wrangler';

const hooks = registerHooks({ resolve(specifier, context, next) {
  if (context.parentURL?.endsWith('/workers/instagram-unified.ts') || context.parentURL?.endsWith('/workers/instagram.ts')) {
    if (specifier === './commerces') {
      return { shortCircuit: true, url: 'data:text/javascript,export const localSession=async(req)=>({user:{id:"owner",emailVerified:true},session:{id:req.headers.get("x-test-session")||"session"}})' };
    }
    if (specifier === './instagram' || specifier.startsWith('./instagram-')) return next(`${specifier}.ts`, context);
  }
  return next(specifier, context);
} });
const { handleUnifiedInstagram } = await import('../workers/instagram-unified.ts');
hooks.deregister();
const { open } = await import('../workers/instagram-crypto.ts');

const origin = 'http://127.0.0.1';
const base = '/api/commerces/aaa/instagram';
const key = Buffer.alloc(32, 4).toString('base64');
let scratch, proxy, db, env, provider, connectResults, connectCalls;

before(async () => {
  scratch = await mkdtemp(join(tmpdir(), 'instagram-unified-'));
  const configPath = join(scratch, 'wrangler.json');
  await writeFile(configPath, JSON.stringify({ name: 'instagram-unified', compatibility_date: '2026-01-01',
    d1_databases: [{ binding: 'DB', database_name: 'instagram-unified', database_id: '00000000-0000-4000-8000-000000000002' }] }));
  proxy = await getPlatformProxy({ configPath, remoteBindings: false, persist: false });
  db = proxy.env.DB;
  const schema = await readFile(new URL('../migrations/0003_instagram.sql', import.meta.url), 'utf8');
  await db.batch((`CREATE TABLE commerce (id TEXT PRIMARY KEY,owner_id TEXT,status TEXT,suspended INTEGER); INSERT INTO commerce VALUES ('aaa','owner','approved',0);${schema}`)
    .split(';').filter(statement => statement.trim()).map(statement => db.prepare(statement)));
});

after(async () => {
  try { await proxy?.dispose(); }
  finally { if (scratch) await rm(scratch, { recursive: true, force: true }); }
});

beforeEach(async () => {
  await db.batch(['instagram_state', 'instagram_intent', 'instagram_connection'].map(table => db.prepare(`DELETE FROM ${table}`)));
  env = { DB: db, INSTAGRAM_KEY_V1: key, AUTH_SECRET: 'test-only' };
  connectResults = [];
  connectCalls = [];
  provider = {
    authorize(state) { return `https://www.facebook.com/dialog/oauth?state=${encodeURIComponent(state)}`; },
    async connect(code) { connectCalls.push(code); return connectResults.shift(); },
  };
});

const request = (path, method = 'GET', body) => new Request(`${origin}${path}`, {
  method,
  headers: method === 'GET' ? {} : { Origin: origin, 'Content-Type': 'application/x-www-form-urlencoded' },
  body,
});
const call = (path, method = 'GET', body) => handleUnifiedInstagram(request(path, method, body), env, provider);
const start = async () => {
  const response = await call(`${base}/start`, 'POST');
  assert.equal(response.status, 200);
  return new URL((await response.json()).authorize).searchParams.get('state');
};
const callback = (state, code = 'authorization-code') => call(`/api/instagram/callback?${new URLSearchParams({ state, code })}`);
const choose = (selectionId, accountId, path = `${base}/select`) => call(path, 'POST', new URLSearchParams({ selection_id: selectionId, account_id: accountId }).toString());
const connection = () => db.prepare('SELECT * FROM instagram_connection WHERE commerce_id=?').bind('aaa').first();

test('Unified Login requires an explicit account choice and persists only encrypted credentials and metadata', async () => {
  connectResults.push({
    token: 'opaque-business-token', clientBusinessId: 'business-secret-id', loginConfigId: 'config-secret-id', expiresIn: null,
    accounts: [
      { id: 'ig&one', username: 'brand<script>alert(1)</script>' },
      { id: 'ig-two', username: 'second_brand' },
    ],
  });
  const state = await start();
  const response = await callback(state);
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), `${base}/select`);
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(await response.text(), '');
  const selection = await call(response.headers.get('location'));
  assert.equal(selection.status, 200);
  assert.match(selection.headers.get('content-type'), /text\/html/);
  assert.equal(selection.headers.get('cache-control'), 'no-store');
  const html = await selection.text();
  assert.equal(html.includes(state), false);
  assert.equal(html.includes('authorization-code'), false);
  const selectionId = html.match(/name="selection_id" value="([a-f0-9-]+)"/)[1];
  assert.match(html, /type="radio" name="account_id"/);
  assert.match(html, /value="ig&amp;one"/);
  assert.match(html, /brand&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  for (const secret of ['opaque-business-token', 'business-secret-id', 'config-secret-id', 'meta-secret']) {
    assert.equal(html.includes(secret), false);
  }

  const pending = await connection();
  assert.equal(pending.version, 1);
  assert.equal(pending.account_id, null);
  assert.equal(pending.username, null);
  assert.equal(pending.ciphertext.includes('opaque-business-token'), false);
  const stateBefore = await db.prepare('SELECT * FROM instagram_state').first();

  const rejected = await choose(selectionId, 'not-assigned');
  assert.equal(rejected.status, 400);
  assert.deepEqual(await connection(), pending);
  assert.deepEqual(await db.prepare('SELECT * FROM instagram_state').first(), stateBefore);

  const results = await Promise.all([choose(selectionId, 'ig-two'), choose(selectionId, 'ig-two')]);
  assert.equal(results.filter(result => result.status === 303).length, 1);
  const selected = results.find(result => result.status === 303);
  assert.equal(selected.status, 303);
  assert.equal(selected.headers.get('location'), '/commerces/aaa?instagram=connected');
  const saved = await connection();
  assert.equal(saved.version, 2);
  assert.equal(saved.account_id, 'ig-two');
  assert.equal(saved.username, 'second_brand');
  assert.equal(saved.expires_at, null);
  assert.deepEqual(JSON.parse(await open(saved.ciphertext, key, JSON.stringify(['unified-local', 'aaa', 2]))), {
    accessToken: 'opaque-business-token', clientBusinessId: 'business-secret-id', loginConfigId: 'config-secret-id',
  });

  const status = await call(base);
  assert.equal(status.status, 200);
  const visible = await status.json();
  assert.deepEqual(visible.connection, { username: 'second_brand' });
  assert.deepEqual(visible.intents, []);
  assert.equal(JSON.stringify(visible).includes('opaque-business-token'), false);

  const replay = await choose(selectionId, 'ig-two');
  assert.equal(replay.status, 400);
  assert.deepEqual(await connection(), saved);
  assert.deepEqual(connectCalls, ['authorization-code']);
});

test('Unified Login uses version CAS so competing callbacks cannot overwrite the selected flow', async () => {
  const accounts = [{ id: 'ig-one', username: 'one' }];
  connectResults.push({ token: 'first-token', clientBusinessId: 'business', loginConfigId: 'config', accounts, expiresIn: 3600 });
  connectResults.push({ token: 'second-token', clientBusinessId: 'business', loginConfigId: 'config', accounts, expiresIn: 3600 });
  const first = await start();
  const stale = await start();

  const connected = await callback(first);
  assert.equal(connected.status, 303);
  assert.equal(connected.headers.get('location'), '/commerces/aaa?instagram=connected');
  const afterFirst = await connection();
  const staleResult = await callback(stale);
  assert.equal(staleResult.status, 303);
  assert.equal(staleResult.headers.get('location'), '/commerces/mine?instagram=error');
  assert.deepEqual(await connection(), afterFirst);
  assert.deepEqual(connectCalls, ['authorization-code']);

  const unsupported = await call(`${base}/prepare`, 'POST');
  assert.equal(unsupported.status, 404);
  assert.deepEqual(await connection(), afterFirst);
});

test('The clean selector rejects another session, another commerce and expired selections', async () => {
  connectResults.push({ token: 'test-token', clientBusinessId: 'business', loginConfigId: 'config', expiresIn: null,
    accounts: [{ id: 'one', username: 'one' }, { id: 'two', username: 'two' }] });
  const state = await start();
  const clean = (await callback(state)).headers.get('location');
  const selectionId = (await (await call(clean)).text()).match(/name="selection_id" value="([a-f0-9-]+)"/)[1];
  const pending = await connection();
  for (const method of ['GET', 'POST']) {
    const req = request(clean, method, method === 'POST' ? `selection_id=${selectionId}&account_id=one` : undefined);
    req.headers.set('x-test-session', 'different-session');
    assert.equal((await handleUnifiedInstagram(req, env, provider)).status, 400);
  }
  await db.prepare("INSERT OR IGNORE INTO commerce VALUES ('bbb','owner','approved',0)").run();
  assert.equal((await choose(selectionId, 'one', '/api/commerces/bbb/instagram/select')).status, 400);
  assert.deepEqual(await connection(), pending);
  const dirty = await call(`${clean}?code=synthetic&state=synthetic`);
  assert.equal(dirty.status, 303);
  assert.equal(dirty.headers.get('location'), clean);
  await db.prepare('UPDATE instagram_state SET expires_at=0').run();
  assert.equal((await call(clean)).status, 400);
  assert.equal((await choose(selectionId, 'one')).status, 400);
  assert.deepEqual(await connection(), pending);
});

test('Callback errors do not echo raw provider failures or OAuth parameters', async () => {
  const state = await start();
  provider.connect = async () => { throw new Error('secret-provider-error'); };
  const response = await callback(state, 'private-code');
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), '/commerces/aaa?instagram=error');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(await response.text(), '');
  assert.equal((await connection()).ciphertext, null);
});
