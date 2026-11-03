import type { LucideIcon } from "lucide-react";
import { BadgeCheckIcon, CircleXIcon, Clock3Icon } from "lucide-react";
import { Badge } from "~/components/ui/badge";
import { cn } from "~/lib/utils";
import type { Commerce } from "~/lib/commerce";

const statusConfig = {
  pending: {
    label: "Pendiente de revisión",
    icon: Clock3Icon,
    className: "border-warning/25 bg-warning/5 text-warning",
  },
  approved: {
    label: "Aprobado",
    icon: BadgeCheckIcon,
    className: "border-success/25 bg-success/5 text-success",
  },
  rejected: {
    label: "Rechazado",
    icon: CircleXIcon,
    className: "border-destructive/25 bg-destructive/5 text-destructive",
  },
} satisfies Record<
  Commerce["status"],
  { label: string; icon: typeof Clock3Icon; className: string }
>;

export function StatusBadge({ status, className }: { status: Commerce["status"]; className?: string }) {
  const config = statusConfig[status];
  const Icon = config.icon;
  return (
    <Badge variant="outline" className={cn("gap-1.5 font-medium", config.className, className)}>
      <Icon aria-hidden="true" className="size-3.5" />
      {config.label}
    </Badge>
  );
}
