"use client";

import { TabsList, TabsTrigger } from "@weeklyreport/ui/components/ui/sheet/tabs";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";

export function ReadinessSummary({
  readiness,
}: Readonly<{ readiness: Readonly<{ provider: string; features: string }> }>): JSX.Element {
  const t = useTranslations("adminOrg");
  return (
    <p
      role="status"
      aria-label={t("aiTab.readinessAria")}
      className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm"
    >
      <span>
        <span className="text-[var(--color-muted-foreground)]">{t("aiTab.providerLabel")} </span>
        <strong className="font-semibold text-[var(--color-foreground)]">
          {readiness.provider}
        </strong>
      </span>
      <span>
        <span className="text-[var(--color-muted-foreground)]">{t("aiTab.featuresLabel")} </span>
        <strong className="font-semibold text-[var(--color-foreground)]">
          {readiness.features}
        </strong>
      </span>
    </p>
  );
}

export function RetryAlert({
  message,
  isFetching,
  onRetry,
}: Readonly<{ message: string; isFetching: boolean; onRetry: () => void }>): JSX.Element {
  const t = useTranslations("adminOrg");
  const common = useTranslations("common");
  return (
    <div className="flex flex-wrap items-center gap-3" role="alert">
      <p className="text-sm text-[var(--color-destructive)]">{message}</p>
      <button
        type="button"
        className="btn-press min-h-[var(--touch-target-min)] rounded-[var(--radius-pill)] border border-[var(--color-border)] px-4 py-2 text-sm font-semibold text-[var(--color-foreground)] transition-colors hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] disabled:opacity-50"
        onClick={onRetry}
        disabled={isFetching}
      >
        {isFetching ? t("aiTab.retrying") : common("actions.retry")}
      </button>
    </div>
  );
}

export function AiTabsList(): JSX.Element {
  const t = useTranslations("adminOrg");
  return (
    <div className="min-w-0 max-w-full overflow-x-auto">
      <TabsList
        variant="line"
        className="grid w-full grid-cols-2 justify-start border-b border-[var(--color-border)] group-data-[orientation=horizontal]/tabs:h-auto sm:inline-flex sm:w-fit sm:min-w-max"
      >
        <TabsTrigger value="provider">{t("aiTab.tabProvider")}</TabsTrigger>
        <TabsTrigger value="features">{t("aiTab.tabFeatures")}</TabsTrigger>
      </TabsList>
    </div>
  );
}
