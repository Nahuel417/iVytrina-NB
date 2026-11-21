import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHarness, password } from './support.mjs';

const seed = `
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
  `;

test('Staging connect-only journey with isolated OAuth responses', { timeout: 180000 }, async () => {
  const credentials = { username: 'fixture', password: 'basic-fixture', send: 'always' };
  const h = await createHarness({ label: 'instagram-staging', instagram: true, seed, httpCredentials: credentials,
    async configure({ scratch, origin }) {
      const callback = `${origin}/api/instagram/callback`;
      await appendFile(join(scratch, '.dev.vars'), `\nAPP_ENV=staging\nINSTAGRAM_MODE=connect-only\nINSTAGRAM_APP_ID=12345\nINSTAGRAM_APP_SECRET=oauth-fixture\nINSTAGRAM_REDIRECT_URI=${callback}\nSTAGING_BASIC_USER=fixture\nSTAGING_BASIC_PASS=basic-fixture\n`);
      const mode = join(scratch, 'workers/instagram-mode.ts');
      await writeFile(mode, (await readFile(mode, 'utf8')).replace(/https:\/\/[^']+\/api\/instagram\/callback/, callback));
      // Replace transport only in the disposable copy. Unexpected server-side
      // requests fail rather than escaping to the network.
      const provider = join(scratch, 'workers/instagram-provider.ts');
      const source = await readFile(provider, 'utf8');
      assert.ok(source.includes('options.fetchImpl ?? fetch'));
      await writeFile(provider, source.replace('options.fetchImpl ?? fetch', `async (input: string) => {
        const path = new URL(input).pathname;
        if (path === '/oauth/access_token') return Response.json({ access_token: 'short-fixture', permissions: 'instagram_business_basic,instagram_business_content_publish' });
        if (path === '/access_token') return Response.json({ access_token: 'long-fixture', expires_in: 3600 });
        if (path === '/v27.0/me') return Response.json({ user_id: '123', username: 'staging_fixture' });
        throw new Error('Unexpected outbound request');
      }`));
    },
  });
  try {
    const base = `${h.origin}/api/commerces/aaa/instagram`;
    assert.equal((await fetch(`${base}`)).status, 401);
    assert.equal((await fetch(`${h.origin}/api/instagram/callback`)).status, 401);
    const context = await h.newContext({ httpCredentials: credentials });
    assert.equal((await context.request.get(base)).status(), 401); // Basic alone is insufficient.
    const page = await h.newPage(context);
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin === h.origin) return route.continue();
      if (url.origin !== 'https://www.instagram.com' || url.pathname !== '/oauth/authorize') return route.abort();
      const callback = new URL(url.searchParams.get('redirect_uri'));
      assert.equal(callback.origin, h.origin);
      callback.searchParams.set('state', url.searchParams.get('state'));
      callback.searchParams.set('code', 'fixture');
      return route.fulfill({ status: 302, headers: { location: callback.href } });
    });
    await h.signIn(page, 'owner@example.test', '/commerces/aaa');
    await page.getByRole('button', { name: 'Conectar Instagram', exact: true }).click();
    await page.getByText('Cuenta conectada: @staging_fixture').waitFor();
    await page.getByRole('button', { name: 'Actualizar estado' }).click();
    assert.equal((await (await context.request.get(base)).json()).connection.username, 'staging_fixture');
    assert.equal(await page.getByRole('button', { name: /preparar|confirmar publicación/i }).count(), 0);
    for (const action of ['prepare', 'confirm', 'dispatch']) {
      assert.equal((await context.request.post(`${base}/${action}`, { headers: { Origin: h.origin } })).status(), 404);
    }
    await page.getByRole('button', { name: 'Desconectar' }).click();
    await page.getByText('Sin cuenta conectada.', { exact: true }).waitFor();
    assert.equal((await (await context.request.get(base)).json()).connection, null);
  } finally { await h.close(); }
});

test('Instagram simulated journey and concurrent confirmation', { timeout: 180000 }, async () => {
  const h = await createHarness({ label: 'instagram', instagram: true, seed });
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
