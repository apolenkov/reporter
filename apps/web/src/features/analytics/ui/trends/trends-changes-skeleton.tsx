"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";

// The history card owns the visible placeholder; keep the loading announcement
// for the existing page without reserving a second card that would disappear.
export function TrendsChangesSkeleton(): JSX.Element {
  const t = useTranslations("headDashboard");
  return (
    <span
      role="status"
      aria-busy="true"
      aria-label={t("trends.loadingChangesAria")}
      data-testid="trends-changes-skeleton"
      className="sr-only"
    />
  );
}
