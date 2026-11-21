import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getPlatformProxy } from 'wrangler';

// Authentication is exercised with real cookies in the Edge journey.
const hooks = registerHooks({ resolve(specifier, context, next) {
  if (context.parentURL?.endsWith('/workers/instagram.ts')) {
    if (specifier === './commerces') return { shortCircuit: true, url: 'data:text/javascript,export const localSession=async()=>({user:{id:"owner",emailVerified:true},session:{id:"session"}})' };
    if (specifier.startsWith('./instagram-')) return next(`${specifier}.ts`, context);
  }
  return next(specifier, context);
} });
const { handleInstagram } = await import('../workers/instagram.ts');
hooks.deregister();
const { seal, open } = await import('../workers/instagram-crypto.ts');
const day = 86_400_000;
const key = Buffer.alloc(32, 5).toString('base64');
const origin = 'http://127.0.0.1';
const base = '/api/commerces/aaa/instagram';
const aad = JSON.stringify(['local', 'aaa', 1]);
let scratch, proxy, db, provider, calls, env;

before(async () => {
  scratch = await mkdtemp(join(tmpdir(), 'instagram-faults-'));
  const configPath = join(scratch, 'wrangler.json');
  await writeFile(configPath, JSON.stringify({ name: 'instagram-faults', compatibility_date: '2026-01-01',
    d1_databases: [{ binding: 'DB', database_name: 'instagram-faults', database_id: '00000000-0000-4000-8000-000000000001' }] }));
  proxy = await getPlatformProxy({ configPath, remoteBindings: false, persist: false });
  db = proxy.env.DB;
  const schema = await readFile(new URL('../migrations/0003_instagram.sql', import.meta.url), 'utf8');
  await db.batch((`CREATE TABLE commerce (id TEXT PRIMARY KEY,owner_id TEXT,status TEXT,suspended INTEGER); INSERT INTO commerce VALUES ('aaa','owner','approved',0);${schema}`)
    .split(';').filter(s => s.trim()).map(s => db.prepare(s)));
});
after(async () => {
  try { await proxy?.dispose(); }
  finally { if (scratch) await rm(scratch, { recursive: true, force: true }); }
});
beforeEach(async () => {
  await db.batch(['instagram_state','instagram_intent','instagram_connection'].map(table => db.prepare(`DELETE FROM ${table}`)));
  await db.prepare("INSERT INTO instagram_connection VALUES ('aaa',1,'account','demo',?,'v1',?,?)")
    .bind(await seal('old', key, aad), Date.now()-2*day, Date.now()+day).run();
  calls = [];
  env = { DB: db, INSTAGRAM_KEY_V1: key };
  provider = {
    refresh: async token => { calls.push(['refresh', token]); return { token: 'fresh', expiresIn: 60*86400 }; },
    create: async token => { calls.push(['create', token]); return 'container'; },
    status: async () => 'FINISHED',
    publish: async () => { calls.push(['publish']); return 'media'; },
  };
});

const call = async (path = '', method = 'POST') => {
  const r = await handleInstagram(new Request(`${origin}${base}${path}`, { method, headers: { Origin: origin } }), env, provider);
  return { code: r.status, body: await r.json() };
};
const prepare = async () => { const result = await call('/prepare'); assert.equal(result.code, 201); return result.body.id; };
const confirm = id => call(`/confirm?intent=${id}`);
const connection = () => db.prepare('SELECT * FROM instagram_connection').first();
const lookup = async id => (await call('', 'GET')).body.intents.find(item => item.id === id);
const latch = () => { let release; const wait = new Promise(resolve => { release = resolve; }); return { wait, release }; };

test('staging state is scoped, one-use and never permits publication', async () => {
  await db.prepare("INSERT INTO commerce VALUES ('bbb','other','approved',0)").run();
  let exchanges = 0;
  const callback = '/api/instagram/callback';
  provider.authorize = state => `${callback}?code=fake&state=${state}`;
  provider.connect = async () => { exchanges++; return { token: 'staging-only', accountId: 'account', username: 'staging-test', expiresIn: 3600 }; };
  const request = (path, method = 'GET', environment = 'staging') => handleInstagram(new Request(`${origin}${path}`, { method, headers: { Origin: origin } }), env, provider, environment);
  const start = async () => (await (await request(`${base}/start`, 'POST')).json()).authorize;
  assert.equal((await request('/api/commerces/bbb/instagram')).status, 404);
  assert.equal((await request('/api/commerces/bbb/instagram/start', 'POST')).status, 404);
  assert.equal((await request(`${callback}?state=bad`)).headers.get('Location'), '/commerces/mine?instagram=error');
  const expired = await start();
  await db.prepare('UPDATE instagram_state SET expires_at=0').run();
  assert.equal((await request(expired)).headers.get('Location'), '/commerces/mine?instagram=error');
  const attempt = await start();
  assert.equal((await request(attempt, 'GET', 'local')).headers.get('Location'), '/commerces/mine?instagram=error');
  assert.equal(exchanges, 0);
  const result = await request(attempt);
  assert.equal(result.headers.get('Location'), '/commerces/aaa?instagram=connected');
  assert.equal(result.headers.get('Referrer-Policy'), 'no-referrer');
  assert.equal((await request(attempt)).headers.get('Location'), '/commerces/mine?instagram=error');
  assert.equal(exchanges, 1);
  const connected = await connection();
  await assert.rejects(open(connected.ciphertext, key, JSON.stringify(['local', 'aaa', connected.version])));
  assert.equal(await open(connected.ciphertext, key, JSON.stringify(['staging', 'aaa', connected.version])), 'staging-only');
  const body = await (await request(base)).json();
  assert.equal(body.connection.username, 'staging-test');
  assert.deepEqual(body.intents, []);
  for (const action of ['prepare','confirm','dispatch']) assert.equal((await request(`${base}/${action}`, 'POST')).status, 404);
  assert.deepEqual(calls, []);
  assert.equal((await request(`${base}/disconnect`, 'POST')).status, 200);
  assert.equal((await connection()).ciphertext, null);
  await db.prepare("DELETE FROM commerce WHERE id='bbb'").run();
});

test('valid renewal persists a new encrypted token and uses it for dispatch', async () => {
  assert.equal((await confirm(await prepare())).body.status, 'published');
  const saved = await connection();
  assert.equal(saved.version, 1);
  assert.ok(saved.expires_at > Date.now() + 59*day);
  assert.equal(await open(saved.ciphertext, key, aad), 'fresh');
  assert.deepEqual(calls, [['refresh','old'],['create','fresh'],['publish']]);
});

test('expired token never renews or dispatches', async () => {
  const id = await prepare();
  await db.prepare('UPDATE instagram_connection SET expires_at=0').run();
  const before = await connection();
  assert.equal((await confirm(id)).code, 409);
  assert.deepEqual(await connection(), before);
  assert.deepEqual(calls, []);
});

for (const failure of ['revoked', 'provider error', 'missing key', 'wrong key', 'invalid key']) {
  test(`${failure} fails closed without changing the connection or publishing`, async () => {
    const id = await prepare();
    if (failure === 'missing key') delete env.INSTAGRAM_KEY_V1;
    else if (failure === 'wrong key') env.INSTAGRAM_KEY_V1 = Buffer.alloc(32, 6).toString('base64');
    else if (failure === 'invalid key') env.INSTAGRAM_KEY_V1 = 'invalid';
    else provider.refresh = async () => { calls.push(['refresh']); throw new Error(failure); };
    const before = await connection();
    const result = await confirm(id);
    assert.equal(result.code, failure === 'missing key' ? 503 : 200);
    assert.equal((await lookup(id)).status, failure === 'missing key' ? 'draft' : 'failed');
    assert.deepEqual(await connection(), before);
    assert.deepEqual(calls, ['revoked','provider error'].includes(failure) ? [['refresh']] : []);
  });
}

test('disconnect during renewal cancels both pending drafts and work in progress', async () => {
  const id = await prepare();
  const draft = await prepare();
  const entered = latch(), finish = latch();
  const refresh = provider.refresh;
  provider.refresh = async token => { entered.release(); await finish.wait; return refresh(token); };
  const pending = confirm(id);
  await Promise.race([entered.wait, pending.then(() => assert.fail('renewal did not start'))]);
  try { assert.equal((await call('/disconnect')).code, 200); } finally { finish.release(); }
  assert.equal((await pending).body.status, 'cancelled');
  assert.equal((await confirm(draft)).body.status, 'cancelled');
  assert.equal((await connection()).ciphertext, null);
  assert.deepEqual(calls, [['refresh','old']]);
});

test('concurrent confirmations trigger only one renewal and one publish', async () => {
  const id = await prepare(), other = await prepare();
  const entered = latch(), finish = latch();
  const refresh = provider.refresh;
  provider.refresh = async token => { entered.release(); await finish.wait; return refresh(token); };
  const pending = confirm(id);
  await Promise.race([entered.wait, pending.then(() => assert.fail('renewal did not start'))]);
  try {
    assert.equal((await confirm(id)).body.status, 'preparing');
    assert.equal((await confirm(other)).code, 409);
  } finally { finish.release(); }
  assert.equal((await pending).body.media_id, 'media');
  assert.equal((await confirm(id)).body.media_id, 'media');
  assert.deepEqual(calls, [['refresh','old'],['create','fresh'],['publish']]);
});

for (const outcome of ['timeout', 'unreadable', 'ambiguous', 'write failure', 'disconnect after dispatch']) {
  test(`${outcome} preserves the dispatch without resending`, async () => {
    const id = await prepare(), draft = await prepare();
    const entered = latch(), finish = latch();
    if (outcome === 'write failure') await db.prepare(`CREATE TRIGGER fail_result BEFORE UPDATE OF status ON instagram_intent
      WHEN OLD.status='dispatching' BEGIN SELECT RAISE(ABORT, 'simulated persistence outage'); END`).run();
    provider.publish = async () => {
      calls.push(['publish']); entered.release(); await finish.wait;
      if (outcome === 'timeout') throw new DOMException('simulated timeout', 'TimeoutError');
      if (outcome === 'unreadable') return JSON.parse('<html>');
      return outcome === 'ambiguous' ? '' : 'media';
    };
    const pending = confirm(id);
    await Promise.race([entered.wait, pending.then(() => assert.fail('dispatch did not start'))]);
    try {
      assert.equal((await lookup(id)).status, 'dispatching');
      assert.equal((await confirm(id)).body.status, 'dispatching');
      await call('/disconnect');
      assert.equal((await confirm(draft)).body.status, 'cancelled');
      assert.equal((await connection()).ciphertext, null);
    } finally { finish.release(); }
    await pending;
    if (outcome === 'write failure') {
      await db.prepare('DROP TRIGGER fail_result').run();
      await db.prepare('UPDATE instagram_intent SET updated_at=0 WHERE id=?').bind(id).run();
    }
    const expected = outcome === 'disconnect after dispatch' ? 'published' : 'unknown';
    const persisted = await db.prepare('SELECT status,container_id,media_id FROM instagram_intent WHERE id=?').bind(id).first();
    assert.equal(persisted.container_id, 'container');
    assert.equal(persisted.status, outcome === 'write failure' ? 'dispatching' : expected);
    assert.equal(persisted.media_id, expected === 'published' ? 'media' : null);
    assert.equal((await lookup(id)).status, expected);
    assert.equal((await lookup(id)).status, expected);
    await confirm(id);
    assert.deepEqual(calls, [['refresh','old'],['create','fresh'],['publish']]);
  });
}
