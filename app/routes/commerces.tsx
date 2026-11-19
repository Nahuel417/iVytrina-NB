import { Link } from "react-router";
import { ArrowRightIcon, InboxIcon, PlusIcon, StoreIcon } from "lucide-react";
import { AppShell } from "~/components/app-shell";
import { InlineAlert } from "~/components/inline-alert";
import { MotionIcon } from "~/components/motion-icon";
import { PageHeader } from "~/components/page-header";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import type { Route } from "./+types/commerces";
import { appPolicy } from "~/lib/app-policy";

export function loader({ context }: Route.LoaderArgs) {
  if (!appPolicy(context).publicIntake) throw new Response("No encontrado", { status: 404 });
  return null;
}

export const headers = () => ({ "Cache-Control": "no-store" });
export const meta = () => [{ title: "Solicitar un comercio | iVytrina" }];

export default function CommercesLanding() {
  return (
    <AppShell backTo="/" backLabel="Inicio">
      <PageHeader
        title="Solicitar un comercio"
        description="Contanos los datos básicos. Revisamos la solicitud, te contactamos y coordinamos el alta con vos. No necesitás una cuenta para enviarla."
        actions={
          <Button asChild className="group">
            <Link to="/commerces/new">
              <MotionIcon icon={PlusIcon} motion="create" data-icon="inline-start" />
              Solicitar un comercio
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 md:grid-cols-[1.2fr_0.8fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <StoreIcon aria-hidden="true" className="size-4 text-primary" />
              <h2 className="text-base font-semibold tracking-tight">Cómo funciona</h2>
            </CardTitle>
            <CardDescription>
              Una solicitud no crea el comercio ni publica datos. Es el primer paso del alta.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="flex flex-col gap-3 text-sm">
              <li className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-medium text-accent-foreground">1</span>
                Completás el formulario con los datos básicos del comercio y tu contacto.
              </li>
              <li className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-medium text-accent-foreground">2</span>
                Un administrador revisa la solicitud y se comunica con vos.
              </li>
              <li className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-medium text-accent-foreground">3</span>
                Creás tu cuenta, confirmás el correo y el comercio queda asignado a tu usuario.
              </li>
            </ol>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              <h2 className="text-base font-semibold tracking-tight">¿Ya tenés un comercio?</h2>
            </CardTitle>
            <CardDescription>
              Iniciá sesión para ver y editar los comercios que tenés asignados.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Button asChild variant="outline" className="group w-fit">
              <Link to="/commerces/mine">
                <MotionIcon icon={InboxIcon} motion="navigate" data-icon="inline-start" />
                Ir a mis comercios
                <MotionIcon icon={ArrowRightIcon} motion="navigate" data-icon="inline-end" />
              </Link>
            </Button>
            <p className="text-xs text-muted-foreground">
              Si todavía no tenés cuenta, podés crear una desde el inicio de sesión.
            </p>
          </CardContent>
        </Card>
      </div>

      <InlineAlert tone="info" className="mt-6">
        Vista de desarrollo local. Las solicitudes son privadas y el alta la confirma un
        administrador; no hay publicación pública todavía.
      </InlineAlert>
    </AppShell>
  );
}
