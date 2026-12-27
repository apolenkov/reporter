"use client";

import { type JSX, type ReactNode, useEffect, useId, useMemo, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import {
  buildStatusOverviewLineage,
  countPendingPlans,
  firstPendingOutcomeId,
} from "../../model/stage-ownership/status-overview-lineage";
import { weekEntryTextsIndex } from "../overview-record-context/overview-duplicate-entry-text";
import { OverviewWeekEntryTexts } from "../overview-record-context/overview-record-context";
import { StageLegend } from "../overview-record-context/overview-stages";
import { OverviewWeekGrid } from "../overview-week-grid/overview-week-grid";
import { ReportHealthPulseView } from "../overview-week-grid/report-health-pulse";
import { STATUS_OVERVIEW_COLUMN_HEADER_IDS } from "../status-overview-item-metadata/status-overview-layout";
import type { StatusOverviewProps as OverviewContentProps } from "../status-overview-outcome-audit/status-overview-props";
import {
  UNIT_GROUPS,
  UnitGroup,
  WeekList,
} from "../status-overview-status-input/status-overview-unit-group";
import { UnitCollapseAll, UnitCollapseProvider } from "../week-page/collapse/unit-collapse-context";
import { type OverviewLayout, OverviewLayoutContext } from "../week-page/overview-layout-context";
import { ColumnHeading, StepsList, UnitsEmptyState } from "./overview-static-blocks";

export type StatusOverviewProps = OverviewContentProps & {
  /** `week-page` is the lead's editable week; every other screen keeps `classic`. */
  readonly variant?: OverviewLayout | undefined;
};

interface HealthInspection {
  readonly healthPanelId: string;
  readonly inspection: { readonly key: string; readonly opener: HTMLButtonElement } | null;
  readonly closeInspection: () => void;
  readonly openInspection: (key: string, opener: HTMLButtonElement) => void;
}

export function useHealthInspection(idPrefix: string): HealthInspection {
  const [inspection, setInspection] = useState<HealthInspection["inspection"]>(null);
  const openInspection = (key: string, opener: HTMLButtonElement): void => {
    setInspection({ key, opener });
  };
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
  return { closeInspection, healthPanelId, inspection, openInspection };
}

function DetailsLink({ href }: { readonly href: string }) {
  const t = useTranslations("leadOverview");
  return (
    <a
      href={href}
      className="inline-flex min-h-[var(--touch-target-min)] items-center rounded-[var(--radius-pill)] border border-[var(--color-border-strong)] px-3 text-compact font-semibold text-[var(--color-primary)] transition-colors hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
    >
      {t("ov.rd")}
    </a>
  );
}

function StatusOverviewMeta({ overview }: { readonly overview: StatusOverviewProps }) {
  const { model, autosaveStatus, detailsHref } = overview;
  const { previousPlanSource } = model;
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  if (!previousPlanSource && !autosaveStatus && !detailsHref) return null;
  return (
    <div className="mb-2 flex flex-wrap items-center justify-end gap-3">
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
      {detailsHref ? <DetailsLink href={detailsHref} /> : null}
    </div>
  );
}

interface ColumnHeadingsProps {
  readonly periods: StatusOverviewProps["model"]["periods"];
  readonly hidePreviousColumn?: boolean | undefined;
}

export function StatusOverviewColumnHeadings(props: ColumnHeadingsProps): JSX.Element {
  const { periods, hidePreviousColumn } = props;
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

type Lineage = ReturnType<typeof buildStatusOverviewLineage>;

function weekGridProps(props: StatusOverviewProps, lineage: Lineage) {
  const { model } = props;
  const planRows = [...lineage.values()].flat().filter((row) => row.answerState !== null);
  return {
    plans: countPendingPlans(lineage),
    periods: model.periods,
    planCount: planRows.length,
    answered: planRows.filter((row) => row.answerState !== "pending").length,
    planActionsBlocked: props.planActionsBlocked,
    firstPlanId: firstPendingOutcomeId(lineage),
    hidePreviousColumn: props.hidePreviousColumn,
    nextCount: model.units.reduce((sum, unit) => sum + unit.columns.nextWeek.items.length, 0),
    stackWeeks: props.variant === "week-page" || props.editable === true,
  };
}

interface UnitCardsProps {
  readonly idPrefix: string;
  readonly overview: StatusOverviewProps;
  readonly lineage: Lineage;
  readonly health: ReturnType<typeof useHealthInspection>;
}

interface UnitGroupCardsProps extends UnitCardsProps {
  readonly quiet: boolean;
}

function UnitGroupCards({ quiet, idPrefix, overview, lineage, health }: UnitGroupCardsProps) {
  const cards = {
    idPrefix,
    overview,
    lineage,
    inspectionKey: health.inspection?.key,
    healthPanelId: health.healthPanelId,
    onInspect: health.openInspection,
    onCloseHealth: health.closeInspection,
  };
  return (
    <div
      className={
        quiet ? "space-y-3" : "space-y-4 rounded-lg bg-[var(--color-surface-muted)] p-2 md:p-3"
      }
    >
      {quiet && overview.editable ? (
        <WeekList {...cards} />
      ) : (
        UNIT_GROUPS.map((group) => <UnitGroup key={group.kind} group={group} {...cards} />)
      )}
    </div>
  );
}

function UnitCards(props: UnitCardsProps) {
  const { overview } = props;
  // Only the lead's editable week can act on a missing assignment.
  const editsWeek = overview.variant === "week-page" && overview.editable === true;
  if (overview.model.units.length === 0) return <UnitsEmptyState awaitsAssignment={editsWeek} />;
  const quiet = overview.variant === "week-page";
  if (!quiet) return <UnitGroupCards {...props} quiet={false} />;
  // The fold of one card is the fold of the week: shared, remembered, and
  // opened again by a command or a link into a collapsed card.
  return (
    <UnitCollapseProvider>
      {!overview.hideStepsList && (
        <UnitCollapseAll unitKeys={overview.model.units.map((unit) => unit.key)} />
      )}
      <UnitGroupCards {...props} quiet />
    </UnitCollapseProvider>
  );
}

interface HealthPulseProps {
  readonly health: StatusOverviewProps["health"];
  readonly inspecting: ReturnType<typeof useHealthInspection>;
}

function HealthPulse({ health, inspecting }: HealthPulseProps) {
  if (!health) return null;
  return <ReportHealthPulseView health={health} onInspect={inspecting.openInspection} />;
}

interface ReportNotesProps extends HealthPulseProps {
  readonly overview: StatusOverviewProps;
  readonly grid: ReturnType<typeof weekGridProps>;
  readonly showProgress: boolean;
}

// The week page puts the cards first; the report-wide notes follow them.
function ReportNotes({ overview, grid, showProgress, health, inspecting }: ReportNotesProps) {
  return (
    <div className="mt-4">
      <HealthPulse health={health} inspecting={inspecting} />
      <StageLegend />
      <StatusOverviewMeta overview={overview} />
      {showProgress && grid.planCount > 0 ? (
        <OverviewWeekGrid {...grid} showProgress>
          {null}
        </OverviewWeekGrid>
      ) : null}
    </div>
  );
}

function OverviewHeading({ id }: { readonly id: string }) {
  const t = useTranslations("leadOverview");
  return (
    <h2 id={id} tabIndex={-1} data-overview-focus-heading className="sr-only">
      {t("ov.t")}
    </h2>
  );
}

interface OverviewBodyProps extends ReportNotesProps {
  readonly idPrefix: string;
  readonly lineage: Lineage;
}

function OverviewBody(props: OverviewBodyProps) {
  const { overview, grid, showProgress, health, inspecting, idPrefix, lineage } = props;
  const quiet = overview.variant === "week-page";
  return (
    <>
      {quiet ? null : <StatusOverviewMeta overview={overview} />}
      {quiet ? null : <HealthPulse health={health} inspecting={inspecting} />}
      {overview.editable && !overview.hideStepsList && <StepsList />}
      {quiet ? null : <StageLegend />}
      <OverviewWeekGrid {...grid} showProgress={showProgress && !quiet}>
        <StatusOverviewColumnHeadings
          periods={overview.model.periods}
          hidePreviousColumn={overview.hidePreviousColumn}
        />
        <UnitCards idPrefix={idPrefix} overview={overview} lineage={lineage} health={inspecting} />
      </OverviewWeekGrid>
      {quiet ? (
        <ReportNotes
          overview={overview}
          grid={grid}
          showProgress={showProgress}
          health={health}
          inspecting={inspecting}
        />
      ) : null}
    </>
  );
}

/** Gives the Overview subtree its layout variant and the entry texts of its week. */
function OverviewProviders({
  variant,
  texts,
  children,
}: {
  readonly variant: OverviewLayout;
  readonly texts: ReadonlyMap<string, readonly string[]>;
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <OverviewLayoutContext.Provider value={variant}>
      <OverviewWeekEntryTexts.Provider value={texts}>{children}</OverviewWeekEntryTexts.Provider>
    </OverviewLayoutContext.Provider>
  );
}

export function StatusOverview(props: StatusOverviewProps): JSX.Element {
  const { model, health, variant = "classic" } = props;
  const idPrefix = useId();
  const inspecting = useHealthInspection(idPrefix);
  const lineage = props.lineage ?? buildStatusOverviewLineage(model.units);
  const grid = weekGridProps(props, lineage);
  const weekEntryTexts = useMemo(() => weekEntryTextsIndex(model.units), [model.units]);
  return (
    <OverviewProviders variant={variant} texts={weekEntryTexts}>
      <section
        aria-labelledby={`${idPrefix}-heading`}
        data-testid="status-overview"
        data-overview-variant={variant === "week-page" ? variant : undefined}
        className="min-w-0 max-w-full"
      >
        <OverviewHeading id={`${idPrefix}-heading`} />
        <OverviewBody
          idPrefix={idPrefix}
          overview={props}
          grid={grid}
          showProgress={props.editable === true || props.onVerdict !== undefined}
          health={health}
          inspecting={inspecting}
          lineage={lineage}
        />
      </section>
    </OverviewProviders>
  );
}
