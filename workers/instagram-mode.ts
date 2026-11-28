export const STAGING_CALLBACK = 'https://ivytrina-social-staging.banconahuel417.workers.dev/api/instagram/callback';
export type InstagramMode = 'off' | 'demo' | 'connect-only' | 'unified-local';
export type InstagramBindings = Partial<Record<'APP_ENV' | 'INSTAGRAM_MODE' | 'INSTAGRAM_REDIRECT_URI' | 'INSTAGRAM_KEY_V1' | 'INSTAGRAM_KEY_V2' | 'AUTH_SECRET' | 'STAGING_BASIC_USER' | 'STAGING_BASIC_PASS' | 'META_APP_ID' | 'META_APP_SECRET' | 'META_LOGIN_CONFIG_ID', string>>;

const validKey = (value?: string) => typeof value === 'string' && /^[A-Za-z0-9+/]{43}=$/.test(value);

export function resolveInstagramMode(environment: string, env: InstagramBindings, url: URL): InstagramMode {
  if (environment === 'local' && url.hostname === '127.0.0.1') {
    const unifiedConfigured = [env.META_APP_ID, env.META_APP_SECRET, env.META_LOGIN_CONFIG_ID].some(value => value !== undefined);
    if (unifiedConfigured) {
      const key = env.INSTAGRAM_KEY_V2 ?? env.INSTAGRAM_KEY_V1;
      if (/^\d+$/.test(env.META_APP_ID ?? '') && !!env.META_APP_SECRET?.trim() &&
          /^[0-9]+$/.test(env.META_LOGIN_CONFIG_ID ?? '') && !!env.AUTH_SECRET?.trim() &&
          validKey(key) && (env.INSTAGRAM_KEY_V1 === undefined || validKey(env.INSTAGRAM_KEY_V1)) &&
          (env.INSTAGRAM_KEY_V2 === undefined || validKey(env.INSTAGRAM_KEY_V2))) return 'unified-local';
      return 'off';
    }
    return env.INSTAGRAM_KEY_V1 || env.INSTAGRAM_KEY_V2 ? 'demo' : 'off';
  }
  if (environment !== 'staging' || env.APP_ENV !== 'staging' || env.INSTAGRAM_MODE !== 'connect-only' ||
      url.origin !== new URL(STAGING_CALLBACK).origin || env.INSTAGRAM_REDIRECT_URI !== STAGING_CALLBACK ||
      !/^[0-9]+$/.test(env.META_APP_ID ?? '') || !/^[0-9]+$/.test(env.META_LOGIN_CONFIG_ID ?? '') || !env.META_APP_SECRET?.trim() ||
      !env.AUTH_SECRET?.trim() || !env.STAGING_BASIC_USER?.trim() || !env.STAGING_BASIC_PASS?.trim() ||
      !validKey(env.INSTAGRAM_KEY_V1) || (env.INSTAGRAM_KEY_V2 !== undefined && !validKey(env.INSTAGRAM_KEY_V2))) return 'off';
  return 'connect-only';
}
