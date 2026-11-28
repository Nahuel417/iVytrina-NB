import { createContext } from "react-router";

/**
 * Environment policy shared by the Worker, route loaders and UI.
 *
 * It is derived at request time from the `APP_ENV` variable so that a remote
 * deployment can never inherit local-only tooling from the build. A missing or
 * unknown value resolves to a deny-all policy.
 */
export type AppEnv = "local" | "staging" | "production" | "unset";

export type AppPolicy = {
  env: AppEnv;
  instagramDemo?: boolean;
  instagramConnectOnly?: boolean;
  /** Better Auth endpoints (`/api/auth/*`). */
  auth: boolean;
  /** Commerce APIs and owner pages. */
  commerces: boolean;
  /** Superadmin pages. */
  admin: boolean;
  /** Development-only test mailbox (page and API). */
  mailbox: boolean;
  /** Anonymous commerce request intake. */
  publicIntake: boolean;
  /** Public sign-up. Disabled on non-local environments. */
  registration: boolean;
  /** Temporary HTTP Basic Auth in front of the whole staging site. */
  basicAuth: boolean;
  /** Serve assets through the Worker so the guard cannot be bypassed. */
  assetsThroughWorker: boolean;
};

export const denyPolicy: AppPolicy = {
  env: "unset",
  auth: false,
  commerces: false,
  admin: false,
  mailbox: false,
  publicIntake: false,
  registration: false,
  basicAuth: false,
  assetsThroughWorker: false,
};

/**
 * The context key is registered on the global symbol registry because the
 * Worker entry and the SSR build are separate chunks: a plain module export
 * would create two different keys and every loader would deny access.
 */
const contextKey = Symbol.for("ivytrina.appPolicyContext");
const registry = globalThis as unknown as Record<symbol, unknown>;

const authKey = Symbol.for('ivytrina.pageAuthContext');
export const pageAuthContext = (registry[authKey] ??= createContext<(() => Promise<Response | null>) | null>(null)) as ReturnType<typeof createContext<(() => Promise<Response | null>) | null>>;

export const appPolicyContext = (registry[contextKey] ??= createContext<AppPolicy>(denyPolicy)) as ReturnType<
  typeof createContext<AppPolicy>
>;

/** Reads the policy from a route loader context. Denies when absent. */
export function appPolicy(context: unknown): AppPolicy {
  try {
    const provider = context as { get?: (key: typeof appPolicyContext) => AppPolicy } | undefined;
    return provider?.get?.(appPolicyContext) ?? denyPolicy;
  } catch {
    return denyPolicy;
  }
}
