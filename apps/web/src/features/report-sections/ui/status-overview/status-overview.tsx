"use client";

import { type JSX, useEffect, useId, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import {
  buildStatusOverviewLineage,
  countPendingPlans,
  firstPendingOutcomeId,
} from "../../model/stage-ownership/status-overview-lineage";
import { StageLegend } from "../overview-record-context/overview-stages";
import { OverviewWeekGrid } from "../overview-week-grid/overview-week-grid";
import { ReportHealthPulseView } from "../overview-week-grid/report-health-pulse";
import { STATUS_OVERVIEW_COLUMN_HEADER_IDS } from "../status-overview-item-metadata/status-overview-layout";
import type { StatusOverviewProps } from "../status-overview-outcome-audit/status-overview-props";
import { UNIT_GROUPS, UnitGroup } from "../status-overview-status-input/status-overview-unit-group";

export type { StatusOverviewProps } from "../status-overview-outcome-audit/status-overview-props";

function ColumnHeading({
  id,
  label,
  description,
  period,
}: {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly period: string | null;
}) {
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

function useHealthInspection(idPrefix: string) {
  const [inspection, setInspection] = useState<{
    key: string;
    opener: HTMLButtonElement;
  } | null>(null);
  const healthPanelId = `${idPrefix}-health-detail`;
  useEffect(() => {
    if (inspection) document.getElementById(healthPanelId)?.focus();
  }, [inspection, healthPanelId]);
  const closeInspection = (): void => {
    const opener = inspection?.opener;
    setInspection(null);
    if (opener?.isConnected) opener.focus();
    else document.getElementById(`${idPrefix}-heading`)?.focus();
  };
  return { closeInspection, healthPanelId, inspection, setInspection };
}

function StatusOverviewHeader({
  idPrefix,
  previousPlanSource,
  autosaveStatus,
  detailsHref,
}: {
  readonly idPrefix: string;
  readonly previousPlanSource: StatusOverviewProps["model"]["previousPlanSource"];
  readonly autosaveStatus: StatusOverviewProps["autosaveStatus"];
  readonly detailsHref: StatusOverviewProps["detailsHref"];
}) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3 md:mb-6 md:border-b md:border-[var(--color-border-subtle)] md:pb-4">
      <div>
        <h2
          id={`${idPrefix}-heading`}
          tabIndex={-1}
          data-overview-focus-heading
          className="text-xl font-semibold tracking-[-0.02em] text-[var(--color-foreground)]"
        >
          {t("ov.t")}
        </h2>
        <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">{t("ov.d")}</p>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3">
        {previousPlanSource ? (
          <span className="text-xs text-[var(--color-muted-foreground)]">
            {t("ov.pp", { source: tc(`previousPlan.${previousPlanSource}`) })}
          </span>
        ) : null}
        {autosaveStatus ? (
          <p
            role="status"
            aria-live="polite"
            className="text-compact font-medium text-[var(--color-muted-foreground)]"
          >
            {autosaveStatus}
          </p>
        ) : null}
        {detailsHref ? (
          <a
            href={detailsHref}
            className="inline-flex min-h-[var(--touch-target-min)] items-center rounded-[var(--radius-pill)] border border-[var(--color-border-strong)] px-3 text-compact font-semibold text-[var(--color-primary)] transition-colors hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
          >
            {t("ov.rd")}
          </a>
        ) : null}
      </div>
    </div>
  );
}

export function StatusOverviewColumnHeadings({
  periods,
  hidePreviousColumn,
}: {
  readonly periods: StatusOverviewProps["model"]["periods"];
  readonly hidePreviousColumn?: boolean | undefined;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  return (
    <div className="sr-only">
      {!hidePreviousColumn && (
        <ColumnHeading
          id={STATUS_OVERVIEW_COLUMN_HEADER_IDS.previouslyPlanned}
          label={tc("weeks.last")}
          description={t("ov.hw")}
          period={periods.previouslyPlanned}
        />
      )}
      <ColumnHeading
        id={STATUS_OVERVIEW_COLUMN_HEADER_IDS.currentWeek}
        label={tc("weeks.current")}
        description={t("ov.pg")}
        period={periods.currentWeek}
      />
      <ColumnHeading
        id={STATUS_OVERVIEW_COLUMN_HEADER_IDS.nextWeek}
        label={tc("weeks.next")}
        description={t("ov.pl")}
        period={periods.nextWeek}
      />
    </div>
  );
}

function StepsList(): JSX.Element {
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

export function StatusOverview(props: StatusOverviewProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const { model, detailsHref, autosaveStatus, health } = props;
  const idPrefix = useId();
  const { closeInspection, healthPanelId, inspection, setInspection } =
    useHealthInspection(idPrefix);
  const lineage = props.lineage ?? buildStatusOverviewLineage(model.units);
  const plans = countPendingPlans(lineage);
  const planRows = [...lineage.values()].flat().filter((row) => row.answerState !== null);
  const showProgress = props.editable === true || props.onVerdict !== undefined;
  const nextCount = model.units.reduce((sum, unit) => sum + unit.columns.nextWeek.items.length, 0);
  return (
    <section
      aria-labelledby={`${idPrefix}-heading`}
      data-testid="status-overview"
      className="min-w-0 max-w-full"
    >
      <StatusOverviewHeader
        idPrefix={idPrefix}
        previousPlanSource={model.previousPlanSource}
        autosaveStatus={autosaveStatus}
        detailsHref={detailsHref}
      />

      {health ? (
        <ReportHealthPulseView
          health={health}
          onInspect={(key, opener) => setInspection({ key, opener })}
        />
      ) : null}

      {props.editable && !props.hideStepsList && <StepsList />}
      <StageLegend />
      <OverviewWeekGrid
        plans={plans}
        periods={model.periods}
        planCount={planRows.length}
        answered={planRows.filter((row) => row.answerState !== "pending").length}
        planActionsBlocked={props.planActionsBlocked}
        firstPlanId={firstPendingOutcomeId(lineage)}
        showProgress={showProgress}
        hidePreviousColumn={props.hidePreviousColumn}
        nextCount={nextCount}
      >
        <StatusOverviewColumnHeadings
          periods={model.periods}
          hidePreviousColumn={props.hidePreviousColumn}
        />

        {model.units.length === 0 ? (
          <div className="rounded-[var(--radius)] border border-dashed border-[var(--color-border)] bg-[var(--color-surface-empty)] p-6 text-center text-sm text-[var(--color-muted-foreground)]">
            {t("ov.e")}
          </div>
        ) : (
          <div className="space-y-4 rounded-lg bg-[var(--color-surface-muted)] p-2 md:p-3">
            {UNIT_GROUPS.map((group) => (
              <UnitGroup
                key={group.kind}
                group={group}
                idPrefix={idPrefix}
                overview={props}
                lineage={lineage}
                inspectionKey={inspection?.key}
                healthPanelId={healthPanelId}
                onInspect={(key, opener) => setInspection({ key, opener })}
                onCloseHealth={closeInspection}
              />
            ))}
          </div>
        )}
      </OverviewWeekGrid>
    </section>
  );
}
