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
    throw new Response("Not found", { status: 404 });
  return null;
}
export const headers = () => ({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
export const meta = () => [
  { title: "Local test mailbox" },
  { name: "referrer", content: "no-referrer" },
];

type Message = { email: string; kind: string; url: string };
type Notice = { text: string; tone: "info" | "success" | "error" };

export default function Mailbox() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [notice, setNotice] = useState<Notice>({
    text: "Load messages to view local verification and recovery links.",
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
          ? "Messages loaded. Links expire; request a new one if needed."
          : "No recent messages. Register or request password recovery first.",
        tone: data.length ? "success" : "info",
      });
    } catch {
      setNotice({
        text: "Mailbox unavailable. Run pnpm auth:setup and use the development server on 127.0.0.1.",
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell backTo="/auth/login" backLabel="Back to sign in">
      <PageHeader
        title="Local test mailbox"
        description="Verification and recovery links for local testing only. No real email is sent."
        actions={
          <Button type="button" className="group" disabled={busy} onClick={() => void load()}>
            {busy ? (
              <RefreshCwIcon aria-hidden="true" className="animate-spin" data-icon="inline-start" />
            ) : (
              <MotionIcon icon={RefreshCwIcon} motion="refresh" data-icon="inline-start" />
            )}
            {busy ? "Loading…" : loaded ? "Reload messages" : "Load messages"}
          </Button>
        }
      />

      <InlineAlert tone="info" title="Development only" className="mb-5">
        Anyone with access to this computer can read these links. Never use real credentials or
        expose this server to a network.
      </InlineAlert>

      <InlineAlert tone={notice.tone} className="mb-5">
        {notice.text}
      </InlineAlert>

      {busy && !loaded ? (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading messages">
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
          <span className="sr-only">Loading messages…</span>
        </div>
      ) : loaded && messages.length === 0 ? (
        <EmptyState
          icon={InboxIcon}
          title="No messages yet"
          description="Register an account or request a password recovery to generate a local message."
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
                      {message.kind === "verification" ? "Email verification" : "Password recovery"}
                    </span>
                  </CardTitle>
                  <CardDescription>
                    Local test message. Open the link to continue the flow.
                  </CardDescription>
                </CardHeader>
                <CardFooter className="justify-end">
                  <Button asChild variant="outline" className="group">
                    <a href={message.url} referrerPolicy="no-referrer">
                      {message.kind === "verification" ? "Confirm email" : "Reset password"}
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
