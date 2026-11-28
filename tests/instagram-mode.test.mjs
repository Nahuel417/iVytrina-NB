import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveInstagramMode, STAGING_CALLBACK } from '../workers/instagram-mode.ts';

const env = {
  APP_ENV: 'staging', INSTAGRAM_MODE: 'connect-only', META_APP_ID: '123456', META_LOGIN_CONFIG_ID: '789',
  INSTAGRAM_REDIRECT_URI: STAGING_CALLBACK, META_APP_SECRET: 'fixture',
  INSTAGRAM_KEY_V1: Buffer.alloc(32, 1).toString('base64'),
  AUTH_SECRET: 'fixture', STAGING_BASIC_USER: 'fixture', STAGING_BASIC_PASS: 'fixture',
};
const staging = new URL(STAGING_CALLBACK);

test('only the canonical HTTPS staging origin can select connect-only', () => {
  assert.equal(resolveInstagramMode('staging', env, staging), 'connect-only');
  for (const url of ['http://'+staging.host, 'https://example.test', `https://${staging.host}:444`]) {
    assert.equal(resolveInstagramMode('staging', env, new URL(url)), 'off');
  }
  assert.equal(resolveInstagramMode('production', { ...env, APP_ENV: 'production' }, staging), 'off');
  assert.equal(resolveInstagramMode('staging', { ...env, APP_ENV: 'production' }, staging), 'off');
  assert.equal(resolveInstagramMode('local', { INSTAGRAM_KEY_V1: env.INSTAGRAM_KEY_V1 }, new URL('http://127.0.0.1')), 'demo');
});

test('staging fails closed on missing and invalid configuration', () => {
  for (const name of Object.keys(env)) assert.equal(resolveInstagramMode('staging', { ...env, [name]: '' }, staging), 'off', name);
  for (const override of [{ META_APP_ID: 'wrong' }, { INSTAGRAM_KEY_V1: 'wrong' },
    { INSTAGRAM_KEY_V2: 'wrong' }, { INSTAGRAM_REDIRECT_URI: STAGING_CALLBACK + '/' }, { INSTAGRAM_MODE: 'demo' }]) {
    assert.equal(resolveInstagramMode('staging', { ...env, ...override }, staging), 'off');
  }
});

test('Unified Login is enabled only on the local loopback with complete Meta and encryption bindings', () => {
  const key = Buffer.alloc(32, 4).toString('base64');
  const unified = {
    META_APP_ID: '123456', META_APP_SECRET: 'meta-secret', META_LOGIN_CONFIG_ID: '7',
    INSTAGRAM_KEY_V1: key, AUTH_SECRET: 'auth-secret',
  };
  assert.equal(resolveInstagramMode('local', unified, new URL('http://127.0.0.1:5173')), 'unified-local');
  for (const name of Object.keys(unified)) {
    assert.equal(resolveInstagramMode('local', { ...unified, [name]: '' }, new URL('http://127.0.0.1:5173')), 'off', name);
  }
  assert.equal(resolveInstagramMode('staging', unified, new URL('http://127.0.0.1:5173')), 'off');
  assert.equal(resolveInstagramMode('local', unified, new URL('http://localhost:5173')), 'off');
  assert.equal(resolveInstagramMode('local', { ...unified, META_LOGIN_CONFIG_ID: '   ' }, new URL('http://127.0.0.1:5173')), 'off');
  assert.equal(resolveInstagramMode('local', { ...unified, META_APP_ID: undefined }, new URL('http://127.0.0.1:5173')), 'off');
  assert.equal(resolveInstagramMode('local', { INSTAGRAM_KEY_V1: key }, new URL('http://127.0.0.1:5173')), 'demo');
});
