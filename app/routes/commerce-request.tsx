import { useState } from "react";
import { SendIcon } from "lucide-react";
import { AppShell } from "~/components/app-shell";
import { InlineAlert } from "~/components/inline-alert";
import { PageHeader } from "~/components/page-header";
import { SubmitButton } from "~/components/submit-button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import type { Route } from "./+types/commerce-request";
import { appPolicy } from "~/lib/app-policy";

export function loader({ context }: Route.LoaderArgs) {
  if (!appPolicy(context).publicIntake) throw new Response("No encontrado", { status: 404 });
  return null;
}

export const headers = () => ({ "Cache-Control": "no-store" });
export const meta = () => [{ title: "Solicitar un comercio | iVytrina" }];

type Notice = { text: string; tone: "success" | "error" } | null;

export default function CommerceRequest() {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [mode, setMode] = useState<"storefront" | "delivery">("storefront");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setNotice(null);
    try {
      const response = await fetch("/api/commerce-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactName: String(data.get("contactName") ?? ""),
          commerceName: String(data.get("commerceName") ?? ""),
          email: String(data.get("email") ?? ""),
          whatsapp: String(data.get("whatsapp") ?? ""),
          city: String(data.get("city") ?? ""),
          mode,
        }),
      });
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        throw new Error(payload?.message ?? "No se pudo enviar la solicitud. Inténtalo de nuevo.");
      }
      form.reset();
      setMode("storefront");
      setNotice({
        text: "Solicitud recibida. Un administrador va a revisarla y se va a comunicar con vos.",
        tone: "success",
      });
    } catch (error) {
      setNotice({
        text: error instanceof Error ? error.message : "No se pudo enviar la solicitud. Inténtalo de nuevo.",
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell backTo="/commerces" backLabel="Volver">
      <PageHeader
        title="Solicitar un comercio"
        description="Contanos los datos básicos. No necesitás una cuenta para enviar la solicitud; un administrador te contacta antes de dar el alta."
      />

      {notice ? (
        <InlineAlert tone={notice.tone} className="mb-5">
          {notice.text}
        </InlineAlert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>
            <h2 className="text-base font-semibold tracking-tight">Datos de la solicitud</h2>
          </CardTitle>
          <CardDescription>
            Usamos estos datos solo para contactarte y coordinar el alta del comercio.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} aria-busy={busy} className="flex flex-col gap-5">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="request-contact-name">Tu nombre</FieldLabel>
                <Input id="request-contact-name" name="contactName" autoComplete="name" required maxLength={100} />
              </Field>
              <Field>
                <FieldLabel htmlFor="request-commerce-name">Nombre del comercio</FieldLabel>
                <Input id="request-commerce-name" name="commerceName" required maxLength={120} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="request-email">Correo electrónico</FieldLabel>
                  <Input id="request-email" name="email" type="email" autoComplete="email" required maxLength={254} />
                  <FieldDescription>
                    Si después creás tu cuenta con este correo, la vinculación es más simple.
                  </FieldDescription>
                </Field>
                <Field>
                  <FieldLabel htmlFor="request-whatsapp">WhatsApp</FieldLabel>
                  <Input
                    id="request-whatsapp"
                    name="whatsapp"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="+5491112345678"
                    pattern="\+?[1-9][0-9]{6,14}"
                    required
                  />
                  <FieldDescription>
                    Código de país y dígitos, por ejemplo +5491112345678.
                  </FieldDescription>
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="request-city">Ciudad</FieldLabel>
                  <Input id="request-city" name="city" required maxLength={120} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="request-mode">Modalidad de atención</FieldLabel>
                  <Select value={mode} onValueChange={(value) => setMode(value as "storefront" | "delivery")}>
                    <SelectTrigger id="request-mode" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="storefront">Local físico</SelectItem>
                        <SelectItem value="delivery">Solo envío</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
              </div>
            </FieldGroup>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="max-w-prose text-sm text-muted-foreground">
                Enviar la solicitud no crea el comercio ni publica datos. El alta la confirma un
                administrador.
              </p>
              <SubmitButton pending={busy} icon={SendIcon} motion="navigate" pendingLabel="Enviando…">
                Enviar solicitud
              </SubmitButton>
            </div>
          </form>
        </CardContent>
      </Card>
    </AppShell>
  );
}
