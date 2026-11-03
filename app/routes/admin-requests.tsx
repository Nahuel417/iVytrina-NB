import { useEffect, useState } from "react";
import { Link } from "react-router";
import { InboxIcon, PlusIcon, RefreshCwIcon, RotateCcwIcon, XIcon } from "lucide-react";
import { AppShell } from "~/components/app-shell";
import { EmptyState } from "~/components/empty-state";
import { InlineAlert } from "~/components/inline-alert";
import { ListSkeleton } from "~/components/loading";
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
import type { CommerceRequest } from "~/lib/commerce";
import { commerceRequest } from "~/lib/commerce-client";

export const headers = () => ({ "Cache-Control": "no-store" });
export const meta = () => [{ title: "Solicitudes | Administración | iVytrina" }];

const statusConfig = {
  received: { label: "Recibida", className: "border border-warning/25 bg-warning/5 text-warning" },
  resolved: { label: "Resuelta", className: "border border-success/25 bg-success/5 text-success" },
  discarded: { label: "Descartada", className: "border border-border bg-muted text-muted-foreground" },
} satisfies Record<CommerceRequest["status"], { label: string; className: string }>;

function formatDate(value: number) {
  return new Date(value).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" });
}

export default function AdminRequests() {
  const [requests, setRequests] = useState<CommerceRequest[] | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [pending, setPending] = useState<{ id: string; action: "discard" | "reopen" } | null>(null);
  const [notice, setNotice] = useState<{ text: string; tone: "success" | "error" } | null>(null);

  async function refresh(signal?: AbortSignal) {
    const data = await commerceRequest<CommerceRequest[]>("/api/admin/requests", "GET", undefined, signal);
    setRequests(data);
    setError("");
  }

  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal).catch((cause) => {
      if (!controller.signal.aborted) setError(cause.message);
    });
    return () => controller.abort();
  }, []);

  async function reload() {
    setRefreshing(true);
    setNotice(null);
    try {
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudieron recargar las solicitudes.");
    } finally {
      setRefreshing(false);
    }
  }

  async function decide(request: CommerceRequest, action: "discard" | "reopen") {
    setPending({ id: request.id, action });
    setNotice(null);
    try {
      await commerceRequest(`/api/admin/requests/${request.id}/${action}`, "POST");
      await refresh();
      setNotice({
        text: action === "discard" ? "Solicitud descartada." : "Solicitud reabierta.",
        tone: "success",
      });
    } catch (cause) {
      setNotice({
        text: cause instanceof Error ? cause.message : "No se pudo actualizar la solicitud.",
        tone: "error",
      });
    } finally {
      setPending(null);
    }
  }

  return (
    <AppShell width="wide" backTo="/" backLabel="Inicio">
      <PageHeader
        title="Solicitudes de comercio"
        description="Solicitudes enviadas desde el formulario público. Contactá a la persona, verificá sus datos y completá el alta cuando su cuenta esté confirmada."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" className="group">
              <Link to="/admin/applications">Ver comercios</Link>
            </Button>
            <Button type="button" variant="outline" className="group" disabled={refreshing} onClick={() => void reload()}>
              <MotionIcon icon={RefreshCwIcon} motion="refresh" data-icon="inline-start" className={refreshing ? "animate-spin" : undefined} />
              {refreshing ? "Recargando…" : "Recargar"}
            </Button>
          </div>
        }
      />

      {notice ? (
        <InlineAlert tone={notice.tone} className="mb-5">
          {notice.text}
        </InlineAlert>
      ) : null}

      {error ? (
        <InlineAlert tone="error" title="No se pudieron cargar las solicitudes" className="mb-5">
          {error}
        </InlineAlert>
      ) : null}

      {requests === null ? (
        <ListSkeleton count={3} />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={InboxIcon}
          title="Todavía no hay solicitudes"
          description="Las solicitudes enviadas desde el formulario público aparecerán acá."
        />
      ) : (
        <ul className="grid items-start gap-4 lg:grid-cols-2">
          {requests.map((request) => {
            const status = statusConfig[request.status];
            const isPending = pending?.id === request.id;
            return (
              <li key={request.id}>
                <Card className="h-full">
                  <CardHeader>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex flex-col gap-1">
                        <CardTitle className="text-lg">
                          <h2 className="font-semibold tracking-tight">{request.commerceName}</h2>
                        </CardTitle>
                        <CardDescription>
                          {request.contactName} · {request.email}
                        </CardDescription>
                      </div>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${status.className}`}>
                        {status.label}
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-2 text-sm">
                    <p className="text-muted-foreground">
                      WhatsApp:{" "}
                      <a className="font-medium text-primary underline-offset-4 hover:underline" href={`https://wa.me/${request.whatsapp.replace(/^\+/, "")}`} target="_blank" rel="noreferrer">
                        {request.whatsapp}
                      </a>
                    </p>
                    <p className="text-muted-foreground">
                      {request.city} · {request.mode === "storefront" ? "Local físico" : "Solo envío"}
                    </p>
                    <p className="text-xs text-muted-foreground">Recibida el {formatDate(request.createdAt)}</p>
                    {request.account ? (
                      <p className="text-xs text-muted-foreground">
                        Cuenta verificada encontrada: {request.account.name}
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground">Sin cuenta verificada con ese correo.</p>
                    )}
                  </CardContent>
                  <CardFooter className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">
                      {request.status === "resolved" && request.commerceId ? (
                        <Link className="text-primary underline-offset-4 hover:underline" to={`/commerces/${request.commerceId}?from=admin`}>
                          Ver comercio
                        </Link>
                      ) : null}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {request.status === "received" ? (
                        <Button asChild size="sm" className="group">
                          <Link to={`/admin/requests/${request.id}`}>
                            <MotionIcon icon={PlusIcon} motion="create" data-icon="inline-start" />
                            Dar de alta
                          </Link>
                        </Button>
                      ) : null}
                      {request.status === "received" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="group"
                          disabled={isPending}
                          onClick={() => void decide(request, "discard")}
                        >
                          <MotionIcon icon={XIcon} motion="reject" data-icon="inline-start" />
                          {isPending ? "Descartando…" : "Descartar"}
                        </Button>
                      ) : request.status === "discarded" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="group"
                          disabled={isPending}
                          onClick={() => void decide(request, "reopen")}
                        >
                          <MotionIcon icon={RotateCcwIcon} motion="reopen" data-icon="inline-start" />
                          {isPending ? "Reabriendo…" : "Reabrir"}
                        </Button>
                      ) : null}
                    </div>
                  </CardFooter>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </AppShell>
  );
}
