import { denyPolicy, type AppEnv, type AppPolicy } from "../app/lib/app-policy";

type EnvLike = { APP_ENV?: unknown };

function declaredEnv(env: unknown): AppEnv {
  const raw = (env as EnvLike | undefined)?.APP_ENV;
  return raw === "local" || raw === "staging" || raw === "production" ? raw : "unset";
}

/**
 * Resolves the request policy.
 *
 * - Local tooling requires an explicit `APP_ENV=local` (or the Vite dev server
 *   fallback) AND a loopback hostname, so a remote deployment that accidentally
 *   carries `APP_ENV=local` still gets a deny-all policy.
 * - Staging enables auth, commerce and admin over HTTPS and is protected by
 *   HTTP Basic Auth; registration and the test mailbox stay disabled.
 * - Production remains unconfigured and denies every private capability.
 */
export function resolveAppPolicy(env: unknown, hostname: string, devBuild: boolean): AppPolicy {
  const declared = declaredEnv(env);
  const loopback = hostname === "127.0.0.1";

  if ((declared === "local" || (declared === "unset" && devBuild)) && loopback) {
    return {
      env: "local",
      auth: true,
      commerces: true,
      admin: true,
      mailbox: true,
      publicIntake: true,
      registration: true,
      basicAuth: false,
      assetsThroughWorker: false,
    };
  }

  if (declared === "staging") {
    return {
      env: "staging",
      auth: true,
      commerces: true,
      admin: true,
      mailbox: false,
      publicIntake: true,
      registration: false,
      basicAuth: true,
      assetsThroughWorker: true,
    };
  }

  return declared === "production" ? { ...denyPolicy, env: "production" } : { ...denyPolicy };
}
