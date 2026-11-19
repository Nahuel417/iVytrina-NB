import type { ReactNode } from "react";
import { AlertCircleIcon, CheckCircle2Icon, InfoIcon, TriangleAlertIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { cn } from "~/lib/utils";

type InlineAlertProps = {
  tone?: "info" | "success" | "warning" | "error";
  title?: string;
  children: ReactNode;
  className?: string;
};

const toneConfig = {
  info: {
    icon: InfoIcon,
    className: "border-info/25 bg-info/5 text-info",
  },
  success: {
    icon: CheckCircle2Icon,
    className: "border-success/25 bg-success/5 text-success",
  },
  warning: {
    icon: TriangleAlertIcon,
    className: "border-warning/25 bg-warning/5 text-warning",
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
      <AlertDescription className={tone === "info" ? undefined : "text-current"}>
        {children}
      </AlertDescription>
    </Alert>
  );
}
