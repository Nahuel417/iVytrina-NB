import type { ReactNode } from "react";
import {
  isRouteErrorResponse,
  Link,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";
import type { Route } from "./+types/root";
import { appPolicy, pageAuthContext } from "./lib/app-policy";
import "./app.css";

export const middleware: Route.MiddlewareFunction[] = [async ({ context }, next) => {
  const guard = context.get(pageAuthContext);
  const denied = guard ? await guard() : null;
  if (denied) throw denied;
  return next();
}];

export function loader({ context }: Route.LoaderArgs) {
  return { mailbox: appPolicy(context).mailbox };
}

export function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#EEF0F2" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 px-6 py-16">
      <p className="text-sm font-medium text-primary">iVytrina</p>
      <h1 className="text-3xl font-semibold tracking-tight">
        {notFound ? "Página no encontrada" : "Algo salió mal"}
      </h1>
      <p className="text-muted-foreground">
        {notFound ? "Esta página no existe." : "Inténtalo de nuevo más tarde."}
      </p>
      <Link className="text-sm font-medium text-primary underline-offset-4 hover:underline" to="/">
        Volver al inicio
      </Link>
    </main>
  );
}
