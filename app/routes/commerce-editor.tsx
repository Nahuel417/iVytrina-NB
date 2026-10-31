import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { PlusIcon, RefreshCwIcon, SaveIcon } from "lucide-react";
import { AppShell } from "~/components/app-shell";
import { DetailSkeleton } from "~/components/loading";
import { InlineAlert } from "~/components/inline-alert";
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
  FieldLegend,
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
import { commerceInput } from "~/lib/commerce";
import type { Branch, Commerce } from "~/lib/commerce";
import { commerceRequest } from "~/lib/commerce-client";

export const headers = () => ({ "Cache-Control": "no-store" });
export const meta = () => [{ title: "Commerce application | Apple Marketplace" }];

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
  const creating = id === "new";
  const navigate = useNavigate();
  const [record, setRecord] = useState<Commerce | null>(null);
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [branches, setBranches] = useState<Branch[]>([emptyBranch()]);
  const [loading, setLoading] = useState(!creating);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: "success" | "error" } | null>(null);

  function load(data: Commerce) {
    setRecord(data);
    setName(data.name);
    setWhatsapp(data.whatsapp);
    setBranches(data.branches);
  }

  useEffect(() => {
    if (creating) return;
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
  }, [creating, id]);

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
      const body = creating
        ? {
            name,
            whatsapp,
            branches: branches.map(({ name, city, mode, address, whatsapp, active }) => ({
              name,
              city,
              mode,
              address,
              whatsapp,
              active,
            })),
          }
        : commerceInput({ ...record!, name, whatsapp, branches });
      const data = await commerceRequest<Commerce>(
        creating ? "/api/commerces" : `/api/commerces/${id}`,
        creating ? "POST" : "PUT",
        body,
      );
      if (creating) navigate(`/commerces/${data.id}`, { replace: true });
      else {
        load(data);
        setNotice({
          text: "Changes saved. Administrative status has not changed.",
          tone: "success",
        });
      }
    } catch (error) {
      setNotice({
        text: error instanceof Error ? error.message : "Could not save. Try again.",
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell backTo="/commerces" backLabel="My commerces">
      <PageHeader
        title={creating ? "Apply for a commerce" : "Edit commerce"}
        description={
          creating
            ? "Submit the essential details first. You can add more branches while the application is under review."
            : "Update your commercial data and branches. Editing never changes the administrative status."
        }
        actions={record ? <StatusBadge status={record.status} /> : undefined}
      />

      {record?.reason ? (
        <InlineAlert tone="error" title="Administrator feedback" className="mb-5">
          {record.reason}
        </InlineAlert>
      ) : null}

      {notice ? (
        <InlineAlert tone={notice.tone} className="mb-5">
          {notice.text}
        </InlineAlert>
      ) : null}

      {loading ? (
        <DetailSkeleton />
      ) : !creating && !record ? (
        <InlineAlert tone="error" title="Application unavailable">
          Reload the page or return to your commerces.
        </InlineAlert>
      ) : (
        <form onSubmit={submit} aria-busy={busy} className="flex flex-col gap-5">
          <FieldSet disabled={busy}>
            <Card>
              <CardHeader>
                <CardTitle>
                  <h2 className="font-semibold">Commerce details</h2>
                </CardTitle>
                <CardDescription>
                  WhatsApp is required and must include the country code.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="commerce-name">Commercial name</FieldLabel>
                    <Input
                      id="commerce-name"
                      required
                      maxLength={120}
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="commerce-whatsapp">Commerce WhatsApp</FieldLabel>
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
                      Country code and digits only, for example +5491112345678.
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
                        <h2 className="font-semibold">Branch {index + 1}</h2>
                      </CardTitle>
                      <Badge variant={branch.active ? "outline" : "secondary"}>
                        {branch.active ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    <CardDescription>
                      Existing branches are preserved. Deactivate a branch instead of deleting it.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <FieldGroup>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field>
                          <FieldLabel htmlFor={`branch-${index}-name`}>Branch name</FieldLabel>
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
                          <FieldLabel htmlFor={`branch-${index}-city`}>City</FieldLabel>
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
                            Free text for this local trial. A normalized city list is pending.
                          </FieldDescription>
                        </Field>
                      </div>

                      <Field>
                        <FieldLabel htmlFor={`branch-${index}-mode`}>Service mode</FieldLabel>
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
                                Storefront — public address required
                              </SelectItem>
                              <SelectItem value="delivery">
                                Delivery only — no private address required
                              </SelectItem>
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>

                      <Field>
                        <FieldLabel htmlFor={`branch-${index}-address`}>
                          {branch.mode === "storefront"
                            ? "Public address"
                            : "Public address (optional)"}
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
                            ? "Shown publicly with this branch."
                            : "Do not enter a private home address."}
                        </FieldDescription>
                      </Field>

                      <Field>
                        <FieldLabel htmlFor={`branch-${index}-whatsapp`}>
                          Branch WhatsApp (optional)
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
                            ? `Contact: ${branch.whatsapp}`
                            : `Uses the commerce WhatsApp: ${whatsapp || "enter it above"}`}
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
                            Active branch
                          </FieldLabel>
                          <FieldDescription>
                            Inactive branches do not offer availability.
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
              Add branch
            </Button>
          </FieldSet>

          <Card>
            <CardFooter className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                {creating
                  ? "The application stays pending until an administrator reviews it."
                  : "If a save conflicts, reload before retrying. Unsaved edits are discarded."}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {!creating ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="group"
                    disabled={busy}
                    onClick={() => window.location.reload()}
                  >
                    <MotionIcon icon={RefreshCwIcon} motion="refresh" data-icon="inline-start" />
                    Reload
                  </Button>
                ) : null}
                <SubmitButton
                  pending={busy}
                  icon={SaveIcon}
                  motion="save"
                  pendingLabel={creating ? "Submitting…" : "Saving…"}
                >
                  {creating ? "Submit application" : "Save changes"}
                </SubmitButton>
              </div>
            </CardFooter>
          </Card>
        </form>
      )}
    </AppShell>
  );
}
