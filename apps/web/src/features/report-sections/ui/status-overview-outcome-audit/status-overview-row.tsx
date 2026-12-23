"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { ChevronDown } from "lucide-react";
import { type JSX, type ReactNode, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import type { ReportHealthUnit } from "../../model/lead-submit-readiness/report-health-pulse";
import type { StatusOverviewLineageRow } from "../../model/stage-ownership/status-overview-lineage";
import type {
  StatusOverviewModel,
  StatusOverviewUnit,
} from "../../model/status-overview-next-step/status-overview";
import { OverviewUnitCollapsed } from "../overview-record-context/overview-record-context";
import {
  OverviewUnitRecords,
  OverviewUnitSavedRecordsList,
} from "../overview-record-context/overview-unit-records";
import {
  type OpenHealthDetail,
  ReportHealthDetail,
} from "../overview-week-grid/report-health-pulse";
import type { ItemHandlers } from "../status-overview-inline-item-editor/status-overview-item-handlers";
import { LineageRowList } from "../status-overview-item-metadata/status-overview-lineage-row";
import { StatusOverviewUnitSummary } from "../status-overview-status-input/status-overview-summary";
import { TimelineEntryLane } from "../status-overview-status-input/status-overview-timeline-footer";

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
}: {
  readonly unit: StatusOverviewUnit;
  readonly rows: readonly StatusOverviewLineageRow[];
  readonly periods?: StatusOverviewModel["periods"] | undefined;
  readonly editable?: boolean | undefined;
  readonly hidePreviousColumn?: boolean | undefined;
  readonly editorSlot: ItemHandlers["editorSlot"];
  readonly recordSlot: ItemHandlers["recordSlot"];
  readonly handlers: Omit<ItemHandlers, "editorSlot" | "recordSlot">;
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
      <OverviewUnitSavedRecordsList unit={unit} editable={editable} />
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
  return (
    <article
      id={unit.key}
      tabIndex={-1}
      aria-label={t("ln.ua", {
        kind: unit.kind === "product" ? t("sh.p") : t("sh.a"),
        name: unit.name,
      })}
      data-print-empty={isEmptyOnPaper(unit, rows, hidePreviousColumn) ? "true" : undefined}
      className="mb-3 min-w-0 rounded-lg border border-[var(--color-border-strong)] bg-card shadow-sm last:mb-0"
    >
      <div>
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-t-lg border-b border-border bg-[var(--color-surface-hover)] px-3 py-2">
          <StatusOverviewUnitSummary
            unit={unit}
            health={health}
            healthExpanded={healthExpanded}
            healthPanelId={healthPanelId}
            onInspect={onInspect}
            headerAction={headerAction}
          />
          <OverviewUnitRecords editable={editable} unit={unit} onAddRecord={handlers.onAddRecord} />
          <CollapseUnit {...{ collapsed, setCollapsed, panelId }} name={unit.name} />
        </div>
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

function CollapseUnit({
  collapsed,
  setCollapsed,
  panelId,
  name,
}: {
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
      className="ml-auto inline-flex size-11 shrink-0 items-center justify-center"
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
