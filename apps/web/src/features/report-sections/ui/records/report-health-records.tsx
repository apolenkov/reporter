import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import {
  stageDisplayList,
  stageDisplayName,
} from "../../../../shared/lib/format/stage/stage-label";
import { SlideStatusBadge } from "../../../../shared/ui/feedback/slide-status-badge";
import type { ReportHealthUnit } from "../../model/lead-submit-readiness/report-health-pulse";

export function HealthStageList({ unit }: { readonly unit: ReportHealthUnit }): JSX.Element | null {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  if (unit.stages.length === 0) return null;
  return (
    <ul
      aria-label={t("hl.as", { name: unit.name })}
      className="mt-4 grid min-w-0 gap-2 sm:grid-cols-2 lg:grid-cols-3"
    >
      {unit.stages.map((stage) => (
        <li
          key={stage.name}
          className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] p-2 text-sm"
        >
          <span className="min-w-0 break-words">{stageDisplayName(stage.name, locale)}</span>
          <SlideStatusBadge status={stage.status} labelVariant="screen" />
        </li>
      ))}
    </ul>
  );
}

function RiskDetail({ term, text }: { readonly term: string; readonly text: string | undefined }) {
  const t = useTranslations("leadOverview");
  // An empty text is as absent as a missing one.
  const missing = !text;
  return (
    <div>
      <dt className="font-semibold">{term}</dt>
      <dd className="whitespace-pre-wrap">{missing ? t("hl.np") : text}</dd>
    </div>
  );
}

function RiskCard({ risk }: { readonly risk: ReportHealthUnit["risks"][number] }) {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  return (
    <div className="min-w-0 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <SlideStatusBadge status={risk.severity} labelVariant="screen" />
        <span className="break-words text-xs text-[var(--color-muted-foreground)]">
          {stageDisplayList(risk.locations, locale)}
        </span>
      </div>
      <dl className="space-y-2 break-words text-sm">
        <RiskDetail term={t("hl.c")} text={risk.description} />
        <RiskDetail term={t("sh.i")} text={risk.impact} />
        <RiskDetail term={t("sh.m")} text={risk.mitigation} />
      </dl>
    </div>
  );
}

export function HealthRiskList({
  risks,
}: {
  readonly risks: ReportHealthUnit["risks"];
}): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <div className="mt-4 space-y-3">
      <h5 className="text-sm font-semibold">{t("sh.rb")}</h5>
      {risks.length === 0 ? (
        <p className="text-sm text-[var(--color-muted-foreground)]">{t("hl.rd")}</p>
      ) : (
        risks.map((risk) => <RiskCard key={risk.id} risk={risk} />)
      )}
    </div>
  );
}
