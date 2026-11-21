import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router";
import { PlusIcon, RefreshCwIcon, SaveIcon } from "lucide-react";
import { AppShell } from "~/components/app-shell";
import { DetailSkeleton } from "~/components/loading";
import { InlineAlert } from "~/components/inline-alert";
import { InstagramPanel } from "~/components/instagram-panel";
import { appPolicy } from "~/lib/app-policy";
import { useLoaderData, type LoaderFunctionArgs } from "react-router";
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
import { Textarea } from "~/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { commerceInput } from "~/lib/commerce";
import type { Branch, Commerce } from "~/lib/commerce";
import { commerceRequest } from "~/lib/commerce-client";

export const headers = () => ({ "Cache-Control": "no-store" });
export const meta = () => [{ title: "Editar comercio | iVytrina" }];
export const loader = ({ context }: LoaderFunctionArgs) => {
  const policy = appPolicy(context);
  return { instagram: policy.instagramDemo === true || policy.instagramConnectOnly === true, connectOnly: policy.instagramConnectOnly === true };
};

const emptyBranch = (): Branch => ({
  name: "",
  city: "",
  mode: "storefront",
  address: "",
  whatsapp: "",
  active: true,
});

export default function CommerceEditor() {
  const { id } = useParams();
  // Reset the form when navigating between records, never reuse another commerce's draft.
  return <Editor key={id} id={id!} />;
}

function Editor({ id }: { id: string }) {
  const [searchParams] = useSearchParams();
  const fromAdmin = searchParams.get("from") === "admin";
  const { instagram, connectOnly } = useLoaderData<typeof loader>();
  const [record, setRecord] = useState<Commerce | null>(null);
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [description, setDescription] = useState("");
  const [phone, setPhone] = useState("");
  const [social, setSocial] = useState("");
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: "success" | "error" } | null>(null);

  function load(data: Commerce) {
    setRecord(data);
    setName(data.name);
    setWhatsapp(data.whatsapp);
    setDescription(data.description);
    setPhone(data.phone);
    setSocial(data.social);
    setBranches(data.branches);
  }

  useEffect(() => {
    const controller = new AbortController();
    commerceRequest<Commerce>(`/api/commerces/${id}`, "GET", undefined, controller.signal)
      .then(load)
      .catch((cause) => {
        if (!controller.signal.aborted)
          setNotice({ text: cause.message, tone: "error" });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id]);

  function updateBranch(index: number, change: Partial<Branch>) {
    setBranches((current) =>
      current.map((branch, position) =>
        position === index ? { ...branch, ...change } : branch,
      ),
    );
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const data = await commerceRequest<Commerce>(
        `/api/commerces/${id}`,
        "PUT",
        commerceInput({ ...record!, name, whatsapp, description, phone, social, branches }),
      );
      load(data);
      setNotice({
        text: "Cambios guardados. El estado administrativo no cambió.",
        tone: "success",
      });
    } catch (error) {
      setNotice({
        text: error instanceof Error ? error.message : "No se pudo guardar. Inténtalo de nuevo.",
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell backTo={fromAdmin ? "/admin/applications" : "/commerces/mine"} backLabel={fromAdmin ? "Volver al panel" : "Mis comercios"}>
      <PageHeader
        title="Editar comercio"
        description="Actualiza los datos de tu comercio y sus sucursales. Editar nunca cambia el estado administrativo."
        actions={record ? <StatusBadge status={record.status} suspended={record.suspended} /> : undefined}
      />

      {record?.reason ? (
        <InlineAlert tone="error" title="Comentario del administrador" className="mb-5">
          {record.reason}
        </InlineAlert>
      ) : null}
      {record?.suspended ? (
        <InlineAlert tone="warning" title="Comercio suspendido" className="mb-5">
          {record.suspensionReason || "Un administrador suspendió la presencia pública de este comercio."}
        </InlineAlert>
      ) : null}

      {notice ? (
        <InlineAlert tone={notice.tone} className="mb-5">
          {notice.text}
        </InlineAlert>
      ) : null}

      {loading ? (
        <DetailSkeleton />
      ) : !record ? (
        <InlineAlert tone="error" title="Comercio no disponible">
          Recarga la página o vuelve a tus comercios.
        </InlineAlert>
      ) : (
        <form onSubmit={submit} aria-busy={busy} className="flex flex-col gap-5">
          <FieldSet disabled={busy}>
            <Card>
              <CardHeader>
                <CardTitle>
                  <h2 className="font-semibold">Datos del comercio</h2>
                </CardTitle>
                <CardDescription>
                  WhatsApp es obligatorio y debe incluir el código de país.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="commerce-name">Nombre comercial</FieldLabel>
                    <Input
                      id="commerce-name"
                      required
                      maxLength={120}
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="commerce-whatsapp">WhatsApp del comercio</FieldLabel>
                    <Input
                      id="commerce-whatsapp"
                      required
                      type="tel"
                      autoComplete="tel"
                      inputMode="tel"
                      placeholder="+5491112345678"
                      pattern="\+?[1-9][0-9]{6,14}"
                      value={whatsapp}
                      onChange={(event) => setWhatsapp(event.target.value)}
                    />
                    <FieldDescription>
                      Solo código de país y dígitos, por ejemplo +5491112345678.
                    </FieldDescription>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="commerce-description">Descripción</FieldLabel>
                    <Textarea
                      id="commerce-description"
                      maxLength={1000}
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                    />
                    <FieldDescription>
                      Texto breve para presentar el comercio. Opcional.
                    </FieldDescription>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="commerce-phone">Teléfono</FieldLabel>
                    <Input
                      id="commerce-phone"
                      type="tel"
                      inputMode="tel"
                      placeholder="+5491112345678"
                      pattern="\+?[1-9][0-9]{6,14}"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                    />
                    <FieldDescription>
                      Opcional. Si se completa, usa código de país y dígitos.
                    </FieldDescription>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="commerce-social">Redes o sitio</FieldLabel>
                    <Input
                      id="commerce-social"
                      maxLength={240}
                      placeholder="https://instagram.com/tu-comercio"
                      value={social}
                      onChange={(event) => setSocial(event.target.value)}
                    />
                    <FieldDescription>
                      Opcional. Un enlace o usuario público.
                    </FieldDescription>
                  </Field>
                </FieldGroup>
              </CardContent>
            </Card>

            <div className="flex flex-col gap-4">
              {branches.map((branch, index) => (
                <Card key={branch.id ?? `new-${index}`}>
                  <CardHeader>
                    <div className="flex items-center justify-between gap-3">
                      <CardTitle>
                        <h2 className="font-semibold">Sucursal {index + 1}</h2>
                      </CardTitle>
                      <Badge variant={branch.active ? "outline" : "secondary"}>
                        {branch.active ? "Activa" : "Inactiva"}
                      </Badge>
                    </div>
                    <CardDescription>
                      Las sucursales existentes se conservan. Desactiva una sucursal en lugar de
                      eliminarla.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <FieldGroup>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field>
                          <FieldLabel htmlFor={`branch-${index}-name`}>Nombre de la sucursal</FieldLabel>
                          <Input
                            id={`branch-${index}-name`}
                            required
                            maxLength={120}
                            value={branch.name}
                            onChange={(event) =>
                              updateBranch(index, { name: event.target.value })
                            }
                          />
                        </Field>
                        <Field>
                          <FieldLabel htmlFor={`branch-${index}-city`}>Ciudad</FieldLabel>
                          <Input
                            id={`branch-${index}-city`}
                            required
                            maxLength={120}
                            value={branch.city}
                            onChange={(event) =>
                              updateBranch(index, { city: event.target.value })
                            }
                          />
                          <FieldDescription>
                            Texto libre para esta prueba local. Falta una lista normalizada de
                            ciudades.
                          </FieldDescription>
                        </Field>
                      </div>

                      <Field>
                        <FieldLabel htmlFor={`branch-${index}-mode`}>Modalidad de atención</FieldLabel>
                        <Select
                          value={branch.mode}
                          onValueChange={(value) =>
                            updateBranch(index, { mode: value as Branch["mode"] })
                          }
                        >
                          <SelectTrigger id={`branch-${index}-mode`} className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="storefront">
                                Local físico — requiere dirección pública
                              </SelectItem>
                              <SelectItem value="delivery">
                                Solo envío — no requiere dirección privada
                              </SelectItem>
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>

                      <Field>
                        <FieldLabel htmlFor={`branch-${index}-address`}>
                          {branch.mode === "storefront"
                            ? "Dirección pública"
                            : "Dirección pública (opcional)"}
                        </FieldLabel>
                        <Input
                          id={`branch-${index}-address`}
                          required={branch.mode === "storefront"}
                          maxLength={240}
                          value={branch.address}
                          onChange={(event) =>
                            updateBranch(index, { address: event.target.value })
                          }
                        />
                        <FieldDescription>
                          {branch.mode === "storefront"
                            ? "Se muestra públicamente con esta sucursal."
                            : "No ingreses una dirección particular."}
                        </FieldDescription>
                      </Field>

                      <Field>
                        <FieldLabel htmlFor={`branch-${index}-whatsapp`}>
                          WhatsApp de la sucursal (opcional)
                        </FieldLabel>
                        <Input
                          id={`branch-${index}-whatsapp`}
                          type="tel"
                          inputMode="tel"
                          pattern="\+?[1-9][0-9]{6,14}"
                          value={branch.whatsapp}
                          onChange={(event) =>
                            updateBranch(index, { whatsapp: event.target.value })
                          }
                        />
                        <FieldDescription>
                          {branch.whatsapp
                            ? `Contacto: ${branch.whatsapp}`
                            : `Usa el WhatsApp del comercio: ${whatsapp || "ingrésalo arriba"}`}
                        </FieldDescription>
                      </Field>

                      <Field orientation="horizontal">
                        <Checkbox
                          id={`branch-${index}-active`}
                          checked={branch.active}
                          onCheckedChange={(checked) =>
                            updateBranch(index, { active: checked === true })
                          }
                        />
                        <FieldContent>
                          <FieldLabel htmlFor={`branch-${index}-active`}>
                            Sucursal activa
                          </FieldLabel>
                          <FieldDescription>
                            Las sucursales inactivas no ofrecen disponibilidad.
                          </FieldDescription>
                        </FieldContent>
                      </Field>
                    </FieldGroup>
                  </CardContent>
                </Card>
              ))}
            </div>

            <Button
              type="button"
              variant="outline"
              className="group w-fit"
              onClick={() => setBranches((current) => [...current, emptyBranch()])}
            >
              <MotionIcon icon={PlusIcon} motion="create" data-icon="inline-start" />
              Agregar sucursal
            </Button>
          </FieldSet>

          <Card>
            <CardFooter className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                Si hay un conflicto al guardar, recarga antes de reintentar. Los cambios sin
                guardar se descartan.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="group"
                  disabled={busy}
                  onClick={() => window.location.reload()}
                >
                  <MotionIcon icon={RefreshCwIcon} motion="refresh" data-icon="inline-start" />
                  Recargar
                </Button>
                <SubmitButton
                  pending={busy}
                  icon={SaveIcon}
                  motion="save"
                  pendingLabel="Guardando…"
                >
                  Guardar cambios
                </SubmitButton>
              </div>
            </CardFooter>
          </Card>
        </form>
      )}
      {instagram && record && !fromAdmin && <InstagramPanel id={id} oauth={searchParams.get('instagram')} connectOnly={connectOnly} />}
    </AppShell>
  );
}
