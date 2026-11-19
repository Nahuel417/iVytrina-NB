import { Link } from "react-router";
import { ArrowRightIcon, CheckIcon, LogInIcon, StoreIcon, UserPlusIcon } from "lucide-react";
import { AppShell } from "~/components/app-shell";
import { MotionIcon } from "~/components/motion-icon";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import type { Route } from "./+types/home";

export function meta(_: Route.MetaArgs) {
  return [{ title: "iVytrina — Desarrollo local" }];
}

const available = [
  "Cuentas locales con verificación por correo",
  "Solicitudes de comercios con sucursales",
  "Revisión administrativa con historial de auditoría",
];

export default function Home() {
  return (
    <AppShell width="wide">
      <div className="grid gap-10 lg:min-h-[60vh] lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
        <section className="flex flex-col items-start gap-5">
          <Badge variant="outline" className="border-info/25 bg-info/5 text-info">
            Vista previa local
          </Badge>
          <h1 className="max-w-xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            iVytrina
          </h1>
          <p className="max-w-prose text-lg leading-relaxed text-muted-foreground">
            Una forma directa de encontrar productos Apple en comercios locales, consultar
            disponibilidad por sucursal y contactar al vendedor.
          </p>
          <p className="text-sm text-muted-foreground">El entorno de desarrollo local está listo.</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="lg" className="group">
              <Link to="/commerces/new">
                <MotionIcon icon={StoreIcon} motion="create" data-icon="inline-start" />
                Solicitar un comercio
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="group">
              <Link to="/auth/login">
                <MotionIcon icon={LogInIcon} motion="navigate" data-icon="inline-start" />
                Iniciar sesión
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="group">
              <Link to="/auth/register">
                <MotionIcon icon={UserPlusIcon} motion="create" data-icon="inline-start" />
                Crear cuenta
              </Link>
            </Button>
          </div>
        </section>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <StoreIcon aria-hidden="true" className="size-4 text-primary" />
              <h2 className="text-base font-semibold tracking-tight">Qué funciona hoy</h2>
            </CardTitle>
            <CardDescription>
              Herramientas privadas para propietarios de comercios y administradores. Las
              publicaciones públicas son el siguiente paso.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <ul className="flex flex-col gap-2.5">
              {available.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm">
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                    <CheckIcon aria-hidden="true" className="size-3" />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
            <div className="rounded-lg bg-muted/60 p-4 text-sm text-muted-foreground">
              <p className="font-medium text-foreground">Próximamente</p>
              <p className="mt-1">
                Catálogo de Apple, publicaciones de productos y búsqueda pública.
              </p>
            </div>
            <Link
              to="/commerces/mine"
              className="group inline-flex w-fit items-center gap-1.5 rounded-md text-sm font-medium text-primary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
            >
              Ir a mis comercios
              <MotionIcon icon={ArrowRightIcon} motion="navigate" />
            </Link>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
