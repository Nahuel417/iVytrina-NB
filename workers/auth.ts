import { betterAuth } from "better-auth";

export type AuthOptions = {
  /** Public sign-up. Disabled outside local development. */
  disableSignUp?: boolean;
  /** HTTPS deployments must use secure, prefixed session cookies. */
  secureCookies?: boolean;
};

export function createLocalAuth(database: D1Database, secret: string, origin: string, options: AuthOptions = {}) {
  const secure = options.secureCookies ?? origin.startsWith("https://");
  return betterAuth({
    database,
    secret,
    baseURL: origin,
    trustedOrigins: [origin],
    logger: { disabled: true },
    user: {
      additionalFields: {
        role: { type: "string", required: false, defaultValue: "user", input: false },
      },
    },
    session: { cookieCache: { enabled: false } },
    emailAndPassword: {
      enabled: true,
      disableSignUp: options.disableSignUp ?? false,
      minPasswordLength: 12,
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      async sendResetPassword({ user, url }) {
        await storeMessage(database, user.email, "reset", url);
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: false,
      async sendVerificationEmail({ user, url }) {
        await storeMessage(database, user.email, "verification", url);
      },
    },
    rateLimit: { enabled: true, window: 60, max: 30 },
    advanced: {
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", ...(secure ? { secure: true } : {}) },
      ...(secure ? { useSecureCookies: true } : {}),
    },
  });
}

async function storeMessage(database: D1Database, email: string, kind: string, url: string) {
  await database.prepare("DELETE FROM local_mail WHERE created_at < ?")
    .bind(Date.now() - 60 * 60 * 1000).run();
  await database.prepare("INSERT INTO local_mail (id, email, kind, url, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), email, kind, url, Date.now()).run();
}

export function isLoopback(request: Request) {
  return new URL(request.url).hostname === "127.0.0.1";
}

export function mailboxAllowed(request: Request) {
  const origin = new URL(request.url).origin;
  return isLoopback(request)
    && request.headers.get("X-Local-Mailbox") === "1"
    && (!request.headers.has("Origin") || request.headers.get("Origin") === origin)
    && !["cross-site", "same-site"].includes(request.headers.get("Sec-Fetch-Site") ?? "");
}
