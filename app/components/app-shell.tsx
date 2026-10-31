import type { ReactNode } from "react";
import { Link } from "react-router";
import { AppleIcon, ArrowLeftIcon } from "lucide-react";
import { MotionIcon } from "~/components/motion-icon";
import { cn } from "~/lib/utils";

type AppShellProps = {
  children: ReactNode;
  width?: "narrow" | "default" | "wide";
  backTo?: string;
  backLabel?: string;
  actions?: ReactNode;
  center?: boolean;
};

const widths = {
  narrow: "max-w-md",
  default: "max-w-3xl",
  wide: "max-w-5xl",
};

export function AppShell({
  children,
  width = "default",
  backTo,
  backLabel = "Back",
  actions,
  center = false,
}: AppShellProps) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="group flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <AppleIcon aria-hidden="true" className="size-4" />
            </span>
            <span className="text-sm font-semibold tracking-tight sm:text-base">
              Apple Marketplace
            </span>
          </Link>
          {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
        </div>
      </header>

      <main
        className={cn(
          "mx-auto w-full flex-1 px-4 py-8 sm:px-6 lg:py-12",
          widths[width],
          center && "flex items-center justify-center py-10 lg:py-16",
        )}
      >
        <div className={cn("w-full", center && "max-w-md")}>
          {backTo ? (
            <Link
              to={backTo}
              className="group mb-6 inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
            >
              <MotionIcon icon={ArrowLeftIcon} motion="back" />
              {backLabel}
            </Link>
          ) : null}
          {children}
        </div>
      </main>

      <footer className="mx-auto w-full max-w-5xl px-4 pb-8 sm:px-6">
        <p className="text-xs text-muted-foreground">
          Local development preview. No real emails, public listings or payments.
        </p>
      </footer>
    </div>
  );
}
