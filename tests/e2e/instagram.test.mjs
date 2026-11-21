import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHarness, password } from './support.mjs';

test('Instagram simulated journey and concurrent confirmation', { timeout: 180000 }, async () => {
  const h = await createHarness({ label: 'instagram', instagram: true, seed: `
    import { readFile } from 'node:fs/promises';
    import { getPlatformProxy } from 'wrangler';
    import { createLocalAuth } from './workers/auth.ts';
    const p = await getPlatformProxy({configPath:'wrangler.jsonc',remoteBindings:false});
    try {
      const db = p.env.DB;
      const secret = (await readFile('.dev.vars','utf8')).match(/AUTH_SECRET=(\\w+)/)[1];
      const auth = createLocalAuth(db,secret,'http://127.0.0.1:5180');
      for (const name of ['owner','other']) {
        const email = name+'@example.test';
        await auth.api.signUpEmail({body:{name,email,password:'${password}'}});
        await db.prepare('UPDATE user SET emailVerified=1 WHERE email=?').bind(email).run();
        await db.prepare("INSERT INTO commerce (id,owner_id,name,whatsapp,status,created_at,write_token) SELECT ?,id,?,'+5491112345678','approved',1,'seed' FROM user WHERE email=?").bind(name === 'owner' ? 'aaa' : 'bbb',name,email).run();
      }
      const sql = await readFile('instagram.sql','utf8');
      await db.batch(sql.split(';').filter(s=>s.trim()).map(s=>db.prepare(s)));
    } finally { await p.dispose(); }
  ` });
  try {
    const context = await h.newContext();
    const page = await h.newPage(context);
    await page.setViewportSize({ width: 390, height: 844 });
    await h.signIn(page, 'owner@example.test', '/commerces/aaa');
    const api = (path, method = 'GET') => context.request.fetch(`${h.origin}${path}`, { method, headers: { Origin: h.origin }, maxRedirects: 0 });
    const base = '/api/commerces/aaa/instagram';
    const expired = new URL((await (await api(`${base}/start`, 'POST')).json()).authorize, h.origin);
    await writeFile(join(h.scratch, 'expire-state.mjs'), `
      import { getPlatformProxy } from 'wrangler';
      const p = await getPlatformProxy({ configPath: 'wrangler.jsonc', remoteBindings: false });
      try {
        const result = await p.env.DB.prepare('UPDATE instagram_state SET expires_at=0 WHERE digest=?').bind(process.argv[2]).run();
        if (result.meta.changes !== 1) throw new Error('Expected one matching OAuth state');
      } finally { await p.dispose(); }
    `);
    const fixture = h.run('expire-state.mjs', createHash('sha256').update(expired.searchParams.get('state')).digest('hex'));
    assert.equal(fixture.status, 0, fixture.stderr);
    const rejected = await api(expired.pathname + expired.search);
    assert.equal(rejected.status(), 303);
    assert.equal(rejected.headers().location, '/commerces/mine?instagram=error');
    assert.equal((await (await api(base)).json()).connection, null);
    for (const path of ['', '/start', '/prepare', '/confirm', '/disconnect']) {
      assert.equal((await api(`/api/commerces/bbb/instagram${path}`, path ? 'POST' : 'GET')).status(), 404);
    }
    const pending = await (await api(`${base}/start`, 'POST')).json();
    const otherContext = await h.newContext();
    const otherPage = await h.newPage(otherContext);
    await h.signIn(otherPage, 'owner@example.test', '/commerces/aaa');
    const wrongSession = await otherContext.request.get(new URL(pending.authorize, h.origin).href, { maxRedirects: 0 });
    assert.match(wrongSession.headers().location, /mine\?instagram=error/);
    await otherContext.close();
    const denied = new URL(pending.authorize, h.origin);
    denied.searchParams.set('error', 'access_denied');
    assert.match((await api(denied.pathname + denied.search)).headers().location, /aaa\?instagram=error/);
    const original = new URL(pending.authorize, h.origin);
    assert.match((await api(original.pathname + original.search)).headers().location, /mine\?instagram=error/);
    await page.getByRole('button', { name: 'Conectar Instagram', exact: true }).click({ timeout: 10000 }).catch(async error => {
      throw new Error(`${page.url()}\n${await page.locator('main').innerText({ timeout: 3000 }).catch(() => '')}`, { cause: error });
    });
    await page.getByText(/Cuenta conectada:/).waitFor();
    await page.getByRole('button', { name: 'Preparar imagen' }).click();
    await page.getByRole('region', { name: 'Vista previa de publicación' }).waitFor();
    const info = await (await api(base)).json();
    assert.equal(info.intents.length, 1);
    assert.equal(info.intents[0].status, 'draft');
    assert.equal(info.intents[0].media_id, null);
    const confirm = `${base}/confirm?intent=${info.intents[0].id}`;
    await Promise.all([page.getByRole('button', { name: 'Confirmar publicación' }).click(), api(confirm, 'POST'), api(confirm, 'POST')]);
    await page.reload();
    await page.getByText('Imagen publicada (simulación).').waitFor();
    const published = await (await api(base)).json();
    assert.equal(published.intents.length, 1);
    assert.ok(published.intents[0].media_id);
    assert.equal((await (await api(confirm, 'POST')).json()).media_id, published.intents[0].media_id);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('button', { name: 'Desconectar' }).click();
    await page.getByText('Sin cuenta conectada.', { exact: true }).waitFor();
    assert.equal((await (await api(base)).json()).connection, null);
  } finally { await h.close(); }
});
