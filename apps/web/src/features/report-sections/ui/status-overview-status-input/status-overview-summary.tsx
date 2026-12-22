import { type JSX, type ReactNode, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { stageDisplayName } from "../../../../shared/lib/format/stage-label";
import {
  statusDotClassName,
  statusLabel,
  statusToneClassName,
} from "../../../../shared/lib/status/status-presentation";
import { UnbackedMarkNote } from "../../../../shared/ui/feedback/slide-status-badge";
import type { ReportHealthUnit } from "../../model/lead-submit-readiness/report-health-pulse";
import type { StatusOverviewUnit } from "../../model/status-overview-next-step/status-overview";
import { healthLocations, type OpenHealthDetail } from "../overview-week-grid/report-health-pulse";

function StatusBadge({ unit }: { readonly unit: StatusOverviewUnit }) {
  const locale = useAppLocale();
  if (unit.status !== "blocked" && unit.status !== "at-risk") return null;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border px-2 py-0.5 text-xs font-semibold ${statusToneClassName(unit.status)}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${statusDotClassName(unit.status)}`}
      />
      {statusLabel(unit.status, "screen", locale)}
    </span>
  );
}

const STAGE_PREVIEW_COUNT = 3;

function StageSummary({ unit }: { readonly unit: StatusOverviewUnit }) {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const [expanded, setExpanded] = useState(false);
  const visibleStages = expanded ? unit.stages : unit.stages.slice(0, STAGE_PREVIEW_COUNT);
  return (
    <>
      {visibleStages.length > 0 ? (
        <ul aria-label={t("sh.sf", { name: unit.name })} className="space-y-1">
          {visibleStages.map((stage) => (
            <li
              key={stage.name}
              className="flex items-baseline gap-1.5 break-words text-xs text-[var(--color-muted-foreground)]"
            >
              <span
                aria-hidden="true"
                className={`size-1.5 shrink-0 rounded-full ${statusDotClassName(stage.status)}`}
              />
              <span>
                {stageDisplayName(stage.name, locale)} ·{" "}
                {statusLabel(stage.status, "screen", locale)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {unit.stages.length > STAGE_PREVIEW_COUNT ? (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="min-h-[var(--touch-target-min)] rounded-[var(--radius-sm)] px-1 text-compact font-semibold text-[var(--color-primary)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
        >
          {expanded ? t("sh.shf") : t("sh.sha", { count: unit.stages.length })}
        </button>
      ) : null}
    </>
  );
}

function HealthOrStages({
  health,
  unit,
}: {
  readonly health: ReportHealthUnit | undefined;
  readonly unit: StatusOverviewUnit;
}): JSX.Element | null {
  const locale = useAppLocale();
  if (health) {
    const locations = healthLocations(health, locale);
    if (!locations) return null;
    return <p className="break-words text-xs text-[var(--color-muted-foreground)]">{locations}</p>;
  }
  return <StageSummary unit={unit} />;
}

function UnitName({
  unit,
  health,
  healthExpanded,
  healthPanelId,
  onInspect,
}: {
  readonly unit: StatusOverviewUnit;
  readonly health?: ReportHealthUnit | undefined;
  readonly healthExpanded: boolean;
  readonly healthPanelId: string;
  readonly onInspect: OpenHealthDetail;
}) {
  if (!health) {
    return (
      <p className="min-w-0 break-words font-semibold leading-5 text-[var(--color-foreground)]">
        {unit.name}
      </p>
    );
  }
  return (
    <button
      type="button"
      aria-expanded={healthExpanded}
      aria-controls={healthExpanded ? healthPanelId : undefined}
      onClick={(event) => onInspect(unit.key, event.currentTarget)}
      className="min-h-[var(--touch-target-min)] min-w-0 max-w-full rounded-[var(--radius-sm)] text-left font-semibold leading-5 break-words text-[var(--color-primary)] underline decoration-[var(--color-border-strong)] underline-offset-4 hover:decoration-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
    >
      {unit.name}
    </button>
  );
}

export function StatusOverviewUnitSummary({
  unit,
  health,
  healthExpanded,
  healthPanelId,
  onInspect,
  headerAction,
}: {
  readonly unit: StatusOverviewUnit;
  readonly health?: ReportHealthUnit | undefined;
  readonly healthExpanded: boolean;
  readonly healthPanelId: string;
  readonly onInspect: OpenHealthDetail;
  readonly headerAction?: ReactNode;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const description = unit.activityFields?.description;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
      <div className="flex min-w-0 items-center gap-2">
        <UnitName
          unit={unit}
          health={health}
          healthExpanded={healthExpanded}
          healthPanelId={healthPanelId}
          onInspect={onInspect}
        />
        {headerAction}
      </div>
      {description ? (
        <p className="whitespace-pre-wrap break-words text-sm text-[var(--color-foreground)]">
          {description}
        </p>
      ) : null}
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
        <StatusBadge unit={health ? { ...unit, status: health.status } : unit} />
        <UnbackedMarkNote mark={unit.unbackedMark} />
        {unit.historical ? (
          <span className="text-xs font-semibold text-[var(--color-muted-foreground)]">
            {t("sh.hi")}
          </span>
        ) : null}
        {unit.stages.length > 0 ? (
          <span className="text-xs text-[var(--color-muted-foreground)]">
            {t("sh.sc2", { count: unit.stages.length })}
          </span>
        ) : null}
      </div>
      <HealthOrStages health={health} unit={unit} />
      {unit.linkedProducts.length > 0 ? (
        <p className="break-words text-xs text-[var(--color-muted-foreground)]">
          {t("sh.pl", { names: unit.linkedProducts.join(", ") })}
        </p>
      ) : null}
    </div>
  );
}
