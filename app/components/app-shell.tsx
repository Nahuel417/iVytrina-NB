import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { ArrowLeftIcon, MenuIcon, XIcon } from "lucide-react";
import { MotionIcon } from "~/components/motion-icon";
import { Brand, MobileNavigation, SideNavigation } from "~/components/site-nav";
import { isSuperadmin } from "~/lib/roles";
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

type SessionResponse = { user?: { role?: string } } | null;

export function AppShell({
  children,
  width = "default",
  backTo,
  backLabel = "Volver",
  actions,
  center = false,
}: AppShellProps) {
  const location = useLocation();
  const [superadmin, setSuperadmin] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/auth/get-session", { signal: controller.signal, cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        const session = data as SessionResponse;
        if (!controller.signal.aborted) setSuperadmin(isSuperadmin(session?.user?.role));
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  return (
    <div className="flex min-h-screen">
      <a
        href="#contenido"
        className="absolute left-4 top-4 z-50 -translate-y-24 rounded-lg bg-card px-4 py-2 text-sm font-medium text-primary shadow-sm focus:translate-y-0 focus:outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        Saltar al contenido
      </a>

      <SideNavigation superadmin={superadmin} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur lg:hidden">
          <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
            <Brand />
            <div className="flex items-center gap-2">
              {actions}
              <button
                type="button"
                ref={menuButton}
                aria-expanded={menuOpen}
                aria-controls="mobile-nav"
                aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
                onClick={() => setMenuOpen((value) => !value)}
                className="inline-flex size-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
              >
                {menuOpen ? <XIcon aria-hidden="true" className="size-5" /> : <MenuIcon aria-hidden="true" className="size-5" />}
              </button>
            </div>
          </div>
        </header>

        {menuOpen ? (
          <MobileNavigation superadmin={superadmin} onNavigate={() => setMenuOpen(false)} />
        ) : null}

        <main
          id="contenido"
          tabIndex={-1}
          className={cn(
            "mx-auto w-full flex-1 px-4 py-8 sm:px-6 lg:px-8 lg:py-12",
            widths[width],
            center && "flex items-center justify-center py-10 lg:py-16",
          )}
        >
          <div className={cn("w-full", center && "max-w-md")}>
            {backTo ? (
              <Link
                to={backTo}
                className="group mb-6 inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
              >
                <MotionIcon icon={ArrowLeftIcon} motion="back" />
                {backLabel}
              </Link>
            ) : null}
            {children}
          </div>
        </main>

        <footer className="mx-auto w-full max-w-5xl px-4 pb-8 sm:px-6 lg:px-8">
          <p className="text-xs text-muted-foreground">
            Vista previa de desarrollo local. Sin correos reales, publicaciones públicas ni pagos.
          </p>
        </footer>
      </div>
    </div>
  );
}
