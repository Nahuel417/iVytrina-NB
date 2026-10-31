import type { ReactNode } from "react";
import { AlertCircleIcon, CheckCircle2Icon, InfoIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { cn } from "~/lib/utils";

type InlineAlertProps = {
  tone?: "info" | "success" | "error";
  title?: string;
  children: ReactNode;
  className?: string;
};

const toneConfig = {
  info: {
    icon: InfoIcon,
    className: "border-border bg-card text-card-foreground",
  },
  success: {
    icon: CheckCircle2Icon,
    className: "border-primary/20 bg-accent/70 text-accent-foreground",
  },
  error: {
    icon: AlertCircleIcon,
    className: "border-destructive/25 bg-destructive/5 text-destructive",
  },
};

export function InlineAlert({ tone = "info", title, children, className }: InlineAlertProps) {
  const config = toneConfig[tone];
  const Icon = config.icon;
  return (
    <Alert
      role={tone === "error" ? "alert" : "status"}
      aria-live={tone === "error" ? "assertive" : "polite"}
      className={cn("items-start", config.className, className)}
    >
      <Icon aria-hidden="true" />
      {title ? <AlertTitle>{title}</AlertTitle> : null}
      <AlertDescription className={tone === "error" ? "text-destructive/90" : undefined}>
        {children}
      </AlertDescription>
    </Alert>
  );
}
