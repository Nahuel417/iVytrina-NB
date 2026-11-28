import { createRequestHandler, RouterContextProvider } from "react-router";
import { appPolicyContext, pageAuthContext } from "../app/lib/app-policy";
import { createLocalAuth, mailboxAllowed } from "./auth";
import { checkStagingBasicAuth } from "./basic-auth";
import { handleCommerceRequest, localSession } from "./commerces";
import { resolveAppPolicy } from "./env-policy";
import { isSuperadmin } from "../app/lib/roles";
import { handleInstagram } from "./instagram";
import { resolveInstagramMode, type InstagramBindings } from "./instagram-mode";
import { createUnifiedInstagramProvider } from "./instagram-provider";
import { handleUnifiedInstagram } from "./instagram-unified";

const handleRequest = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

type AssetsBinding = { fetch(request: Request): Promise<Response> };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const policy = resolveAppPolicy(env, url.hostname, import.meta.env.DEV);
    const instagramEnv: typeof env & InstagramBindings = env;
    const mode = resolveInstagramMode(policy.env, instagramEnv, url);
    policy.instagramDemo = mode === 'demo';
    policy.instagramConnectOnly = mode === 'connect-only' || mode === 'unified-local';

    // Temporary staging protection. It runs before SSR, assets and every API
    // so no route can bypass it, and it fails closed when unconfigured.
    const blocked = await checkStagingBasicAuth(request, env, policy);
    if (blocked) return blocked;

    // The Basic credentials were consumed by the guard. They must not travel
    // to assets, SSR or the application APIs; Better Auth reads cookies, not
    // this header, so nothing downstream needs it.
    let downstream = request;
    if (policy.basicAuth) {
      const headers = new Headers(request.headers);
      headers.delete("Authorization");
      downstream = new Request(request, { headers }) as unknown as typeof request;
    }

    // With assets.run_worker_first the Worker also receives static files.
    // They are served only after the guard above.
    const assets = (env as unknown as { ASSETS?: AssetsBinding }).ASSETS;
    if (
      policy.assetsThroughWorker &&
      assets &&
      !path.startsWith("/api/") &&
      (request.method === "GET" || request.method === "HEAD")
    ) {
      const asset = await assets.fetch(downstream);
      if (asset.status !== 404) return asset;
    }

    if (path === "/api/instagram/callback" || /^\/api\/commerces\/[^/]+\/instagram(?:\/|$)/.test(path)) {
      if (mode === 'off') return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
      if (mode === 'unified-local' || mode === 'connect-only') {
        const provider = createUnifiedInstagramProvider({
          appId: instagramEnv.META_APP_ID!, appSecret: instagramEnv.META_APP_SECRET!,
          loginConfigId: instagramEnv.META_LOGIN_CONFIG_ID!, callbackUrl: mode === 'connect-only' ? instagramEnv.INSTAGRAM_REDIRECT_URI! : new URL('/api/instagram/callback', request.url).href,
        });
        return handleUnifiedInstagram(downstream, instagramEnv, provider, mode === 'connect-only' ? 'staging' : 'unified-local');
      }
      return handleInstagram(downstream, instagramEnv);
    }
    if (path === "/api/commerce-requests") {
      if (!policy.publicIntake) return new Response(null, { status: 404 });
      return handleCommerceRequest(downstream, env);
    }
    if (path.startsWith("/api/admin/") || path === "/api/commerces" || path.startsWith("/api/commerces/")) {
      if (!policy.commerces) return new Response(null, { status: 404 });
      return handleCommerceRequest(downstream, env);
    }
    // Route redirects must pass through React Router's Single Fetch encoder.
    const navigationPath = path.replace(/\.data$/, '').replace(/\/_$/, '') || '/';
    const superadminPage = navigationPath === "/admin/applications" || navigationPath === "/admin/requests" || navigationPath.startsWith("/admin/requests/");
    const privateCommerce = navigationPath === "/commerces/mine" || (navigationPath.startsWith("/commerces/") && navigationPath !== "/commerces/new");
    const pageGuard = async (): Promise<Response | null> => {
    if (superadminPage || privateCommerce) {
      if (!(superadminPage ? policy.admin : policy.commerces)) return new Response(null, { status: 404 });
      try {
        const session = await localSession(downstream, env);
        if (!session) {
          const login = new URL("/auth/login", request.url);
          const query = new URLSearchParams(url.search);
          query.delete('_routes');
          query.delete('_index');
          login.searchParams.set("next", navigationPath + (query.size ? `?${query}` : ''));
          return Response.redirect(login, 303);
        }
        if (superadminPage && !isSuperadmin(session.user.role)) {
          return Response.redirect(new URL("/commerces/mine", request.url), 303);
        }
      } catch { return new Response("Autenticación no disponible", { status: 503, headers: { "Cache-Control": "no-store" } }); }
    }
    return null;
    };
    if (path === "/api/local-mailbox") {
      if (!policy.mailbox) return new Response(null, { status: 404 });
      if (!mailboxAllowed(downstream) || request.method !== "GET") return new Response(null, { status: 403 });
      const messages = await env.DB.prepare("SELECT email, kind, url FROM local_mail WHERE created_at > ? ORDER BY created_at DESC LIMIT 100")
        .bind(Date.now() - 60 * 60 * 1000).all();
      return Response.json(messages.results, { headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
    }
    if (path.startsWith("/api/auth/")) {
      if (!policy.auth || !env.AUTH_SECRET) {
        return Response.json({ message: "La autenticación no está disponible en este entorno." }, { status: 503 });
      }
      try {
        const response = await createLocalAuth(env.DB, env.AUTH_SECRET, new URL(request.url).origin, {
          disableSignUp: !policy.registration,
        }).handler(downstream);
        response.headers.set("Cache-Control", "no-store");
        response.headers.set("Referrer-Policy", "no-referrer");
        return response;
      } catch {
        // No message, stack or credential detail: environment-level logs are
        // enough to detect the failure without persisting sensitive data.
        console.error("auth_handler_failed");
        return Response.json({ message: "La autenticación no está disponible. Revisa la configuración del entorno." }, { status: 503, headers: { "Cache-Control": "no-store" } });
      }
    }
    const context = new RouterContextProvider();
    context.set(appPolicyContext, policy);
    context.set(pageAuthContext, pageGuard);
    return handleRequest(downstream, context);
  },
} satisfies ExportedHandler<CloudflareEnv>;
