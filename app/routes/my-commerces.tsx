import { useEffect, useState } from "react";
import { Link } from "react-router";
import { PencilIcon, PlusIcon, RefreshCwIcon, StoreIcon } from "lucide-react";
import { AppShell } from "~/components/app-shell";
import { EmptyState } from "~/components/empty-state";
import { InlineAlert } from "~/components/inline-alert";
import { ListSkeleton } from "~/components/loading";
import { MotionIcon } from "~/components/motion-icon";
import { PageHeader } from "~/components/page-header";
import { StatusBadge } from "~/components/status-badge";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import type { Commerce } from "~/lib/commerce";
import { commerceRequest } from "~/lib/commerce-client";

export const headers = () => ({ "Cache-Control": "no-store" });
export const meta = () => [{ title: "Mis comercios | iVytrina" }];

export default function MyCommerces() {
  const [commerces, setCommerces] = useState<Commerce[] | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    commerceRequest<Commerce[]>("/api/commerces", "GET", undefined, controller.signal)
      .then(setCommerces)
      .catch((cause) => {
        if (!controller.signal.aborted) setError(cause.message);
      });
    return () => controller.abort();
  }, [reload]);

  const apply = (
    <Button asChild className="group">
      <Link to="/commerces/new">
        <MotionIcon icon={PlusIcon} motion="create" data-icon="inline-start" />
        Solicitar un comercio
      </Link>
    </Button>
  );

  return (
    <AppShell backTo="/" backLabel="Inicio">
      <PageHeader
        title="Mis comercios"
        description="Cada comercio se revisa de forma independiente. Las solicitudes pendientes y rechazadas no son públicas."
        actions={apply}
      />

      {error ? (
        <div className="flex flex-col gap-3">
          <InlineAlert tone="error" title="No se pudieron cargar tus comercios">
            {error}
          </InlineAlert>
          <Button
            type="button"
            variant="outline"
            className="group w-fit"
            onClick={() => setReload((value) => value + 1)}
          >
            <MotionIcon icon={RefreshCwIcon} motion="refresh" data-icon="inline-start" />
            Reintentar
          </Button>
        </div>
      ) : commerces === null ? (
        <ListSkeleton />
      ) : commerces.length === 0 ? (
        <EmptyState
          icon={StoreIcon}
          title="Todavía no hay comercios"
          description="Enviá una solicitud o esperá a que un administrador complete el alta de tu comercio."
          action={apply}
        />
      ) : (
        <ul className="grid items-start gap-4 md:grid-cols-2">
          {commerces.map((commerce) => {
            const activeBranches = commerce.branches.filter((branch) => branch.active).length;
            return (
              <li key={commerce.id}>
                <Card className="h-full">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-3">
                      <CardTitle className="text-lg">
                        <h2 className="text-lg font-semibold tracking-tight">
                          <Link
                            to={`/commerces/${commerce.id}`}
                            className="rounded-md underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
                          >
                            {commerce.name}
                          </Link>
                        </h2>
                      </CardTitle>
                      <StatusBadge status={commerce.status} suspended={commerce.suspended} />
                    </div>
                    <CardDescription>
                      {commerce.branches.length}{" "}
                      {commerce.branches.length === 1 ? "sucursal" : "sucursales"}
                      {" · "}
                      {activeBranches} activas
                    </CardDescription>
                  </CardHeader>
                  {commerce.reason ? (
                    <CardContent>
                      <InlineAlert tone="error" title="Comentario del administrador">
                        {commerce.reason}
                      </InlineAlert>
                    </CardContent>
                  ) : null}
                  <CardFooter className="justify-between gap-3">
                    <span className="text-xs text-muted-foreground">
                      {commerce.status === "approved"
                        ? "Los datos públicos todavía no están disponibles."
                        : "No es visible públicamente."}
                    </span>
                    <Button asChild variant="outline" size="sm" className="group">
                      <Link to={`/commerces/${commerce.id}`}>
                        <MotionIcon icon={PencilIcon} motion="edit" data-icon="inline-start" />
                        Editar
                      </Link>
                    </Button>
                  </CardFooter>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-6 text-sm text-muted-foreground">
        Solo prueba local. Las páginas públicas de comercios y los catálogos de productos aún no
        están implementados.
      </p>
    </AppShell>
  );
}
