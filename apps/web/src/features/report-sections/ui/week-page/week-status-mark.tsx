import type { CanonicalStatus } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useAppLocale } from "../../../../i18n/provider";
import { statusDotClassName, statusLabel } from "../../../../shared/lib/status/status-presentation";

/** A dot and a word. The status follows the risks of the card; nobody picks it. */
export function WeekStatusMark({ status }: { readonly status: CanonicalStatus }): JSX.Element {
  const locale = useAppLocale();
  return (
    <span className="inline-flex min-h-8 min-w-0 items-center gap-1.5 text-compact text-muted-foreground">
      <span
        aria-hidden="true"
        className={`size-2 shrink-0 rounded-full ${statusDotClassName(status)}`}
      />
      <span>{statusLabel(status, "screen", locale)}</span>
    </span>
  );
}
