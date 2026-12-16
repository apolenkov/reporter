import { type JSX, useState } from "react";

import type { StatusOverviewLineageRow } from "../../model/stage-ownership/status-overview-lineage";
import type { StatusOverviewModel } from "../../model/status-overview-next-step/status-overview";
import { ReportItemSlot } from "../status-overview-activity-draft/status-overview-additional-updates";
import type { ItemHandlers } from "../status-overview-inline-item-editor/status-overview-item-handlers";
import { Lane } from "./status-overview-lane";
import { STATUS_OVERVIEW_COLUMNS, TIMELINE_CELL, TIMELINE_GRID } from "./status-overview-layout";

const PERIOD_UNAVAILABLE = "Period unavailable";
function editorBelongsToLineageRow(
  row: StatusOverviewLineageRow,
  editorSlot: ItemHandlers["editorSlot"],
): boolean {
  if (!editorSlot || editorSlot.mode === "create") return false;
  if (editorSlot.stableId) {
    return STATUS_OVERVIEW_COLUMNS.some(
      (column) =>
        (column.source === "previous" ? row.last : row[column.source])?.stableId ===
        editorSlot.stableId,
    );
  }
  return Boolean(
    editorSlot.recordId &&
    STATUS_OVERVIEW_COLUMNS.some(
      (column) =>
        (column.source === "previous" ? row.last : row[column.source])?.recordId ===
        editorSlot.recordId,
    ),
  );
}

function EmptyLane({ column }: { readonly column: (typeof STATUS_OVERVIEW_COLUMNS)[number] }) {
  return (
    <Lane column={column} className={`${TIMELINE_CELL} overview-empty-lane text-center`}>
      <span className="sr-only">No entry in {column.label}</span>
    </Lane>
  );
}

export function MobilePeriodsSummary({
  periods,
}: {
  readonly periods: StatusOverviewModel["periods"];
}): JSX.Element {
  // R15: one shared periods header per product on mobile instead of a strip
  // repeated inside every row cell.
  return (
    <div
      data-testid="overview-mobile-periods"
      role="group"
      aria-label="Reporting periods"
      className="mx-3 mb-2 grid grid-cols-3 gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] px-2 py-1.5 md:hidden"
    >
      {STATUS_OVERVIEW_COLUMNS.map((column) => (
        <div key={column.key} className="min-w-0">
          <span className="block text-xs font-semibold text-[var(--color-muted-foreground)]">
            {column.label}
          </span>
          <p className="break-words text-xs text-[var(--color-muted-foreground)]">
            {periods[column.key] ?? PERIOD_UNAVAILABLE}
          </p>
        </div>
      ))}
    </div>
  );
}

function itemInWeek(
  row: StatusOverviewLineageRow,
  source: "previous" | "current" | "next",
  offerExistingNext: boolean,
) {
  if (source === "previous") return row.last;
  if (source === "next") return row.next;
  if (row.current) return row.current;
  if (row.answerState === "pending") return row.priorCommitment;
  return offerExistingNext && row.priorCommitment
    ? { ...row.priorCommitment, verdict: "pending" as const }
    : null;
}

function shouldOfferExistingNext(
  row: StatusOverviewLineageRow,
  hasVerdict: boolean,
  keptNext: string | null,
  keptNextStableIds: ReadonlySet<string> | undefined,
): boolean {
  const nextKey = row.next?.recordId ?? row.next?.key;
  if (!hasVerdict || row.answerState !== "next" || nextKey === undefined || nextKey === keptNext) {
    return false;
  }
  if (row.stableId !== null && keptNextStableIds?.has(row.stableId) === true) return false;
  return !row.next?.outcomeHistory.some(
    (event) => event.outcome === "plan_next" && event.afterState.type === "next",
  );
}

function LineageRow({
  row,
  editorSlot,
  hidePreviousColumn,
  ...handlers
}: {
  readonly row: StatusOverviewLineageRow;
  readonly editorSlot: ItemHandlers["editorSlot"];
  readonly hidePreviousColumn?: boolean | undefined;
} & Omit<ItemHandlers, "editorSlot">) {
  // Creation lives in the unit header; rows never render an Add control.
  const { onAddItem: _onAddItem, ...itemHandlers } = handlers;
  const [keptNext, setKeptNext] = useState<string | null>(null);
  const nextKey = row.next?.recordId ?? row.next?.key;
  // A Next placement can exist independently of the prior plan's answer.
  // An explicit prior-plan Next outcome already carries the placement audit.
  const offerExistingNext = shouldOfferExistingNext(
    row,
    Boolean(itemHandlers.onVerdict),
    keptNext,
    itemHandlers.keptNextStableIds,
  );
  const onVerdict: ItemHandlers["onVerdict"] = itemHandlers.onVerdict
    ? async (item, verdict, reason) => {
        const failure = await itemHandlers.onVerdict?.(item, verdict, reason);
        if (failure === null && verdict === "next" && nextKey) setKeptNext(nextKey);
        return failure ?? null;
      }
    : undefined;
  const editorBelongsToRow = editorBelongsToLineageRow(row, editorSlot);
  const columns = hidePreviousColumn
    ? STATUS_OVERVIEW_COLUMNS.filter((column) => column.source !== "previous")
    : STATUS_OVERVIEW_COLUMNS;
  const gridClass = hidePreviousColumn ? "overview-week-grid-two-col" : TIMELINE_GRID;
  return (
    <div
      data-testid="overview-lineage-row"
      className={`${gridClass} min-w-0 items-stretch border-b border-[var(--color-border-subtle)]`}
    >
      {columns.map((column) => {
        const item = itemInWeek(row, column.source, offerExistingNext);
        if (!item) return <EmptyLane key={column.key} column={column} />;
        return (
          <Lane
            key={column.key}
            column={column}
            className="min-w-0 px-3 py-1 block border-t border-[var(--color-border-subtle)] first:border-t-0 md:px-4 md:py-3  md:flex-col md:border-t-0 first:md:border-l-0 md:border-l md:border-[var(--color-border-subtle)] md:flex"
          >
            {column.source === "previous" && row.previousParent ? (
              <p className="mb-1 break-words text-xs text-[var(--color-muted-foreground)]">
                Previously in {row.previousParent}
              </p>
            ) : null}
            <ReportItemSlot
              item={item}
              activity={handlers.ownedStages === undefined}
              occupied={
                column.source === "next"
                  ? !!row.current
                  : !!row.next && row.next.recordId !== item.recordId
              }
              published={!!row.last || !!row.priorCommitment}
              {...itemHandlers}
              onVerdict={onVerdict}
            />
          </Lane>
        );
      })}
      {editorBelongsToRow ? (
        <div
          className={`min-w-0 border-t border-[var(--color-border-subtle)] bg-[var(--color-card)] px-4 py-3 ${hidePreviousColumn ? "md:col-span-2" : "md:col-span-3"}`}
        >
          {editorSlot?.content}
        </div>
      ) : null}
    </div>
  );
}

export function LineageRowList({
  rows,
  editorSlot,
  hidePreviousColumn,
  handlers,
}: {
  readonly rows: readonly StatusOverviewLineageRow[];
  readonly editorSlot: ItemHandlers["editorSlot"];
  readonly hidePreviousColumn?: boolean | undefined;
  readonly handlers: Omit<ItemHandlers, "editorSlot">;
}): JSX.Element {
  const visibleRows = hidePreviousColumn
    ? rows.filter(
        (row) => row.current !== null || row.next !== null || row.answerState === "pending",
      )
    : rows;
  if (visibleRows.length === 0) {
    return <p className="px-4 py-2 text-sm text-[var(--color-muted-foreground)]">No items yet</p>;
  }
  return (
    <ul className="min-w-0">
      {visibleRows.map((row) => (
        <li key={row.key}>
          <LineageRow
            row={row}
            editorSlot={editorSlot}
            hidePreviousColumn={hidePreviousColumn}
            {...handlers}
          />
        </li>
      ))}
    </ul>
  );
}
