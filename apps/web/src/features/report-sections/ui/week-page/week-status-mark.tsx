import type { CanonicalStatus, UnbackedMark } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { statusDotClassName, statusLabel } from "../../../../shared/lib/status/status-presentation";

export interface WeekStatusMarkProps {
  readonly status: CanonicalStatus;
  readonly unbackedMark?: UnbackedMark | null | undefined;
}

const MARK_STATUS = { red: "blocked", yellow: "at-risk" } as const satisfies Record<
  UnbackedMark,
  CanonicalStatus
>;

// A mark counts for nothing without its risk, so the lead must see it said aloud
// unless the product already stands at that status or a worse one.
function isMarkHidden(status: CanonicalStatus, mark: UnbackedMark): boolean {
  return status === "blocked" || status === MARK_STATUS[mark];
}

/** A dot and a word for every status; a mark without a risk replaces the word it lost. */
export function WeekStatusMark({ status, unbackedMark }: WeekStatusMarkProps): JSX.Element {
  const locale = useAppLocale();
  const t = useTranslations("leadOverview");
  if (unbackedMark != null && !isMarkHidden(status, unbackedMark))
    return (
      <span className="inline-flex min-w-0 items-center gap-1.5 text-compact text-muted-foreground">
        <span
          aria-hidden="true"
          className={`size-2 shrink-0 rounded-full ${statusDotClassName(MARK_STATUS[unbackedMark])}`}
        />
        <span>{t(`mark.${unbackedMark}`)}</span>
      </span>
    );
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-compact text-muted-foreground">
      <span
        aria-hidden="true"
        className={`size-2 shrink-0 rounded-full ${statusDotClassName(status)}`}
      />
      <span>{statusLabel(status, "screen", locale)}</span>
      {unbackedMark == null ? null : <span className="sr-only"> {t(`mark.${unbackedMark}`)}</span>}
    </span>
  );
}
