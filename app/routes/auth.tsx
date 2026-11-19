import { useEffect, useState } from "react";
import { Link, useLoaderData, useLocation } from "react-router";
import {
  InboxIcon,
  KeyRoundIcon,
  LogInIcon,
  LogOutIcon,
  SendIcon,
  ShieldCheckIcon,
  StoreIcon,
  UserPlusIcon,
  UserRoundIcon,
} from "lucide-react";
import { AppShell } from "~/components/app-shell";
import { InlineAlert } from "~/components/inline-alert";
import { MotionIcon } from "~/components/motion-icon";
import { SubmitButton } from "~/components/submit-button";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import { Skeleton } from "~/components/ui/skeleton";
import { isSuperadmin, roleLabel } from "~/lib/roles";
import { appPolicy } from "~/lib/app-policy";
import type { Route } from "./+types/auth";

export function loader({ context, params }: Route.LoaderArgs) {
  const policy = appPolicy(context);
  if (!policy.auth || (params.mode === "register" && !policy.registration)) {
    throw new Response("No encontrado", { status: 404 });
  }
  return { registration: policy.registration, mailbox: policy.mailbox };
}

export const headers = () => ({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
export const meta = () => [
  { title: "Cuenta | iVytrina" },
  { name: "referrer", content: "no-referrer" },
];

type Session = { user: { name: string; email: string; role: string } } | null;
type Notice = { text: string; tone: "info" | "success" | "error" };

const modes = {
  register: {
    title: "Crear una cuenta",
    description: "Confirma tu correo en el buzón local antes de iniciar sesión.",
    icon: UserPlusIcon,
    motion: "create" as const,
    pendingLabel: "Creando cuenta…",
  },
  login: {
    title: "Iniciar sesión",
    description: "Usa tu cuenta local para gestionar tus comercios.",
    icon: LogInIcon,
    motion: "navigate" as const,
    pendingLabel: "Iniciando sesión…",
  },
  forgot: {
    title: "Recuperar contraseña",
    description: "Dejaremos un enlace de recuperación en el buzón de prueba local.",
    icon: SendIcon,
    motion: "navigate" as const,
    pendingLabel: "Enviando…",
  },
  reset: {
    title: "Establecer una nueva contraseña",
    description: "Elige una contraseña nueva de al menos 12 caracteres.",
    icon: KeyRoundIcon,
    motion: "save" as const,
    pendingLabel: "Actualizando…",
  },
};

export default function LocalAccount() {
  const { registration, mailbox } = useLoaderData<typeof loader>();
  const location = useLocation();
  const mode = (
    location.pathname.endsWith("/register")
      ? "register"
      : location.pathname.endsWith("/forgot")
        ? "forgot"
        : location.pathname.endsWith("/reset")
          ? "reset"
          : "login"
  ) as keyof typeof modes;
  const config = modes[mode];
  const [session, setSession] = useState<Session>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/auth/get-session")
      .then(async (response) => {
        if (!response.ok) return null;
        const data = (await response.json()) as Session;
        return data?.user ? data : null;
      })
      .then(setSession)
      .catch(() => setSession(null))
      .finally(() => setSessionLoaded(true));
  }, []);

  async function call(path: string, body: Record<string, string>) {
    const response = await fetch(`/api/auth/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      if (response.status === 429)
        throw new Error("Demasiados intentos. Espera un minuto y vuelve a intentarlo.");
      if (response.status === 403)
        throw new Error("Confirma tu correo en el buzón local antes de iniciar sesión.");
      throw new Error(
        "No se pudo completar la solicitud. Revisa tus datos y la configuración local, y vuelve a intentarlo.",
      );
    }
    return response.json();
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setNotice(null);
    try {
      const email = String(data.get("email") ?? "");
      const password = String(data.get("password") ?? "");
      if (mode === "register") {
        await call("sign-up/email", { name: String(data.get("name")), email, password });
        setNotice({
          text: "Registro recibido. Revisa el buzón local para confirmar tu correo antes de iniciar sesión.",
          tone: "success",
        });
      } else if (mode === "forgot") {
        await call("request-password-reset", {
          email,
          redirectTo: `${window.location.origin}/auth/reset`,
        });
        setNotice({
          text: "Si la cuenta existe, el enlace de recuperación está disponible en el buzón local.",
          tone: "info",
        });
      } else if (mode === "reset") {
        const token = new URLSearchParams(window.location.search).get("token");
        if (!token) throw new Error("Este enlace de recuperación falta o no es válido. Solicita uno nuevo.");
        await call("reset-password", { token, newPassword: password });
        window.history.replaceState(null, "", "/auth/reset");
        setNotice({ text: "Contraseña actualizada. Inicia sesión con tu nueva contraseña.", tone: "success" });
      } else {
        await call("sign-in/email", { email, password });
        const response = await fetch("/api/auth/get-session");
        const payload = response.ok ? ((await response.json()) as Session) : null;
        setSession(payload?.user ? payload : null);
        const next = new URLSearchParams(window.location.search).get("next");
        if (next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\")) {
          window.location.assign(next);
          return;
        }
        setNotice({ text: "Iniciaste sesión.", tone: "success" });
      }
      form.reset();
    } catch (error) {
      setNotice({
        text: error instanceof Error ? error.message : "Vuelve a intentarlo más tarde.",
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setNotice(null);
    try {
      await call("sign-out", {});
      setSession(null);
      setNotice({ text: "Cerraste sesión.", tone: "success" });
    } catch {
      setNotice({ text: "No se pudo cerrar sesión. Inténtalo de nuevo.", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell width="narrow" center backTo="/" backLabel="Inicio">
      <Card>
        <CardHeader>
          <CardTitle>
            <h1 className="text-2xl font-semibold tracking-tight">{config.title}</h1>
          </CardTitle>
          <CardDescription>{config.description}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            Solo desarrollo local. No se envían correos reales. El inicio de sesión con Google
            todavía no está configurado.
          </p>

          {!sessionLoaded ? (
            <div className="flex flex-col gap-3" aria-busy="true" aria-label="Cargando cuenta">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-32" />
              <span className="sr-only">Cargando cuenta…</span>
            </div>
          ) : session ? (
            <section aria-label="Sesión actual" className="flex flex-col gap-4">
              <div className="flex items-center gap-3 rounded-lg border bg-muted/40 p-3">
                <span className="flex size-10 items-center justify-center rounded-full bg-accent text-accent-foreground">
                  <UserRoundIcon aria-hidden="true" className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{session.user.name}</p>
                  <p className="truncate text-sm text-muted-foreground">{session.user.email}</p>
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                Rol:{" "}
                <span className="font-medium text-foreground">
                  {roleLabel(session.user.role)}
                </span>
              </p>
              <div className="flex flex-wrap gap-2">
                <Button asChild className="group">
                  <Link to="/commerces/mine">
                    <MotionIcon icon={StoreIcon} motion="navigate" data-icon="inline-start" />
                    Mis comercios
                  </Link>
                </Button>
                {isSuperadmin(session.user.role) ? (
                  <Button asChild variant="outline" className="group">
                    <Link to="/admin/requests">
                      <MotionIcon icon={ShieldCheckIcon} motion="navigate" data-icon="inline-start" />
                      Revisar solicitudes
                    </Link>
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  className="group"
                  disabled={busy}
                  onClick={() => void signOut()}
                >
                  <MotionIcon icon={LogOutIcon} motion="logout" data-icon="inline-start" />
                  Cerrar sesión
                </Button>
              </div>
            </section>
          ) : (
            <form key={mode} onSubmit={submit} className="flex flex-col gap-4">
              <FieldGroup>
                {mode === "register" ? (
                  <Field>
                    <FieldLabel htmlFor="auth-name">Nombre</FieldLabel>
                    <Input id="auth-name" name="name" autoComplete="name" required maxLength={100} />
                  </Field>
                ) : null}
                {mode !== "reset" ? (
                  <Field>
                    <FieldLabel htmlFor="auth-email">Correo electrónico</FieldLabel>
                    <Input
                      id="auth-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                    />
                  </Field>
                ) : null}
                {mode !== "forgot" ? (
                  <Field>
                    <FieldLabel htmlFor="auth-password">Contraseña</FieldLabel>
                    <Input
                      id="auth-password"
                      name="password"
                      type="password"
                      minLength={12}
                      maxLength={128}
                      autoComplete={mode === "login" ? "current-password" : "new-password"}
                      required
                    />
                    <FieldDescription>
                      Usa al menos 12 caracteres.
                    </FieldDescription>
                  </Field>
                ) : null}
                <SubmitButton
                  pending={busy}
                  icon={config.icon}
                  motion={config.motion}
                  pendingLabel={config.pendingLabel}
                  className="w-full"
                >
                  {config.title}
                </SubmitButton>
              </FieldGroup>
            </form>
          )}

          {notice ? <InlineAlert tone={notice.tone}>{notice.text}</InlineAlert> : null}
        </CardContent>
        <CardFooter className="justify-center">
          <nav aria-label="Navegación de la cuenta" className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm">
            <Link className="font-medium text-primary underline-offset-4 hover:underline" to="/auth/login" onClick={() => setNotice(null)}>
              Iniciar sesión
            </Link>
            {registration ? (
              <Link className="font-medium text-primary underline-offset-4 hover:underline" to="/auth/register" onClick={() => setNotice(null)}>
                Crear cuenta
              </Link>
            ) : null}
            <Link className="font-medium text-primary underline-offset-4 hover:underline" to="/auth/forgot" onClick={() => setNotice(null)}>
              Recuperar contraseña
            </Link>
            {mailbox ? (
              <Link className="group inline-flex items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline" to="/local-mailbox">
                <MotionIcon icon={InboxIcon} motion="navigate" className="size-3.5" />
                Buzón local
              </Link>
            ) : null}
          </nav>
        </CardFooter>
      </Card>
    </AppShell>
  );
}
