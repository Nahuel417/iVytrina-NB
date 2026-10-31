import { createRequestHandler, RouterContextProvider } from "react-router";
import { createLocalAuth, isLoopback, mailboxAllowed } from "./auth";
import { handleCommerceRequest, localSession } from "./commerces";

const handleRequest = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const local = import.meta.env.DEV && isLoopback(request);
    if (path === "/api/commerces" || path.startsWith("/api/commerces/") || path.startsWith("/api/admin/applications")) {
      if (!local) return new Response(null, { status: 404 });
      return handleCommerceRequest(request, env);
    }
    if (path === "/commerces" || path.startsWith("/commerces/") || path === "/admin/applications") {
      if (!local) return new Response(null, { status: 404 });
      try {
        const session = await localSession(request, env);
        if (!session) return Response.redirect(new URL("/auth/login", request.url), 303);
        if (path === "/admin/applications" && session.user.role !== "admin") {
          return Response.redirect(new URL("/commerces", request.url), 303);
        }
      } catch { return new Response("Local authentication unavailable", { status: 503, headers: { "Cache-Control": "no-store" } }); }
    }
    if (path === "/api/local-mailbox") {
      if (!local) return new Response(null, { status: 404 });
      if (!mailboxAllowed(request) || request.method !== "GET") return new Response(null, { status: 403 });
      const messages = await env.DB.prepare("SELECT email, kind, url FROM local_mail WHERE created_at > ? ORDER BY created_at DESC LIMIT 100")
        .bind(Date.now() - 60 * 60 * 1000).all();
      return Response.json(messages.results, { headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
    }
    if (path.startsWith("/api/auth/")) {
      if (!local || !env.AUTH_SECRET) return Response.json({ message: "Authentication is only configured for local development. Run pnpm auth:setup." }, { status: 503 });
      try {
        const response = await createLocalAuth(env.DB, env.AUTH_SECRET, new URL(request.url).origin).handler(request);
        response.headers.set("Cache-Control", "no-store");
        response.headers.set("Referrer-Policy", "no-referrer");
        return response;
      } catch {
        return Response.json({ message: "Authentication is unavailable. Check local setup." }, { status: 503, headers: { "Cache-Control": "no-store" } });
      }
    }
    return handleRequest(request, new RouterContextProvider());
  },
} satisfies ExportedHandler<CloudflareEnv>;
