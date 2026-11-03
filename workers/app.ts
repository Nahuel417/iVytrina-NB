import { createRequestHandler, RouterContextProvider } from "react-router";
import { createLocalAuth, isLoopback, mailboxAllowed } from "./auth";
import { handleCommerceRequest, localSession } from "./commerces";
import { isSuperadmin } from "../app/lib/roles";

const handleRequest = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const local = import.meta.env.DEV && isLoopback(request);
    if (path === "/api/commerce-requests" || path.startsWith("/api/admin/") || path === "/api/commerces" || path.startsWith("/api/commerces/")) {
      if (!local) return new Response(null, { status: 404 });
      return handleCommerceRequest(request, env);
    }
    const superadminPage = path === "/admin/applications" || path === "/admin/requests" || path.startsWith("/admin/requests/");
    const privateCommerce = path === "/commerces/mine" || (path.startsWith("/commerces/") && path !== "/commerces/new");
    if (superadminPage || privateCommerce) {
      if (!local) return new Response(null, { status: 404 });
      try {
        const session = await localSession(request, env);
        if (!session) {
          const login = new URL("/auth/login", request.url);
          login.searchParams.set("next", path + url.search);
          return Response.redirect(login, 303);
        }
        if (superadminPage && !isSuperadmin(session.user.role)) {
          return Response.redirect(new URL("/commerces/mine", request.url), 303);
        }
      } catch { return new Response("Autenticación local no disponible", { status: 503, headers: { "Cache-Control": "no-store" } }); }
    }
    if (path === "/api/local-mailbox") {
      if (!local) return new Response(null, { status: 404 });
      if (!mailboxAllowed(request) || request.method !== "GET") return new Response(null, { status: 403 });
      const messages = await env.DB.prepare("SELECT email, kind, url FROM local_mail WHERE created_at > ? ORDER BY created_at DESC LIMIT 100")
        .bind(Date.now() - 60 * 60 * 1000).all();
      return Response.json(messages.results, { headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
    }
    if (path.startsWith("/api/auth/")) {
      if (!local || !env.AUTH_SECRET) return Response.json({ message: "La autenticación solo está configurada para desarrollo local. Ejecuta pnpm auth:setup." }, { status: 503 });
      try {
        const response = await createLocalAuth(env.DB, env.AUTH_SECRET, new URL(request.url).origin).handler(request);
        response.headers.set("Cache-Control", "no-store");
        response.headers.set("Referrer-Policy", "no-referrer");
        return response;
      } catch {
        return Response.json({ message: "La autenticación no está disponible. Revisa la configuración local." }, { status: 503, headers: { "Cache-Control": "no-store" } });
      }
    }
    return handleRequest(request, new RouterContextProvider());
  },
} satisfies ExportedHandler<CloudflareEnv>;
