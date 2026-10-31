import type { LucideIcon, LucideProps } from "lucide-react";
import { cn } from "~/lib/utils";

export type IconMotion =
  | "create"
  | "edit"
  | "save"
  | "approve"
  | "reject"
  | "reopen"
  | "refresh"
  | "navigate"
  | "back"
  | "logout"
  | "open"
  | "close"
  | "download"
  | "upload"
  | "copy";

type MotionIconProps = LucideProps & {
  icon: LucideIcon;
  motion: IconMotion;
};

export function MotionIcon({ icon: Icon, motion, className, ...props }: MotionIconProps) {
  return (
    <Icon
      aria-hidden="true"
      data-motion={motion}
      className={cn("size-4 shrink-0", className)}
      {...props}
    />
  );
}
