export const STAGING_CALLBACK = 'https://ivytrina-social-staging.banconahuel417.workers.dev/api/instagram/callback';
export type InstagramMode = 'off' | 'demo' | 'connect-only';
export type InstagramBindings = Partial<Record<'APP_ENV' | 'INSTAGRAM_MODE' | 'INSTAGRAM_APP_ID' | 'INSTAGRAM_REDIRECT_URI' | 'INSTAGRAM_APP_SECRET' | 'INSTAGRAM_KEY_V1' | 'INSTAGRAM_KEY_V2' | 'AUTH_SECRET' | 'STAGING_BASIC_USER' | 'STAGING_BASIC_PASS', string>>;

const validKey = (value?: string) => typeof value === 'string' && /^[A-Za-z0-9+/]{43}=$/.test(value);

export function resolveInstagramMode(environment: string, env: InstagramBindings, url: URL): InstagramMode {
  if (environment === 'local' && url.hostname === '127.0.0.1') return env.INSTAGRAM_KEY_V1 || env.INSTAGRAM_KEY_V2 ? 'demo' : 'off';
  if (environment !== 'staging' || env.APP_ENV !== 'staging' || env.INSTAGRAM_MODE !== 'connect-only' ||
      url.origin !== new URL(STAGING_CALLBACK).origin || env.INSTAGRAM_REDIRECT_URI !== STAGING_CALLBACK ||
      !/^\d+$/.test(env.INSTAGRAM_APP_ID ?? '') || !env.INSTAGRAM_APP_SECRET?.trim() ||
      !env.AUTH_SECRET?.trim() || !env.STAGING_BASIC_USER?.trim() || !env.STAGING_BASIC_PASS?.trim() ||
      !validKey(env.INSTAGRAM_KEY_V1) || (env.INSTAGRAM_KEY_V2 !== undefined && !validKey(env.INSTAGRAM_KEY_V2))) return 'off';
  return 'connect-only';
}
