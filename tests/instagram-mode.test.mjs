import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveInstagramMode, STAGING_CALLBACK } from '../workers/instagram-mode.ts';

const env = {
  APP_ENV: 'staging', INSTAGRAM_MODE: 'connect-only', INSTAGRAM_APP_ID: '123456',
  INSTAGRAM_REDIRECT_URI: STAGING_CALLBACK, INSTAGRAM_APP_SECRET: 'fixture',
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
  assert.equal(resolveInstagramMode('local', env, new URL('http://127.0.0.1')), 'demo');
});

test('staging fails closed on missing and invalid configuration', () => {
  for (const name of Object.keys(env)) assert.equal(resolveInstagramMode('staging', { ...env, [name]: '' }, staging), 'off', name);
  for (const override of [{ INSTAGRAM_APP_ID: 'wrong' }, { INSTAGRAM_KEY_V1: 'wrong' },
    { INSTAGRAM_KEY_V2: 'wrong' }, { INSTAGRAM_REDIRECT_URI: STAGING_CALLBACK + '/' }, { INSTAGRAM_MODE: 'demo' }]) {
    assert.equal(resolveInstagramMode('staging', { ...env, ...override }, staging), 'off');
  }
});
