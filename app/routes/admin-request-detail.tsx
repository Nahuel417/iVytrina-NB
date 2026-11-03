import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { CheckIcon, SearchIcon, SendIcon } from "lucide-react";
import { AppShell } from "~/components/app-shell";
import { DetailSkeleton } from "~/components/loading";
import { InlineAlert } from "~/components/inline-alert";
import { MotionIcon } from "~/components/motion-icon";
import { PageHeader } from "~/components/page-header";
import { SubmitButton } from "~/components/submit-button";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Checkbox } from "~/components/ui/checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldSet,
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
import type { Branch, Commerce, CommerceRequest } from "~/lib/commerce";
import { commerceRequest } from "~/lib/commerce-client";

export const headers = () => ({ "Cache-Control": "no-store" });
export const meta = () => [{ title: "Alta de comercio | Administración | iVytrina" }];

type Account = { id: string; name: string; email: string; role: string };

export default function AdminRequestDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [request, setRequest] = useState<CommerceRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<{ text: string; tone: "success" | "error" } | null>(null);
  const [busy, setBusy] = useState(false);

  const [email, setEmail] = useState("");
  const [account, setAccount] = useState<Account | null>(null);
  const [accountError, setAccountError] = useState("");
  const [searching, setSearching] = useState(false);
  const [confirmMismatch, setConfirmMismatch] = useState(false);

  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [branchName, setBranchName] = useState("");
  const [city, setCity] = useState("");
  const [mode, setMode] = useState<Branch["mode"]>("storefront");
  const [address, setAddress] = useState("");
  const [branchWhatsapp, setBranchWhatsapp] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    commerceRequest<CommerceRequest[]>("/api/admin/requests", "GET", undefined, controller.signal)
      .then((data) => {
        const found = data.find((item) => item.id === id);
        if (!found) {
          setError("Solicitud no encontrada.");
          return;
        }
        setRequest(found);
        setName(found.commerceName);
        setWhatsapp(found.whatsapp);
        setBranchName(found.commerceName);
        setCity(found.city);
        setMode(found.mode);
        setEmail(found.email);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(cause.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id]);

  useEffect(() => {
    if (!request) return;
    void searchAccount(request.email);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.id]);

  async function searchAccount(value: string) {
    setSearching(true);
    setAccount(null);
    setAccountError("");
    setConfirmMismatch(false);
    try {
      const found = await commerceRequest<Account>(`/api/admin/accounts?email=${encodeURIComponent(value)}`);
      setAccount(found);
    } catch (cause) {
      setAccountError(cause instanceof Error ? cause.message : "No se encontró la cuenta.");
    } finally {
      setSearching(false);
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!request) return;
    if (!account) {
      setNotice({ text: "Buscá y seleccioná la cuenta verificada del propietario.", tone: "error" });
      return;
    }
    if (account.email.toLowerCase() !== request.email.toLowerCase() && !confirmMismatch) {
      setNotice({ text: "Confirmá que la cuenta elegida es la correcta aunque el correo no coincida.", tone: "error" });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const created = await commerceRequest<Commerce>(`/api/admin/requests/${request.id}/convert`, "POST", {
        accountId: account.id,
        commerce: {
          name,
          whatsapp,
          branches: [
            {
              name: branchName,
              city,
              mode,
              address,
              whatsapp: branchWhatsapp,
              active: true,
            },
          ],
        },
      });
      navigate(`/commerces/${created.id}?from=admin`, { replace: true });
    } catch (cause) {
      setNotice({
        text: cause instanceof Error ? cause.message : "No se pudo completar el alta.",
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  const mismatch = Boolean(account) && request ? account!.email.toLowerCase() !== request.email.toLowerCase() : false;

  return (
    <AppShell width="wide" backTo="/admin/requests" backLabel="Volver a solicitudes">
      <PageHeader
        title="Dar de alta un comercio"
        description="Revisá la solicitud, seleccioná la cuenta verificada del propietario y completá los datos. El comercio queda aprobado y asignado al confirmar."
      />

      {notice ? (
        <InlineAlert tone={notice.tone} className="mb-5">
          {notice.text}
        </InlineAlert>
      ) : null}

      {loading ? (
        <DetailSkeleton />
      ) : error || !request ? (
        <InlineAlert tone="error" title="Solicitud no disponible">
          {error || "Recargá la página o volvé a las solicitudes."}
        </InlineAlert>
      ) : request.status !== "received" ? (
        <InlineAlert tone="info" title="Solicitud cerrada">
          Esta solicitud ya fue {request.status === "resolved" ? "resuelta" : "descartada"}.{" "}
          <Link className="font-medium text-primary underline-offset-4 hover:underline" to="/admin/requests">
            Volver a solicitudes
          </Link>
        </InlineAlert>
      ) : (
        <form onSubmit={submit} aria-busy={busy} className="flex flex-col gap-5">
          <FieldSet disabled={busy}>
            <Card>
              <CardHeader>
                <CardTitle>
                  <h2 className="font-semibold">Solicitud recibida</h2>
                </CardTitle>
                <CardDescription>Datos enviados desde el formulario público.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2 text-sm sm:grid-cols-2">
                <p><span className="text-muted-foreground">Contacto:</span> {request.contactName}</p>
                <p><span className="text-muted-foreground">Correo:</span> {request.email}</p>
                <p><span className="text-muted-foreground">WhatsApp:</span> {request.whatsapp}</p>
                <p><span className="text-muted-foreground">Ciudad:</span> {request.city}</p>
                <p><span className="text-muted-foreground">Modalidad:</span> {request.mode === "storefront" ? "Local físico" : "Solo envío"}</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  <h2 className="font-semibold">Cuenta del propietario</h2>
                </CardTitle>
                <CardDescription>
                  La cuenta debe tener el correo confirmado. Podés asignar una cuenta distinta al
                  correo de la solicitud si corresponde.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="flex flex-wrap items-end gap-2">
                  <Field className="min-w-64 flex-1">
                    <FieldLabel htmlFor="owner-email">Correo de la cuenta</FieldLabel>
                    <Input id="owner-email" type="email" value={email} maxLength={254} onChange={(event) => setEmail(event.target.value)} />
                  </Field>
                  <Button type="button" variant="outline" className="group" disabled={searching} onClick={() => void searchAccount(email)}>
                    <MotionIcon icon={SearchIcon} motion="navigate" data-icon="inline-start" />
                    {searching ? "Buscando…" : "Buscar cuenta"}
                  </Button>
                </div>

                {account ? (
                  <div className={`rounded-lg border p-3 text-sm ${mismatch ? "border-destructive/30 bg-destructive/5" : "bg-muted/40"}`}>
                    <p className="font-medium">{account.name}</p>
                    <p className="text-muted-foreground">{account.email}</p>
                    {mismatch ? (
                      <p className="mt-1 text-destructive">
                        El correo no coincide con la solicitud ({request.email}).
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {accountError || "Buscá la cuenta para verificar que exista y tenga el correo confirmado."}
                  </p>
                )}

                {mismatch ? (
                  <Field orientation="horizontal">
                    <Checkbox id="confirm-mismatch" checked={confirmMismatch} onCheckedChange={(checked) => setConfirmMismatch(checked === true)} />
                    <FieldContent>
                      <FieldLabel htmlFor="confirm-mismatch">Confirmo asignar el comercio a esta cuenta</FieldLabel>
                      <FieldDescription>La cuenta no coincide con el correo de la solicitud.</FieldDescription>
                    </FieldContent>
                  </Field>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  <h2 className="font-semibold">Datos del comercio</h2>
                </CardTitle>
                <CardDescription>Se crea la primera sucursal. Después podés agregar más.</CardDescription>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field>
                      <FieldLabel htmlFor="alta-name">Nombre comercial</FieldLabel>
                      <Input id="alta-name" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="alta-whatsapp">WhatsApp del comercio</FieldLabel>
                      <Input id="alta-whatsapp" required type="tel" inputMode="tel" placeholder="+5491112345678" pattern="\+?[1-9][0-9]{6,14}" value={whatsapp} onChange={(event) => setWhatsapp(event.target.value)} />
                    </Field>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field>
                      <FieldLabel htmlFor="alta-branch-name">Nombre de la sucursal</FieldLabel>
                      <Input id="alta-branch-name" required maxLength={120} value={branchName} onChange={(event) => setBranchName(event.target.value)} />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="alta-city">Ciudad</FieldLabel>
                      <Input id="alta-city" required maxLength={120} value={city} onChange={(event) => setCity(event.target.value)} />
                    </Field>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field>
                      <FieldLabel htmlFor="alta-mode">Modalidad de atención</FieldLabel>
                      <Select value={mode} onValueChange={(value) => setMode(value as Branch["mode"])}>
                        <SelectTrigger id="alta-mode" className="w-full">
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
                    <Field>
                      <FieldLabel htmlFor="alta-address">
                        {mode === "storefront" ? "Dirección pública" : "Dirección pública (opcional)"}
                      </FieldLabel>
                      <Input id="alta-address" required={mode === "storefront"} maxLength={240} value={address} onChange={(event) => setAddress(event.target.value)} />
                    </Field>
                  </div>
                  <Field>
                    <FieldLabel htmlFor="alta-branch-whatsapp">WhatsApp de la sucursal (opcional)</FieldLabel>
                    <Input id="alta-branch-whatsapp" type="tel" inputMode="tel" pattern="\+?[1-9][0-9]{6,14}" value={branchWhatsapp} onChange={(event) => setBranchWhatsapp(event.target.value)} />
                    <FieldDescription>Si queda vacío, usa el WhatsApp del comercio.</FieldDescription>
                  </Field>
                </FieldGroup>
              </CardContent>
            </Card>
          </FieldSet>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-prose text-sm text-muted-foreground">
              Al confirmar, el comercio queda aprobado y asignado, la solicitud se marca como
              resuelta y la cuenta pasa a propietario si todavía era usuario.
            </p>
            <SubmitButton pending={busy} icon={CheckIcon} motion="approve" pendingLabel="Confirmando…">
              Confirmar alta aprobada
            </SubmitButton>
          </div>
        </form>
      )}
    </AppShell>
  );
}
