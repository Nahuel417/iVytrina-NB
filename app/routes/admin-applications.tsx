import { useEffect, useState } from "react";
import { Link } from "react-router";
import {
  CheckIcon,
  ChevronDownIcon,
  InboxIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  XIcon,
} from "lucide-react";
import { AppShell } from "~/components/app-shell";
import { EmptyState } from "~/components/empty-state";
import { InlineAlert } from "~/components/inline-alert";
import { ListSkeleton } from "~/components/loading";
import { MotionIcon } from "~/components/motion-icon";
import { PageHeader } from "~/components/page-header";
import { StatusBadge } from "~/components/status-badge";
import { SubmitButton } from "~/components/submit-button";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import {
  Field,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "~/components/ui/field";
import { Separator } from "~/components/ui/separator";
import { Textarea } from "~/components/ui/textarea";
import type { Commerce } from "~/lib/commerce";
import { commerceRequest } from "~/lib/commerce-client";

export const headers = () => ({ "Cache-Control": "no-store" });
export const meta = () => [{ title: "Comercios | Administración | iVytrina" }];

type Action = "approve" | "reject" | "reopen" | "suspend" | "reactivate";

const decisionStatus = {
  pending: "pendiente",
  approved: "aprobada",
  rejected: "rechazada",
} satisfies Record<Commerce["status"], string>;

const actionLabels: Record<string, string> = {
  approve: "Aprobación",
  reject: "Rechazo",
  reopen: "Reapertura",
  suspend: "Suspensión",
  reactivate: "Reactivación",
};

export default function AdminApplications() {
  const [records, setRecords] = useState<Commerce[] | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [pending, setPending] = useState<{ id: string; action: Action } | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ text: string; tone: "success" | "error" } | null>(null);

  async function refresh(signal?: AbortSignal) {
    const data = await commerceRequest<Commerce[]>(
      "/api/admin/applications",
      "GET",
      undefined,
      signal,
    );
    setRecords(data);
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

  async function decide(record: Commerce, action: Action) {
    setPending({ id: record.id, action });
    setNotice(null);
    try {
      const updated = await commerceRequest<Commerce>(
        `/api/admin/applications/${record.id}/${action}`,
        "POST",
        {
          version: record.version,
          ...(action === "reject" || action === "suspend"
            ? { reason: reasons[record.id] || "" }
            : {}),
        },
      );
      setRecords((current) =>
        current?.map((value) => (value.id === updated.id ? updated : value)) ?? null,
      );
      setReasons((current) => ({ ...current, [record.id]: "" }));
      setNotice({
        text:
          action === "suspend"
            ? `${updated.name} quedó suspendido.`
            : action === "reactivate"
              ? `${updated.name} quedó reactivado.`
              : `Solicitud actualizada: ${updated.name} quedó ${decisionStatus[updated.status]}.`,
        tone: "success",
      });
    } catch (cause) {
      setNotice({
        text: cause instanceof Error ? cause.message : "No se pudo decidir. Recarga e inténtalo de nuevo.",
        tone: "error",
      });
    } finally {
      setPending(null);
    }
  }

  return (
    <AppShell width="wide" backTo="/" backLabel="Inicio">
      <PageHeader
        title="Comercios registrados"
        description="Revisá los datos de cada comercio y aprobá o rechazá los que están pendientes. Podés editar los datos sin cambiar el estado administrativo."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" className="group">
              <Link to="/admin/requests">Ver solicitudes</Link>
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

      {records === null ? (
        <ListSkeleton count={3} />
      ) : records.length === 0 ? (
        <EmptyState
          icon={InboxIcon}
          title="Todavía no hay comercios"
          description="Los comercios dados de alta aparecerán acá para su revisión."
        />
      ) : (
        <ul className="flex flex-col gap-4">
          {records.map((record) => {
            const isPending = pending?.id === record.id;
            const pendingAction = isPending ? pending.action : null;
            return (
              <li key={record.id}>
                <Card>
                  <CardHeader>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex flex-col gap-1">
                        <CardTitle className="text-lg">
                          <h2
                            id={`commerce-${record.id}`}
                            className="font-semibold tracking-tight"
                          >
                            {record.name}
                          </h2>
                        </CardTitle>
                        <CardDescription>
                          Propietario{" "}
                          {record.owner
                            ? `${record.owner.name} (${record.owner.email})`
                            : record.ownerId}{" "}
                          · WhatsApp {record.whatsapp}
                        </CardDescription>
                      </div>
                      <StatusBadge status={record.status} suspended={record.suspended} />
                      <Button asChild variant="outline" size="sm" className="group">
                        <Link to={`/commerces/${record.id}?from=admin`}>
                          <MotionIcon icon={PencilIcon} motion="edit" data-icon="inline-start" />
                          Editar
                        </Link>
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    {record.reason ? (
                      <InlineAlert tone="error" title="Motivo del rechazo">
                        {record.reason}
                      </InlineAlert>
                    ) : null}
                    {record.suspended && record.suspensionReason ? (
                      <InlineAlert tone="warning" title="Motivo de la suspensión">
                        {record.suspensionReason}
                      </InlineAlert>
                    ) : null}

                    <ul className="flex flex-col gap-3">
                      {record.branches.map((branch, index) => (
                        <li key={branch.id ?? index} className="flex flex-col gap-3">
                          {index > 0 ? <Separator /> : null}
                          <div className="flex flex-col gap-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-medium">
                                {branch.name} — {branch.city}
                              </p>
                              <Badge variant="outline">
                                {branch.mode === "storefront" ? "Local físico" : "Solo envío"}
                              </Badge>
                              <Badge variant={branch.active ? "outline" : "secondary"}>
                                {branch.active ? "Activa" : "Inactiva"}
                              </Badge>
                            </div>
                            {branch.address ? (
                              <p className="text-sm text-muted-foreground">
                                Dirección pública: {branch.address}
                              </p>
                            ) : null}
                            <p className="text-sm text-muted-foreground">
                              WhatsApp: {branch.effectiveWhatsapp}
                              {!branch.whatsapp ? " (heredado del comercio)" : ""}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </CardContent>

                  {record.status === "pending" ? (
                    <CardFooter className="flex-col items-stretch gap-4">
                      <Separator />
                      <FieldSet disabled={isPending}>
                        <FieldLegend>Decisión de revisión</FieldLegend>
                        <div className="flex flex-wrap items-center gap-2">
                          <SubmitButton
                            type="button"
                            pending={pendingAction === "approve"}
                            icon={CheckIcon}
                            motion="approve"
                            pendingLabel="Aprobando…"
                            onClick={() => void decide(record, "approve")}
                          >
                            Aprobar {record.name}
                          </SubmitButton>
                        </div>
                        <form
                          className="flex flex-col gap-3"
                          onSubmit={(event) => {
                            event.preventDefault();
                            void decide(record, "reject");
                          }}
                        >
                          <Field>
                            <FieldLabel htmlFor={`reason-${record.id}`}>
                              Motivo del rechazo de {record.name}
                            </FieldLabel>
                            <Textarea
                              id={`reason-${record.id}`}
                              required
                              maxLength={1000}
                              value={reasons[record.id] || ""}
                              onChange={(event) =>
                                setReasons((current) => ({
                                  ...current,
                                  [record.id]: event.target.value,
                                }))
                              }
                            />
                          </Field>
                          <SubmitButton
                            pending={pendingAction === "reject"}
                            icon={XIcon}
                            motion="reject"
                            variant="destructive"
                            className="w-fit"
                            pendingLabel="Rechazando…"
                          >
                            Rechazar {record.name}
                          </SubmitButton>
                        </form>
                      </FieldSet>
                    </CardFooter>
                  ) : record.status === "rejected" ? (
                    <CardFooter>
                      <SubmitButton
                        type="button"
                        pending={pendingAction === "reopen"}
                        icon={RotateCcwIcon}
                        motion="reopen"
                        variant="outline"
                        pendingLabel="Reabriendo…"
                        onClick={() => void decide(record, "reopen")}
                      >
                        Reabrir {record.name}
                      </SubmitButton>
                    </CardFooter>
                  ) : record.status === "approved" && record.suspended ? (
                    <CardFooter>
                      <SubmitButton
                        type="button"
                        pending={pendingAction === "reactivate"}
                        icon={PlayIcon}
                        motion="reopen"
                        variant="outline"
                        pendingLabel="Reactivando…"
                        onClick={() => void decide(record, "reactivate")}
                      >
                        Reactivar {record.name}
                      </SubmitButton>
                    </CardFooter>
                  ) : record.status === "approved" ? (
                    <CardFooter className="flex-col items-stretch gap-3">
                      <Separator />
                      <form
                        className="flex flex-col gap-3"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void decide(record, "suspend");
                        }}
                      >
                        <Field>
                          <FieldLabel htmlFor={`suspend-reason-${record.id}`}>
                            Motivo de la suspensión de {record.name}
                          </FieldLabel>
                          <Textarea
                            id={`suspend-reason-${record.id}`}
                            required
                            maxLength={1000}
                            value={reasons[record.id] || ""}
                            onChange={(event) =>
                              setReasons((current) => ({
                                ...current,
                                [record.id]: event.target.value,
                              }))
                            }
                          />
                        </Field>
                        <SubmitButton
                          pending={pendingAction === "suspend"}
                          icon={PauseIcon}
                          motion="reject"
                          variant="outline"
                          className="w-fit"
                          pendingLabel="Suspendiendo…"
                        >
                          Suspender {record.name}
                        </SubmitButton>
                      </form>
                    </CardFooter>
                  ) : null}

                  <CardFooter className="flex-col items-stretch">
                    <details>
                      <summary className="flex cursor-pointer items-center gap-1.5 rounded-md text-sm font-medium focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring">
                        <MotionIcon icon={ChevronDownIcon} motion="open" />
                        Historial administrativo
                      </summary>
                      <ul className="mt-2 flex flex-col gap-1.5 text-sm text-muted-foreground">
                        {record.actions?.length ? (
                          record.actions.map((action) => (
                            <li key={action.id}>
                              {actionLabels[action.action] ?? action.action}
                              {action.reason ? `: ${action.reason}` : ""} — responsable: {action.actorId}
                            </li>
                          ))
                        ) : (
                          <li>Todavía no hay acciones administrativas registradas.</li>
                        )}
                        {record.suspensions?.map((action) => (
                          <li key={action.id}>
                            {actionLabels[action.action] ?? action.action}
                            {action.reason ? `: ${action.reason}` : ""} — responsable: {action.actorId}
                          </li>
                        ))}
                      </ul>
                    </details>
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
