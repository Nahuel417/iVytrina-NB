import { BadgeCheckIcon, CircleXIcon, Clock3Icon } from "lucide-react";
import { Badge } from "~/components/ui/badge";
import { cn } from "~/lib/utils";
import type { Commerce } from "~/lib/commerce";

const statusConfig = {
  pending: {
    label: "Pending review",
    icon: Clock3Icon,
    className: "border-border bg-secondary text-secondary-foreground",
  },
  approved: {
    label: "Approved",
    icon: BadgeCheckIcon,
    className: "border-primary/25 bg-accent text-accent-foreground",
  },
  rejected: {
    label: "Rejected",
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
