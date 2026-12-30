import type { JSX, ReactNode } from "react";

import { HintTooltip } from "../../../../shared/ui/report-shell/reason-tooltip";
import { useOverviewLayout } from "../week-page/overview-layout-context";

export function StaticStatusIcon({
  label,
  hint = label,
  children,
}: {
  readonly label: string;
  readonly hint?: string;
  readonly children: ReactNode;
}): JSX.Element {
  const weekly = useOverviewLayout() === "week-page";
  const icon = (
    <span
      data-week-static-status=""
      role="img"
      aria-label={weekly ? hint : label}
      className="inline-flex min-h-[var(--touch-target-min)] min-w-[var(--touch-target-min)] items-center justify-center"
    >
      {children}
    </span>
  );
  if (!weekly) return icon;
  return <HintTooltip content={hint}>{icon}</HintTooltip>;
}
