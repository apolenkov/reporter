import type { PeriodStatus } from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import type { JSX } from "react";

import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";

export interface ViewerAuthority {
  readonly stateLabel: string;
  readonly workingBanner: string | null;
}

export function deriveViewerAuthority(
  periodStatus: PeriodStatus,
  locale: AppLocale = "en",
): ViewerAuthority {
  const t = createTranslatorFor(locale, "headReports");
  if (periodStatus === "open") {
    return {
      stateLabel: t("viewer.stateDraft"),
      workingBanner: t("viewer.workingBanner"),
    };
  }
  if (periodStatus === "reopened") {
    return {
      stateLabel: t("viewer.stateReopened"),
      workingBanner: t("viewer.workingBanner"),
    };
  }
  return {
    stateLabel: t("viewer.statePublished"),
    workingBanner: null,
  };
}

export function ViewerAuthorityLabel({
  authority,
}: {
  readonly authority: ViewerAuthority;
}): JSX.Element {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {authority.workingBanner ? (
        <span className="text-sm font-medium text-[var(--color-muted-foreground)]">
          {authority.workingBanner}
        </span>
      ) : null}
      <Badge
        tone="plain"
        className="bg-[var(--color-surface-hover)] px-2.5 py-1 text-[var(--color-primary)]"
      >
        {authority.stateLabel}
      </Badge>
    </div>
  );
}
