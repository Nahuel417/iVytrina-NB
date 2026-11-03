import { useState } from "react";
import { ArrowUpRightIcon, InboxIcon, RefreshCwIcon } from "lucide-react";
import { AppShell } from "~/components/app-shell";
import { EmptyState } from "~/components/empty-state";
import { InlineAlert } from "~/components/inline-alert";
import { MotionIcon } from "~/components/motion-icon";
import { PageHeader } from "~/components/page-header";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Skeleton } from "~/components/ui/skeleton";
import type { Route } from "./+types/local-mailbox";

export function loader({ request }: Route.LoaderArgs) {
  if (!import.meta.env.DEV || new URL(request.url).hostname !== "127.0.0.1")
    throw new Response("No encontrado", { status: 404 });
  return null;
}
export const headers = () => ({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
export const meta = () => [
  { title: "Buzón de prueba local" },
  { name: "referrer", content: "no-referrer" },
];

type Message = { email: string; kind: string; url: string };
type Notice = { text: string; tone: "info" | "success" | "error" };

export default function Mailbox() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [notice, setNotice] = useState<Notice>({
    text: "Carga los mensajes para ver los enlaces de verificación y recuperación locales.",
    tone: "info",
  });
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);

  async function load() {
    setBusy(true);
    try {
      const response = await fetch("/api/local-mailbox", {
        headers: { "X-Local-Mailbox": "1" },
        cache: "no-store",
      });
      if (!response.ok) throw new Error();
      const data = (await response.json()) as Message[];
      setMessages(data);
      setLoaded(true);
      setNotice({
        text: data.length
          ? "Mensajes cargados. Los enlaces vencen; solicita uno nuevo si es necesario."
          : "No hay mensajes recientes. Primero registra una cuenta o solicita la recuperación de contraseña.",
        tone: data.length ? "success" : "info",
      });
    } catch {
      setNotice({
        text: "Buzón no disponible. Ejecuta pnpm auth:setup y usa el servidor de desarrollo en 127.0.0.1.",
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell backTo="/auth/login" backLabel="Volver a iniciar sesión">
      <PageHeader
        title="Buzón de prueba local"
        description="Enlaces de verificación y recuperación solo para pruebas locales. No se envía correo real."
        actions={
          <Button type="button" className="group" disabled={busy} onClick={() => void load()}>
            {busy ? (
              <RefreshCwIcon aria-hidden="true" className="animate-spin" data-icon="inline-start" />
            ) : (
              <MotionIcon icon={RefreshCwIcon} motion="refresh" data-icon="inline-start" />
            )}
            {busy ? "Cargando…" : loaded ? "Recargar mensajes" : "Cargar mensajes"}
          </Button>
        }
      />

      <InlineAlert tone="info" title="Solo desarrollo" className="mb-5">
        Cualquier persona con acceso a esta computadora puede leer estos enlaces. No uses
        credenciales reales ni expongas este servidor a la red.
      </InlineAlert>

      <InlineAlert tone={notice.tone} className="mb-5">
        {notice.text}
      </InlineAlert>

      {busy && !loaded ? (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Cargando mensajes">
          {Array.from({ length: 2 }, (_, index) => (
            <Card key={index}>
              <CardHeader>
                <Skeleton className="h-5 w-48" />
                <Skeleton className="h-4 w-32" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-9 w-36" />
              </CardContent>
            </Card>
          ))}
          <span className="sr-only">Cargando mensajes…</span>
        </div>
      ) : loaded && messages.length === 0 ? (
        <EmptyState
          icon={InboxIcon}
          title="Todavía no hay mensajes"
          description="Registra una cuenta o solicita la recuperación de contraseña para generar un mensaje local."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {messages.map((message, index) => (
            <li key={`${message.email}-${message.kind}-${index}`}>
              <Card>
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-center gap-2">
                    {message.email}
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                      {message.kind === "verification" ? "Verificación de correo" : "Recuperación de contraseña"}
                    </span>
                  </CardTitle>
                  <CardDescription>
                    Mensaje de prueba local. Abre el enlace para continuar el flujo.
                  </CardDescription>
                </CardHeader>
                <CardFooter className="justify-end">
                  <Button asChild variant="outline" className="group">
                    <a href={message.url} referrerPolicy="no-referrer">
                      {message.kind === "verification" ? "Confirmar correo" : "Restablecer contraseña"}
                      <MotionIcon icon={ArrowUpRightIcon} motion="navigate" data-icon="inline-end" />
                    </a>
                  </Button>
                </CardFooter>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </AppShell>
  );
}
