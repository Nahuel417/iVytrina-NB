import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import {
  InboxIcon,
  KeyRoundIcon,
  LogInIcon,
  LogOutIcon,
  SendIcon,
  ShieldCheckIcon,
  StoreIcon,
  UserPlusIcon,
  UserRoundIcon,
} from "lucide-react";
import { AppShell } from "~/components/app-shell";
import { InlineAlert } from "~/components/inline-alert";
import { MotionIcon } from "~/components/motion-icon";
import { SubmitButton } from "~/components/submit-button";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import { Skeleton } from "~/components/ui/skeleton";
import type { Route } from "./+types/auth";

export function loader({ request }: Route.LoaderArgs) {
  if (!import.meta.env.DEV || new URL(request.url).hostname !== "127.0.0.1") {
    throw new Response("Not found", { status: 404 });
  }
  return null;
}

export const headers = () => ({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
export const meta = () => [
  { title: "Local account | Apple Marketplace" },
  { name: "referrer", content: "no-referrer" },
];

type Session = { user: { name: string; email: string; role: string } } | null;
type Notice = { text: string; tone: "info" | "success" | "error" };

const modes = {
  register: {
    title: "Create an account",
    description: "Confirm your email in the local mailbox before signing in.",
    icon: UserPlusIcon,
    motion: "create" as const,
    pendingLabel: "Creating account…",
  },
  login: {
    title: "Sign in",
    description: "Use your local account to manage your commerces.",
    icon: LogInIcon,
    motion: "navigate" as const,
    pendingLabel: "Signing in…",
  },
  forgot: {
    title: "Recover your password",
    description: "We will place a recovery link in the local test mailbox.",
    icon: SendIcon,
    motion: "navigate" as const,
    pendingLabel: "Sending…",
  },
  reset: {
    title: "Set a new password",
    description: "Choose a new password with at least 12 characters.",
    icon: KeyRoundIcon,
    motion: "save" as const,
    pendingLabel: "Updating…",
  },
};

export default function LocalAccount() {
  const location = useLocation();
  const mode = (
    location.pathname.endsWith("/register")
      ? "register"
      : location.pathname.endsWith("/forgot")
        ? "forgot"
        : location.pathname.endsWith("/reset")
          ? "reset"
          : "login"
  ) as keyof typeof modes;
  const config = modes[mode];
  const [session, setSession] = useState<Session>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/auth/get-session")
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => setSession(data as Session))
      .catch(() => setSession(null))
      .finally(() => setSessionLoaded(true));
  }, []);

  async function call(path: string, body: Record<string, string>) {
    const response = await fetch(`/api/auth/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      if (response.status === 429)
        throw new Error("Too many attempts. Wait a minute and try again.");
      if (response.status === 403)
        throw new Error("Confirm your email in the local mailbox before signing in.");
      throw new Error(
        "The request could not be completed. Check your details and local setup, then try again.",
      );
    }
    return response.json();
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setNotice(null);
    try {
      const email = String(data.get("email") ?? "");
      const password = String(data.get("password") ?? "");
      if (mode === "register") {
        await call("sign-up/email", { name: String(data.get("name")), email, password });
        setNotice({
          text: "Registration received. Check the local mailbox to confirm your email before signing in.",
          tone: "success",
        });
      } else if (mode === "forgot") {
        await call("request-password-reset", {
          email,
          redirectTo: `${window.location.origin}/auth/reset`,
        });
        setNotice({
          text: "If this account exists, a recovery link is available in the local mailbox.",
          tone: "info",
        });
      } else if (mode === "reset") {
        const token = new URLSearchParams(window.location.search).get("token");
        if (!token) throw new Error("This recovery link is missing or invalid. Request a new link.");
        await call("reset-password", { token, newPassword: password });
        window.history.replaceState(null, "", "/auth/reset");
        setNotice({ text: "Password updated. Sign in with your new password.", tone: "success" });
      } else {
        await call("sign-in/email", { email, password });
        const response = await fetch("/api/auth/get-session");
        setSession(await response.json());
        setNotice({ text: "You are signed in.", tone: "success" });
      }
      form.reset();
    } catch (error) {
      setNotice({
        text: error instanceof Error ? error.message : "Please try again later.",
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setNotice(null);
    try {
      await call("sign-out", {});
      setSession(null);
      setNotice({ text: "You are signed out.", tone: "success" });
    } catch {
      setNotice({ text: "Sign-out failed. Try again.", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell width="narrow" center>
      <Card>
        <CardHeader>
          <CardTitle>
            <h1 className="text-2xl font-semibold tracking-tight">{config.title}</h1>
          </CardTitle>
          <CardDescription>{config.description}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            Local development only. No real emails are sent. Google sign-in is not configured yet.
          </p>

          {!sessionLoaded ? (
            <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading account">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-32" />
              <span className="sr-only">Loading account…</span>
            </div>
          ) : session ? (
            <section aria-label="Current session" className="flex flex-col gap-4">
              <div className="flex items-center gap-3 rounded-lg border bg-muted/40 p-3">
                <span className="flex size-10 items-center justify-center rounded-full bg-accent text-accent-foreground">
                  <UserRoundIcon aria-hidden="true" className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{session.user.name}</p>
                  <p className="truncate text-sm text-muted-foreground">{session.user.email}</p>
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                Role: <span className="font-medium text-foreground">{session.user.role}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                <Button asChild className="group">
                  <Link to="/commerces">
                    <MotionIcon icon={StoreIcon} motion="navigate" data-icon="inline-start" />
                    My commerces
                  </Link>
                </Button>
                {session.user.role === "admin" ? (
                  <Button asChild variant="outline" className="group">
                    <Link to="/admin/applications">
                      <MotionIcon icon={ShieldCheckIcon} motion="navigate" data-icon="inline-start" />
                      Review applications
                    </Link>
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  className="group"
                  disabled={busy}
                  onClick={() => void signOut()}
                >
                  <MotionIcon icon={LogOutIcon} motion="logout" data-icon="inline-start" />
                  Sign out
                </Button>
              </div>
            </section>
          ) : (
            <form key={mode} onSubmit={submit} className="flex flex-col gap-4">
              <FieldGroup>
                {mode === "register" ? (
                  <Field>
                    <FieldLabel htmlFor="auth-name">Name</FieldLabel>
                    <Input id="auth-name" name="name" autoComplete="name" required maxLength={100} />
                  </Field>
                ) : null}
                {mode !== "reset" ? (
                  <Field>
                    <FieldLabel htmlFor="auth-email">Email</FieldLabel>
                    <Input
                      id="auth-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                    />
                  </Field>
                ) : null}
                {mode !== "forgot" ? (
                  <Field>
                    <FieldLabel htmlFor="auth-password">Password</FieldLabel>
                    <Input
                      id="auth-password"
                      name="password"
                      type="password"
                      minLength={12}
                      maxLength={128}
                      autoComplete={mode === "login" ? "current-password" : "new-password"}
                      required
                    />
                    <FieldDescription>
                      Use at least 12 characters.
                    </FieldDescription>
                  </Field>
                ) : null}
                <SubmitButton
                  pending={busy}
                  icon={config.icon}
                  motion={config.motion}
                  pendingLabel={config.pendingLabel}
                  className="w-full"
                >
                  {config.title}
                </SubmitButton>
              </FieldGroup>
            </form>
          )}

          {notice ? <InlineAlert tone={notice.tone}>{notice.text}</InlineAlert> : null}
        </CardContent>
        <CardFooter className="justify-center">
          <nav aria-label="Account navigation" className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm">
            <Link className="font-medium text-primary underline-offset-4 hover:underline" to="/auth/login" onClick={() => setNotice(null)}>
              Sign in
            </Link>
            <Link className="font-medium text-primary underline-offset-4 hover:underline" to="/auth/register" onClick={() => setNotice(null)}>
              Create account
            </Link>
            <Link className="font-medium text-primary underline-offset-4 hover:underline" to="/auth/forgot" onClick={() => setNotice(null)}>
              Recover password
            </Link>
            <Link className="group inline-flex items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline" to="/local-mailbox">
              <MotionIcon icon={InboxIcon} motion="navigate" className="size-3.5" />
              Local mailbox
            </Link>
          </nav>
        </CardFooter>
      </Card>
    </AppShell>
  );
}
