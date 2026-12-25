import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";

export function ColumnHeading({
  id,
  label,
  description,
  period,
}: {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly period: string | null;
}): JSX.Element {
  const tc = useTranslations("common");
  return (
    <div
      id={id}
      className="min-w-0 border-l border-[var(--color-border-subtle)] px-4 py-3 first:border-l-0"
    >
      <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--color-muted-foreground)]">
        {label}
      </h3>
      <p className="mt-0.5 truncate text-xs text-[var(--color-foreground)]">
        {period ?? tc("periodUnavailable")}
      </p>
      <p className="text-compact text-muted-foreground">{description}</p>
    </div>
  );
}

export function StepsList(): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <ol
      aria-label={t("ov.sl")}
      className="mb-3 flex list-decimal flex-wrap gap-x-8 gap-y-1 rounded-md bg-muted py-2 pl-8 pr-3 text-sm"
    >
      <li>{t("ov.s1")}</li>
      <li>{t("ov.s2")}</li>
      <li>{t("ov.s3")}</li>
      <li>{t("ov.s4")}</li>
    </ol>
  );
}

/** `awaitsAssignment`: the lead is editing and an administrator has to act first. */
export function UnitsEmptyState({
  awaitsAssignment,
}: {
  readonly awaitsAssignment: boolean;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <EmptyState
      size="compact"
      title={t(awaitsAssignment ? "ov.na" : "ov.e")}
      description={awaitsAssignment ? t("ov.nh") : undefined}
    />
  );
}
