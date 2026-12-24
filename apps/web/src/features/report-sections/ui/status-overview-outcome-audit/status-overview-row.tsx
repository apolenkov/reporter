"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { ChevronDown } from "lucide-react";
import { type ComponentProps, type JSX, type ReactNode, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import type { ReportHealthUnit } from "../../model/lead-submit-readiness/report-health-pulse";
import type { StatusOverviewLineageRow } from "../../model/stage-ownership/status-overview-lineage";
import type {
  StatusOverviewModel,
  StatusOverviewUnit,
} from "../../model/status-overview-next-step/status-overview";
import { OverviewUnitCollapsed } from "../overview-record-context/overview-record-context";
import { OverviewUnitRecords } from "../overview-record-context/overview-unit-records";
import {
  type OpenHealthDetail,
  ReportHealthDetail,
} from "../overview-week-grid/report-health-pulse";
import type { ItemHandlers } from "../status-overview-inline-item-editor/status-overview-item-handlers";
import { LineageRowList } from "../status-overview-item-metadata/status-overview-lineage-row";
import { StatusOverviewUnitSummary } from "../status-overview-status-input/status-overview-summary";
import { TimelineEntryLane } from "../status-overview-status-input/status-overview-timeline-footer";
import { SavedRecords, useUnitRecords } from "../week-page/week-records-toggle";
import { REVEAL_ON_DEMAND, WeekUnitHeader } from "../week-page/week-unit-header";

function previousUnavailableNoticeText(
  column: StatusOverviewUnit["columns"]["priorCommitments"],
  t: AppTranslator<"leadOverview">,
): string | null {
  if (column.items.length > 0) return null;
  return column.availability === "unavailable" ? t("ln.pu") : t("ln.np");
}

// The header alone is worth paper with a note, an alarm or an unexplained mark,
// as `isQuietActivity` and `reportHasContent` count them.
function headerHasNews(unit: StatusOverviewUnit): boolean {
  return (
    unit.status === "blocked" ||
    unit.status === "at-risk" ||
    Boolean(unit.unbackedMark) ||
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

function UnitWeekSections({
  unit,
  rows,
  periods,
  editable,
  hidePreviousColumn,
  editorSlot,
  recordSlot,
  handlers,
  recordsPanel,
}: {
  readonly unit: StatusOverviewUnit;
  readonly rows: readonly StatusOverviewLineageRow[];
  readonly periods?: StatusOverviewModel["periods"] | undefined;
  readonly editable?: boolean | undefined;
  readonly hidePreviousColumn?: boolean | undefined;
  readonly editorSlot: ItemHandlers["editorSlot"];
  readonly recordSlot: ItemHandlers["recordSlot"];
  readonly handlers: Omit<ItemHandlers, "editorSlot" | "recordSlot">;
  /** Set on the week page, where saved records open on demand. */
  readonly recordsPanel: { readonly id: string; readonly open: boolean } | undefined;
}) {
  const t = useTranslations("leadOverview");
  const ineligible = unit.kind === "product" && handlers.ownedStageStarts?.length === 0;
  const canRenderEntry =
    !unit.historical &&
    ((Boolean(handlers.onAddItem) && !ineligible) || editorSlot?.unitKey === unit.key);
  const noopAddItem = handlers.onAddItem ?? (() => undefined);
  return (
    <>
      {recordSlot?.unitKey === unit.key ? (
        <div className="min-w-0 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)]/35 px-4 py-3">
          {recordSlot.content}
        </div>
      ) : null}
      <SavedRecords unit={unit} editable={editable} panel={recordsPanel} />
      <LineageRowList
        rows={rows}
        periods={periods}
        editorSlot={editorSlot}
        hidePreviousColumn={hidePreviousColumn}
        previousNotice={
          hidePreviousColumn ? null : previousUnavailableNoticeText(unit.columns.lastWeek, t)
        }
        renderEntryFooter={
          canRenderEntry
            ? (source) => (
                <TimelineEntryLane
                  unit={unit}
                  source={source}
                  ineligible={ineligible}
                  editorSlot={editorSlot}
                  pasteStatus={handlers.pasteStatusByKey?.[`${unit.key}:${source}`]}
                  onAddItem={noopAddItem}
                  onPasteLines={handlers.onPasteLines}
                />
              )
            : undefined
        }
        handlers={handlers}
      />
    </>
  );
}

function unitLabel(
  { kind, name }: StatusOverviewUnitRowProps["unit"],
  t: AppTranslator<"leadOverview">,
): string {
  return t("ln.ua", { kind: kind === "product" ? t("sh.p") : t("sh.a"), name });
}

export function StatusOverviewUnitRow({
  editable,
  hidePreviousColumn,
  periods,
  health,
  healthPanelId,
  healthExpanded,
  onInspect,
  onCloseHealth,
  unit,
  rows,
  panelId,
  editorSlot,
  recordSlot,
  headerAction,
  ...handlers
}: StatusOverviewUnitRowProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const [collapsed, setCollapsed] = useState(false);
  const { quiet, toggle, panel } = useUnitRecords({
    unit,
    panelId,
    editing: recordSlot?.unitKey === unit.key,
    readOnly: !editable,
    collapsed,
    expand: () => setCollapsed(false),
  });
  const starts = (
    <OverviewUnitRecords editable={editable} unit={unit} onAddRecord={handlers.onAddRecord} />
  );
  const collapse = (
    <CollapseUnit
      {...{ collapsed, setCollapsed, panelId, quiet }}
      name={unit.name}
      readOnly={!editable}
    />
  );
  const summary = { unit, health, healthExpanded, healthPanelId, onInspect, headerAction };
  return (
    <article
      id={unit.key}
      tabIndex={-1}
      aria-label={unitLabel(unit, t)}
      data-print-empty={isEmptyOnPaper(unit, rows, hidePreviousColumn) ? "true" : undefined}
      className={quiet ? QUIET_CARD : CLASSIC_CARD}
    >
      <div>
        <UnitHeader readOnly={!editable} {...{ quiet, summary, toggle, starts, collapse }} />
        <OverviewUnitCollapsed.Provider value={collapsed}>
          {/* Collapsed on screen only: paper prints every record. */}
          <div
            id={`${panelId}-body`}
            inert={collapsed}
            className={collapsed ? "hidden min-w-0 print:block" : "min-w-0"}
          >
            <div id={panelId}>
              <UnitWeekSections
                unit={unit}
                rows={rows}
                periods={periods}
                editable={editable}
                hidePreviousColumn={hidePreviousColumn}
                editorSlot={editorSlot}
                recordSlot={recordSlot}
                handlers={handlers}
                recordsPanel={panel}
              />
            </div>
          </div>
        </OverviewUnitCollapsed.Provider>
      </div>
      {health && healthExpanded ? (
        <ReportHealthDetail unit={health} panelId={healthPanelId} onClose={onCloseHealth} />
      ) : null}
    </article>
  );
}

function UnitHeader({
  quiet,
  readOnly,
  summary,
  toggle,
  starts,
  collapse,
}: {
  readonly quiet: boolean;
  readonly readOnly: boolean;
  readonly summary: ComponentProps<typeof StatusOverviewUnitSummary>;
  readonly toggle: ReactNode;
  readonly starts: ReactNode;
  readonly collapse: ReactNode;
}) {
  if (!quiet)
    return (
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-t-lg border-b border-border bg-[var(--color-surface-hover)] px-3 py-2">
        <StatusOverviewUnitSummary {...summary} />
        {starts}
        {collapse}
      </div>
    );
  return (
    <WeekUnitHeader
      {...summary}
      readOnly={readOnly}
      controls={
        <>
          {collapse}
          {toggle}
          {starts}
        </>
      }
    />
  );
}

const COLLAPSE_CLASS = "ml-auto inline-flex size-11 shrink-0 items-center justify-center";
const CLASSIC_CARD =
  "mb-3 min-w-0 rounded-lg border border-[var(--color-border-strong)] bg-card shadow-sm last:mb-0";
const QUIET_CARD =
  "group/unit mb-4 min-w-0 rounded-lg border border-[var(--color-border-subtle)] bg-card";

function collapseClass(state: { quiet: boolean; readOnly: boolean; collapsed: boolean }): string {
  if (!state.quiet) return COLLAPSE_CLASS;
  const order = state.readOnly ? "" : " max-md:order-last";
  const reveal = state.collapsed ? "" : ` ${REVEAL_ON_DEMAND}`;
  return `${COLLAPSE_CLASS}${order}${reveal}`;
}

function CollapseUnit({
  collapsed,
  setCollapsed,
  panelId,
  name,
  quiet,
  readOnly,
}: {
  quiet: boolean;
  readOnly: boolean;
  collapsed: boolean;
  setCollapsed: (value: boolean) => void;
  panelId: string;
  name: string;
}) {
  const t = useTranslations("leadOverview");
  return (
    <Button
      variant="bare"
      type="button"
      className={collapseClass({ quiet, readOnly, collapsed })}
      aria-label={t(collapsed ? "ln.ex" : "ln.co", { name })}
      data-unit-collapse=""
      aria-expanded={!collapsed}
      aria-controls={`${panelId}-body`}
      onClick={() => setCollapsed(!collapsed)}
    >
      <ChevronDown aria-hidden="true" className={collapsed ? "-rotate-90" : ""} />
    </Button>
  );
}
