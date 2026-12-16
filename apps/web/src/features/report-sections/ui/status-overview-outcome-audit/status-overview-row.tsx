import { ChevronDown } from "lucide-react";
import { type JSX, type ReactNode, useState } from "react";

import type { ReportHealthUnit } from "../../model/lead-submit-readiness/report-health-pulse";
import type { StatusOverviewLineageRow } from "../../model/stage-ownership/status-overview-lineage";
import type { StatusOverviewUnit } from "../../model/status-overview-next-step/status-overview";
import { OverviewUnitCollapsed } from "../overview-record-context/overview-record-context";
import { OverviewUnitRecords } from "../overview-record-context/overview-unit-records";
import {
  type OpenHealthDetail,
  ReportHealthDetail,
} from "../overview-week-grid/report-health-pulse";
import type { ItemHandlers } from "../status-overview-inline-item-editor/status-overview-item-handlers";
import { STATUS_OVERVIEW_DESKTOP_GRID } from "../status-overview-item-metadata/status-overview-layout";
import { LineageRowList } from "../status-overview-item-metadata/status-overview-lineage-row";
import { StatusOverviewUnitSummary } from "../status-overview-status-input/status-overview-summary";
import { StatusOverviewTimelineFooter } from "../status-overview-status-input/status-overview-timeline-footer";

export { STATUS_OVERVIEW_DESKTOP_GRID };

function PreviousUnavailableNotice({
  column,
}: {
  readonly column: StatusOverviewUnit["columns"]["priorCommitments"];
}) {
  if (column.items.length > 0) return null;
  return (
    <p
      data-overview-lineage-lane="previous"
      className="px-4 py-2 text-xs text-[var(--color-muted-foreground)]"
    >
      {column.availability === "unavailable"
        ? "Last week’s report isn’t available."
        : "No update last week."}
    </p>
  );
}

interface StatusOverviewUnitRowProps extends ItemHandlers {
  readonly editable?: boolean | undefined;
  readonly hidePreviousColumn?: boolean | undefined;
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

export function StatusOverviewUnitRow({
  editable,
  hidePreviousColumn,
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
  const [collapsed, setCollapsed] = useState(false);
  return (
    <article
      id={unit.key}
      tabIndex={-1}
      aria-label={`${unit.kind === "product" ? "Product" : "Activity"} ${unit.name}`}
      className="mb-3 min-w-0 rounded-lg border border-[var(--color-border-strong)] bg-card shadow-sm last:mb-0"
    >
      <div className="overview-unit">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-t-lg border-b border-border bg-[var(--color-surface-hover)] px-3 py-2">
          <CollapseUnit {...{ collapsed, setCollapsed, panelId }} name={unit.name} />
          <StatusOverviewUnitSummary
            unit={unit}
            health={health}
            healthExpanded={healthExpanded}
            healthPanelId={healthPanelId}
            onInspect={onInspect}
            headerAction={headerAction}
          />
          <OverviewUnitRecords editable={editable} unit={unit} onAddRecord={handlers.onAddRecord} />
        </div>
        <OverviewUnitCollapsed.Provider value={collapsed}>
          <div id={`${panelId}-body`} hidden={collapsed} inert={collapsed} className="min-w-0">
            <div id={panelId}>
              {!hidePreviousColumn && <PreviousUnavailableNotice column={unit.columns.lastWeek} />}
              <LineageRowList
                rows={rows}
                editorSlot={editorSlot}
                hidePreviousColumn={hidePreviousColumn}
                handlers={handlers}
              />
              <StatusOverviewTimelineFooter
                unit={unit}
                hidePreviousColumn={hidePreviousColumn}
                onAddItem={handlers.onAddItem}
                onPasteLines={handlers.onPasteLines}
                pasteStatusByKey={handlers.pasteStatusByKey}
                onAddRecord={handlers.onAddRecord}
                ownedStageStarts={handlers.ownedStageStarts}
                editorSlot={editorSlot}
                recordSlot={recordSlot}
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
  return (
    <button
      type="button"
      className="order-last ml-auto inline-flex size-11 shrink-0 items-center justify-center"
      aria-label={`${collapsed ? "Expand" : "Collapse"} ${name}`}
      data-unit-collapse=""
      aria-expanded={!collapsed}
      aria-controls={`${panelId}-body`}
      onClick={() => setCollapsed(!collapsed)}
    >
      <ChevronDown aria-hidden="true" className={collapsed ? "-rotate-90" : ""} />
    </button>
  );
}
