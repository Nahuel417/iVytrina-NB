import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useRouteLoaderData } from "react-router";
import {
  AppleIcon,
  ChevronLeftIcon,
  HomeIcon,
  InboxIcon,
  MailIcon,
  PlusIcon,
  ShieldCheckIcon,
  StoreIcon,
  UserRoundIcon,
  type LucideIcon,
} from "lucide-react";
import { MotionIcon, type IconMotion } from "~/components/motion-icon";
import { cn } from "~/lib/utils";

type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  motion: IconMotion;
  end?: boolean;
  match?: (pathname: string) => boolean;
};

const primary: NavItem[] = [
  { to: "/", label: "Inicio", icon: HomeIcon, motion: "navigate", end: true },
  {
    to: "/commerces/new",
    label: "Solicitar un comercio",
    icon: PlusIcon,
    motion: "create",
    end: true,
    match: (path) => path === "/commerces" || path === "/commerces/new",
  },
  {
    to: "/commerces/mine",
    label: "Mis comercios",
    icon: StoreIcon,
    motion: "navigate",
    end: true,
    match: (path) =>
      path === "/commerces/mine" ||
      (path.startsWith("/commerces/") && path !== "/commerces" && path !== "/commerces/new"),
  },
];

const admin: NavItem[] = [
  {
    to: "/admin/requests",
    label: "Solicitudes",
    icon: InboxIcon,
    motion: "navigate",
    match: (path) => path === "/admin/requests" || path.startsWith("/admin/requests/"),
  },
  { to: "/admin/applications", label: "Comercios", icon: ShieldCheckIcon, motion: "navigate", end: true },
];

const account = (showMailbox: boolean): NavItem[] => [
  {
    to: "/auth/login",
    label: "Cuenta",
    icon: UserRoundIcon,
    motion: "navigate",
    end: true,
    match: (path) => path.startsWith("/auth/"),
  },
  ...(showMailbox
    ? [{ to: "/local-mailbox", label: "Buzón local", icon: MailIcon, motion: "navigate" as const, end: true }]
    : []),
];

function useMailboxVisible() {
  return useRouteLoaderData<{ mailbox?: boolean }>("root")?.mailbox ?? false;
}

export function Brand({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <Link
      to="/"
      aria-label="iVytrina — Inicio"
      className={cn(
        "group flex items-center rounded-md focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring",
        collapsed ? "justify-center gap-0" : "gap-2.5",
      )}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <AppleIcon aria-hidden="true" className="size-4" />
      </span>
      <span
        className={cn(
          "truncate text-sm font-semibold tracking-tight transition-[opacity,width] duration-300 motion-reduce:transition-none sm:text-base",
          collapsed ? "w-0 opacity-0" : "opacity-100",
        )}
      >
        iVytrina
      </span>
    </Link>
  );
}

function NavLinkItem({
  item,
  onNavigate,
  collapsed,
}: {
  item: NavItem;
  onNavigate?: () => void;
  collapsed: boolean;
}) {
  const Icon = item.icon;
  const location = useLocation();
  const forcedActive = item.match ? item.match(location.pathname) : null;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      aria-label={item.label}
      title={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        cn(
          "group flex items-center rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring",
          collapsed ? "justify-center px-0 py-2" : "gap-3 px-3 py-2",
          (forcedActive ?? isActive)
            ? "bg-accent text-accent-foreground"
            : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
        )
      }
    >
      <MotionIcon icon={Icon} motion={item.motion} />
      <span
        className={cn(
          "truncate transition-[opacity,width] duration-300 motion-reduce:transition-none",
          collapsed ? "w-0 opacity-0" : "opacity-100",
        )}
      >
        {item.label}
      </span>
    </NavLink>
  );
}

function NavGroup({
  items,
  onNavigate,
  collapsed,
}: {
  items: NavItem[];
  onNavigate?: () => void;
  collapsed: boolean;
}) {
  return (
    <ul className="flex flex-col gap-1">
      {items.map((item) => (
        <li key={item.to}>
          <NavLinkItem item={item} onNavigate={onNavigate} collapsed={collapsed} />
        </li>
      ))}
    </ul>
  );
}

function AdminGroup({
  superadmin,
  onNavigate,
  collapsed,
}: {
  superadmin: boolean;
  onNavigate?: () => void;
  collapsed: boolean;
}) {
  if (!superadmin) return null;
  return (
    <>
      {collapsed ? (
        <div className="my-3 border-t" aria-hidden="true" />
      ) : (
        <p className="mt-5 mb-2 px-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Administración
        </p>
      )}
      <NavGroup items={admin} onNavigate={onNavigate} collapsed={collapsed} />
    </>
  );
}

const STORAGE_KEY = "ivytrina.sidebar.collapsed";

export function SideNavigation({ superadmin }: { superadmin: boolean }) {
  const [collapsed, setCollapsed] = useState(false);
  const mailbox = useMailboxVisible();

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(STORAGE_KEY) === "1");
    } catch {
      // Storage may be unavailable; keep the sidebar expanded.
    }
  }, []);

  function toggle() {
    setCollapsed((value) => {
      const next = !value;
      try {
        localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Preference is optional; the current session still works.
      }
      return next;
    });
  }

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-screen shrink-0 flex-col border-r bg-card transition-[width] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none lg:flex",
        collapsed ? "w-[4.5rem]" : "w-64",
      )}
    >
      <div className={cn("flex h-16 items-center", collapsed ? "justify-center px-2" : "px-4")}>
        <Brand collapsed={collapsed} />
        <button
          type="button"
          onClick={toggle}
          aria-label={collapsed ? "Expandir barra lateral" : "Contraer barra lateral"}
          aria-expanded={!collapsed}
          aria-controls="sidebar-nav"
          title={collapsed ? "Expandir barra lateral" : "Contraer barra lateral"}
          className="absolute -right-4 top-1/2 z-10 flex size-8 -translate-y-1/2 items-center justify-center rounded-full border bg-card text-muted-foreground shadow-sm transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          <ChevronLeftIcon
            aria-hidden="true"
            className={cn(
              "size-4 transition-transform duration-300 motion-reduce:transition-none",
              collapsed && "rotate-180",
            )}
          />
        </button>
      </div>

      <nav
        id="sidebar-nav"
        aria-label="Navegación principal"
        className={cn("flex flex-1 flex-col overflow-y-auto pb-4", collapsed ? "px-2" : "px-3")}
      >
        <NavGroup items={primary} collapsed={collapsed} />
        <AdminGroup superadmin={superadmin} collapsed={collapsed} />
        <div className="mt-auto flex flex-col gap-1 pt-4">
          <div className="mb-2 border-t" />
          <NavGroup items={account(mailbox)} collapsed={collapsed} />
        </div>
      </nav>
    </aside>
  );
}

export function MobileNavigation({
  superadmin,
  onNavigate,
}: {
  superadmin: boolean;
  onNavigate: () => void;
}) {
  const mailbox = useMailboxVisible();
  return (
    <div id="mobile-nav" className="border-b bg-card px-3 py-3 lg:hidden">
      <nav aria-label="Navegación principal">
        <NavGroup items={primary} onNavigate={onNavigate} collapsed={false} />
        <AdminGroup superadmin={superadmin} onNavigate={onNavigate} collapsed={false} />
        <div className="mt-4 flex flex-col gap-1 border-t pt-3">
          <NavGroup items={account(mailbox)} onNavigate={onNavigate} collapsed={false} />
        </div>
      </nav>
    </div>
  );
}
