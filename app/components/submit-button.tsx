import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { MotionIcon, type IconMotion } from "~/components/motion-icon";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";

type SubmitButtonProps = React.ComponentProps<typeof Button> & {
  pending?: boolean;
  icon?: LucideIcon;
  motion?: IconMotion;
  pendingLabel?: string;
  children: ReactNode;
};

export function SubmitButton({
  pending = false,
  icon,
  motion = "save",
  pendingLabel,
  children,
  className,
  disabled,
  ...props
}: SubmitButtonProps) {
  return (
    <Button
      type="submit"
      aria-busy={pending}
      disabled={pending || disabled}
      className={cn("group", className)}
      {...props}
    >
      {pending ? (
        <Spinner aria-hidden="true" data-icon="inline-start" />
      ) : icon ? (
        <MotionIcon icon={icon} motion={motion} data-icon="inline-start" />
      ) : null}
      {pending ? pendingLabel ?? children : children}
    </Button>
  );
}
