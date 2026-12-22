import { cn } from "@weeklyreport/ui/lib/utils";
import type { JSX } from "react";

/**
 * Placeholder shimmer block for loading states.
 */
function Skeleton({ className, ...props }: Readonly<React.ComponentProps<"div">>): JSX.Element {
  return (
    <div
      data-slot="skeleton"
      className={cn("skeleton max-w-full rounded-md", className)}
      {...props}
    />
  );
}

export { Skeleton };
