"use client";

import { type ComponentProps, type JSX, type ReactNode, useContext, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { usePhone } from "../../../../shared/hooks/viewport/use-phone";
import type { ReportHealthUnit } from "../../model/lead-submit-readiness/report-health-pulse";
import type { StatusOverviewLineageRow } from "../../model/stage-ownership/status-overview-lineage";
import type {
  StatusOverviewModel,
  StatusOverviewUnit,
} from "../../model/status-overview-next-step/status-overview";
import {
  OverviewRecordContext,
  OverviewUnitCollapsed,
} from "../overview-record-context/overview-record-context";
import { OverviewUnitRecords } from "../overview-record-context/overview-unit-records";
import {
  type OpenHealthDetail,
  ReportHealthDetail,
} from "../overview-week-grid/report-health-pulse";
import { PhoneUnitHeader } from "../phone/phone-unit-header";
import type { ItemHandlers } from "../status-overview-inline-item-editor/status-overview-item-handlers";
import { StatusOverviewUnitSummary } from "../status-overview-status-input/status-overview-summary";
import { CollapseUnit } from "../week-page/collapse/status-overview-collapse-unit";
import { useUnitCollapse } from "../week-page/collapse/unit-collapse-context";
import { cardRecordIds, useFoldedArrivals } from "../week-page/collapse/week-fold-signal";
import { useUnitRecords } from "../week-page/week-records-toggle";
import { WeekCardIssues, type WeekIssueKey, WeekUnitHeader } from "../week-page/week-unit-header";
import { isEmptyOnPaper, unitTargets } from "./status-overview-props";
import { hasInlineIssue, UnitWeekSections } from "./status-overview-unit-row-parts";

interface StatusOverviewUnitRowProps extends ItemHandlers {
  readonly hidePreviousColumn?: boolean | undefined;
  readonly periods?: StatusOverviewModel["periods"] | undefined;
  readonly health?: ReportHealthUnit | undefined;
  readonly healthPanelId: string;
  readonly healthExpanded: boolean;
  readonly onInspect: OpenHealthDetail;
  readonly onCloseHealth: () => void;
  readonly unit: StatusOverviewUnit;
  readonly rows: readonly StatusOverviewLineageRow[];
  readonly panelId: string;
  /** Optional control shown in the unit header (the Activity edit button). */
  readonly headerAction?: ReactNode;
  readonly weeklyFields?: ReactNode;
  /** Opens the weekly fields of an Activity from the phone menu. */
  readonly onEditFields?: ((opener: HTMLButtonElement | null) => void) | undefined;
}

function unitLabel(unit: StatusOverviewUnit, t: AppTranslator<"leadOverview">): string {
  return t("ln.ua", { kind: unit.kind === "product" ? t("sh.p") : t("sh.a"), name: unit.name });
}

function useUnitRowState(props: StatusOverviewUnitRowProps) {
  const [localCollapsed, setLocalCollapsed] = useState(false);
  const { collapsed, setCollapsed } = useUnitCollapse(props.unit.key, {
    collapsed: localCollapsed,
    setCollapsed: setLocalCollapsed,
  });
  const records = useUnitRecords({
    unit: props.unit,
    panelId: props.panelId,
    editing: props.recordSlot?.unitKey === props.unit.key,
    readOnly: !props.editable,
    collapsed,
    expand: () => {
      setCollapsed(false);
    },
  });
  return { collapsed, setCollapsed, records };
}

interface UnitPanelProps {
  readonly row: StatusOverviewUnitRowProps;
  readonly collapsed: boolean;
  readonly panel: { readonly id: string; readonly open: boolean } | undefined;
}

function UnitPanel(props: UnitPanelProps): JSX.Element {
  const { row, collapsed } = props;
  return (
    <OverviewUnitCollapsed.Provider value={collapsed}>
      {/* Collapsed on screen only: paper prints every record. */}
      <div
        id={`${row.panelId}-body`}
        inert={collapsed}
        className={collapsed ? "hidden min-w-0 print:block" : "min-w-0"}
      >
        <div id={row.panelId}>
          <UnitWeekSections
            unit={row.unit}
            rows={row.rows}
            periods={row.periods}
            editable={row.editable}
            hidePreviousColumn={row.hidePreviousColumn}
            editorSlot={row.editorSlot}
            recordSlot={row.recordSlot}
            handlers={row}
            recordsPanel={props.panel}
          />
        </div>
      </div>
    </OverviewUnitCollapsed.Provider>
  );
}

interface UnitHeaderProps {
  readonly quiet: boolean;
  readonly readOnly: boolean;
  readonly summary: ComponentProps<typeof StatusOverviewUnitSummary>;
  readonly toggle: ReactNode;
  readonly starts: ReactNode;
  readonly collapse: ReactNode;
}

function ClassicUnitHeader(
  props: Pick<UnitHeaderProps, "summary" | "starts" | "collapse">,
): JSX.Element {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-t-lg border-b border-border bg-[var(--color-surface-hover)] px-3 py-2">
      <StatusOverviewUnitSummary {...props.summary} />
      {props.starts}
      {props.collapse}
    </div>
  );
}

function UnitHeader(props: UnitHeaderProps): JSX.Element {
  if (!props.quiet) {
    return (
      <ClassicUnitHeader summary={props.summary} starts={props.starts} collapse={props.collapse} />
    );
  }
  return (
    <WeekUnitHeader
      information={props.toggle}
      {...props.summary}
      readOnly={props.readOnly}
      controls={
        <>
          {props.starts}
          {props.collapse}
        </>
      }
    />
  );
}

interface UnitRecordsState {
  readonly quiet: boolean;
  readonly toggle: JSX.Element | null;
  readonly panel: { readonly id: string; readonly open: boolean } | undefined;
}

interface UnitRowTopProps {
  readonly row: StatusOverviewUnitRowProps;
  readonly records: UnitRecordsState;
  readonly collapsed: boolean;
  readonly setCollapsed: (value: boolean) => void;
}

function rowSummary(
  row: StatusOverviewUnitRowProps,
): ComponentProps<typeof StatusOverviewUnitSummary> {
  return {
    unit: row.unit,
    health: row.health,
    healthExpanded: row.healthExpanded,
    healthPanelId: row.healthPanelId,
    onInspect: row.onInspect,
    headerAction: row.headerAction,
  };
}

function issueKey(focus: string): WeekIssueKey {
  if (focus.startsWith("add:")) return "noItems";
  return focus.startsWith("confirm:") ? "needsStatus" : "unfinished";
}

/** A folded card names hidden issues. In an open card the row itself names them. */
function useCardIssues({ row, collapsed }: Pick<UnitRowTopProps, "row" | "collapsed">) {
  const { blockingIssues = [] } = useContext(OverviewRecordContext);
  const targets = unitTargets(row);
  return blockingIssues
    .map(({ overviewFocus }) => overviewFocus ?? "")
    .filter((focus) => targets.has(focus.split("/")[0] ?? ""))
    .filter((focus) => collapsed || !hasInlineIssue(focus, row))
    .map(issueKey);
}

function CardIssues(props: Pick<UnitRowTopProps, "row" | "collapsed">) {
  return <WeekCardIssues keys={useCardIssues(props)} />;
}

function PhoneUnitTop({ row, collapsed, setCollapsed }: Omit<UnitRowTopProps, "records">) {
  const issues = useCardIssues({ row, collapsed });
  return <PhoneUnitHeader {...{ row, issues, collapsed, setCollapsed }} />;
}

function HeaderCounts({ row, records, collapsed }: Omit<UnitRowTopProps, "setCollapsed">) {
  const t = useTranslations("leadOverview");
  const showEmpty = collapsed || Boolean(row.editable);
  return (
    <>
      {records.toggle ??
        (showEmpty && (
          <span className="text-compact text-muted-foreground">{t("wp.noRisks")}</span>
        ))}
      <CardIssues row={row} collapsed={collapsed} />
    </>
  );
}

function UnitRowTop(props: UnitRowTopProps): JSX.Element {
  const { row, records, collapsed, setCollapsed } = props;
  const arrivals = useFoldedArrivals(collapsed, cardRecordIds(row.unit, row.rows));
  const starts = (
    <OverviewUnitRecords editable={row.editable} unit={row.unit} onAddRecord={row.onAddRecord} />
  );
  const collapse = (
    <CollapseUnit
      collapsed={collapsed}
      setCollapsed={setCollapsed}
      panelId={row.panelId}
      quiet={records.quiet}
      name={row.unit.name}
      arrivals={arrivals}
    />
  );
  return (
    <UnitHeader
      quiet={records.quiet}
      readOnly={!row.editable}
      summary={rowSummary(row)}
      toggle={<HeaderCounts row={row} records={records} collapsed={collapsed} />}
      starts={starts}
      collapse={collapse}
    />
  );
}

interface UnitCardContentProps {
  readonly row: StatusOverviewUnitRowProps;
  readonly state: {
    readonly collapsed: boolean;
    readonly setCollapsed: (value: boolean) => void;
    readonly records: UnitRecordsState;
  };
}

function UnitCardContent(props: UnitCardContentProps): JSX.Element {
  const { row, state } = props;
  const { records, collapsed, setCollapsed } = state;
  const phone = usePhone() && records.quiet;
  return (
    <div>
      {phone ? (
        <PhoneUnitTop {...{ row, collapsed, setCollapsed }} />
      ) : (
        <UnitRowTop {...{ row, records, collapsed, setCollapsed }} />
      )}
      {row.weeklyFields}
      <UnitPanel row={row} collapsed={state.collapsed} panel={state.records.panel} />
    </div>
  );
}

const CLASSIC_CARD =
  "mb-3 min-w-0 rounded-lg border border-[var(--color-border-strong)] bg-card shadow-sm last:mb-0";
const QUIET_CARD =
  "group/unit mb-4 min-w-0 rounded-lg border border-[var(--color-border-subtle)] bg-card shadow-sm max-md:shadow-none print:shadow-none";

export function StatusOverviewUnitRow(props: StatusOverviewUnitRowProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const state = useUnitRowState(props);
  return (
    <article
      id={props.unit.key}
      tabIndex={-1}
      aria-label={unitLabel(props.unit, t)}
      data-print-empty={
        isEmptyOnPaper(props.unit, props.rows, props.hidePreviousColumn) ? "true" : undefined
      }
      data-lead-card={state.records.quiet && props.editable ? "" : undefined}
      className={state.records.quiet ? QUIET_CARD : CLASSIC_CARD}
    >
      <UnitCardContent row={props} state={state} />
      <UnitInspection row={props} state={state} />
    </article>
  );
}

function UnitInspection({ row: props, state }: UnitCardContentProps) {
  if (props.editable) {
    const description = props.unit.activityFields?.description;
    if (state.collapsed || !description) return null;
    return (
      <p className="border-t border-[var(--color-border-subtle)] px-4 py-2 text-sm break-words whitespace-pre-wrap">
        {description}
      </p>
    );
  }
  if (!props.health || !props.healthExpanded) return null;
  return (
    <ReportHealthDetail
      unit={props.health}
      panelId={props.healthPanelId}
      onClose={props.onCloseHealth}
    />
  );
}
