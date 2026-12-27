"use client";

import { type ComponentProps, type JSX, type ReactNode, useContext, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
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
import type { ItemHandlers } from "../status-overview-inline-item-editor/status-overview-item-handlers";
import { StatusOverviewUnitSummary } from "../status-overview-status-input/status-overview-summary";
import { CollapseUnit } from "../week-page/collapse/status-overview-collapse-unit";
import { useUnitCollapse } from "../week-page/collapse/unit-collapse-context";
import { cardRecordIds, useFoldedArrivals } from "../week-page/collapse/week-fold-signal";
import { useUnitRecords } from "../week-page/week-records-toggle";
import { WeekUnitHeader } from "../week-page/week-unit-header";
import { unitTargets } from "./status-overview-props";
import { UnitWeekSections } from "./status-overview-unit-row-parts";

// The header alone is worth paper with a note, an alarm or an unexplained mark,
// as `isQuietActivity` and `reportHasContent` count them.
function headerHasNews(unit: StatusOverviewUnit): boolean {
  return (
    unit.status === "blocked" ||
    unit.status === "at-risk" ||
    Boolean(unit.activityFields?.description?.trim())
  );
}

// A card with a quiet header and neither a saved record nor a record line of a
// shown week is an empty frame on paper.
export function isEmptyOnPaper(
  unit: StatusOverviewUnit,
  rows: readonly StatusOverviewLineageRow[],
  hidePreviousColumn?: boolean,
): boolean {
  if (headerHasNews(unit) || (unit.records?.length ?? 0) > 0) return false;
  return rows.every(
    (row) =>
      row.current === null &&
      row.next === null &&
      row.answerState !== "pending" &&
      (hidePreviousColumn === true || row.last === null),
  );
}

interface StatusOverviewUnitRowProps extends ItemHandlers {
  readonly editable?: boolean | undefined;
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

type IssueKey = "noItems" | "needsStatus" | "unfinished";

function issueKey(focus: string): IssueKey {
  if (focus.startsWith("add:")) return "noItems";
  return focus.startsWith("confirm:") ? "needsStatus" : "unfinished";
}

/** What the report still needs from this card, in words. */
function CardIssues({ row }: { readonly row: StatusOverviewUnitRowProps }) {
  const { blockingIssues = [] } = useContext(OverviewRecordContext);
  const t = useTranslations("leadOverview");
  const targets = unitTargets(row);
  const keys = blockingIssues
    .map(({ overviewFocus }) => overviewFocus?.split("/")[0] ?? "")
    .filter((focus) => targets.has(focus))
    .map(issueKey);
  if (keys.length === 0) return null;
  return (
    <span className="text-compact font-bold text-destructive">
      {[...new Set(keys)].map((key) => t(`wp.${key}`)).join(" · ")}
    </span>
  );
}

function HeaderCounts({ row, records, collapsed }: Omit<UnitRowTopProps, "setCollapsed">) {
  const t = useTranslations("leadOverview");
  if (!row.editable && !collapsed) return records.toggle;
  return (
    <>
      {records.toggle ?? (
        <span className="text-compact text-muted-foreground">{t("wp.noRisks")}</span>
      )}
      <CardIssues row={row} />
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
  return (
    <div>
      <UnitRowTop
        row={row}
        records={state.records}
        collapsed={state.collapsed}
        setCollapsed={state.setCollapsed}
      />
      <UnitPanel row={row} collapsed={state.collapsed} panel={state.records.panel} />
    </div>
  );
}

const CLASSIC_CARD =
  "mb-3 min-w-0 rounded-lg border border-[var(--color-border-strong)] bg-card shadow-sm last:mb-0";
const QUIET_CARD =
  "group/unit mb-4 min-w-0 rounded-lg border border-[var(--color-border-subtle)] bg-card";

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
