import type { ReactNode } from "react";
import type { JSX } from "react";

export function StaticStatusIcon({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <span
      role="img"
      aria-label={label}
      className="inline-flex min-h-[var(--touch-target-min)] min-w-[var(--touch-target-min)] items-center justify-center"
    >
      {children}
    </span>
  );
}
