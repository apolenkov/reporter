"use client";

import { type JSX, type ReactNode, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { sortByPriorityRank } from "../../model/priority/priority-sort";
import type { StatusOverviewLineageRow } from "../../model/stage-ownership/status-overview-lineage";
import type {
  StatusOverviewItem,
  StatusOverviewModel,
} from "../../model/status-overview-next-step/status-overview";
import { ReportItemSlot } from "../status-overview-activity-draft/status-overview-additional-updates";
import type { ItemHandlers } from "../status-overview-inline-item-editor/status-overview-item-handlers";
import { Lane } from "./status-overview-lane";
import { STATUS_OVERVIEW_COLUMNS } from "./status-overview-layout";

type WeekColumn = (typeof STATUS_OVERVIEW_COLUMNS)[number];

function editorBelongsToWeekItem(
  item: StatusOverviewItem,
  source: WeekColumn["source"],
  editorSlot: ItemHandlers["editorSlot"],
): boolean {
  if (!editorSlot || editorSlot.mode === "create" || editorSlot.source !== source) return false;
  if (editorSlot.stableId) return item.stableId === editorSlot.stableId;
  return Boolean(editorSlot.recordId && item.recordId === editorSlot.recordId);
}

export function MobilePeriodsSummary({
  periods,
}: {
  readonly periods: StatusOverviewModel["periods"];
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  return (
    <div
      data-testid="overview-mobile-periods"
      role="group"
      aria-label={t("gr.rp")}
      className="mx-3 mb-2 grid grid-cols-3 gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] px-2 py-1.5 md:hidden"
    >
      {STATUS_OVERVIEW_COLUMNS.map((column) => (
        <div key={column.key} className="min-w-0">
          <span className="block text-xs font-semibold text-[var(--color-muted-foreground)]">
            {tc(column.labelKey)}
          </span>
          <p className="break-words text-xs text-[var(--color-muted-foreground)]">
            {periods[column.key] ?? tc("periodUnavailable")}
          </p>
        </div>
      ))}
    </div>
  );
}

function itemInWeek(
  row: StatusOverviewLineageRow,
  source: WeekColumn["source"],
  offerExistingNext: boolean,
): StatusOverviewItem | null {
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
  keptNext: boolean,
  keptNextStableIds: ReadonlySet<string> | undefined,
): boolean {
  const nextKey = row.next?.recordId ?? row.next?.key;
  if (!hasVerdict || row.answerState !== "next" || nextKey === undefined || keptNext) {
    return false;
  }
  if (row.stableId !== null && keptNextStableIds?.has(row.stableId) === true) return false;
  return !row.next?.outcomeHistory.some(
    (event) => event.outcome === "plan_next" && event.afterState.type === "next",
  );
}

export function RowOrderNumber({
  index,
  className = "inline-flex min-h-[var(--touch-target-min)] w-5 shrink-0 select-none items-center justify-end text-right text-xs font-semibold tabular-nums leading-none text-[var(--color-muted-foreground)]",
}: {
  readonly index: number;
  readonly className?: string | undefined;
}): JSX.Element {
  return (
    <span aria-hidden="true" className={className}>
      {index + 1}.
    </span>
  );
}

function NumberedWeekItemRow({
  index,
  row,
  item,
  source,
  editorSlot,
  handlers,
  onKeptNext,
}: {
  readonly index: number;
  readonly row: StatusOverviewLineageRow;
  readonly item: StatusOverviewItem;
  readonly source: WeekColumn["source"];
  readonly editorSlot: ItemHandlers["editorSlot"];
  readonly handlers: Omit<ItemHandlers, "editorSlot">;
  readonly onKeptNext: (rowKey: string) => void;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const { onAddItem: _onAddItem, ...itemHandlers } = handlers;
  const nextKey = row.next?.recordId ?? row.next?.key;
  const onVerdict: ItemHandlers["onVerdict"] = itemHandlers.onVerdict
    ? async (targetItem, verdict, reason) => {
        const failure = await itemHandlers.onVerdict?.(targetItem, verdict, reason);
        if (failure === null && verdict === "next" && nextKey) onKeptNext(row.key);
        return failure ?? null;
      }
    : undefined;
  const showInlineEditor = editorBelongsToWeekItem(item, source, editorSlot);
  return (
    <li
      data-testid="overview-lineage-row"
      className="min-w-0 border-t border-[var(--color-border-subtle)] px-4 py-1.5 first:border-t-0"
    >
      {source === "previous" && row.previousParent ? (
        <p className="mb-1 pl-[1.875rem] break-words text-xs text-[var(--color-muted-foreground)]">
          {t("ln.pi", { parent: row.previousParent })}
        </p>
      ) : null}
      <div className="flex min-w-0 items-start gap-2.5">
        <RowOrderNumber index={index} />
        <div className="min-w-0 flex-1">
          <ReportItemSlot
            item={item}
            activity={handlers.ownedStages === undefined}
            occupied={
              source === "next" ? !!row.current : !!row.next && row.next.recordId !== item.recordId
            }
            published={!!row.last || !!row.priorCommitment}
            {...itemHandlers}
            onVerdict={onVerdict}
          />
        </div>
      </div>
      {showInlineEditor ? (
        <div className="mt-2 min-w-0 rounded border border-[var(--color-border-subtle)] bg-[var(--color-card)] px-3 py-2.5">
          {editorSlot?.content}
        </div>
      ) : null}
    </li>
  );
}

function emptyWeekText(
  source: WeekColumn["source"],
  t: AppTranslator<"leadOverview">,
  previousNotice?: string | null,
): string {
  if (source === "previous") return previousNotice ?? t("ln.np");
  if (source === "current") return t("ln.nc");
  return t("ln.nt");
}

function WeekSection({
  column,
  rows,
  periods,
  editorSlot,
  handlers,
  previousNotice,
  footer,
}: {
  readonly column: WeekColumn;
  readonly rows: readonly StatusOverviewLineageRow[];
  readonly periods?: StatusOverviewModel["periods"] | undefined;
  readonly editorSlot: ItemHandlers["editorSlot"];
  readonly handlers: Omit<ItemHandlers, "editorSlot">;
  readonly previousNotice?: string | null | undefined;
  readonly footer?: ReactNode;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const [keptRows, setKeptRows] = useState<ReadonlySet<string>>(() => new Set());
  const hasVerdict = Boolean(handlers.onVerdict);
  const resolvedEntries = sortByPriorityRank(
    rows.flatMap((row) => {
      const offer = shouldOfferExistingNext(
        row,
        hasVerdict,
        keptRows.has(row.key),
        handlers.keptNextStableIds,
      );
      const item = itemInWeek(row, column.source, offer);
      return item ? [{ row, item }] : [];
    }),
    (entry) => entry.item,
  );
  const periodLabel = periods?.[column.key];
  return (
    <Lane
      column={column}
      className="min-w-0 border-t border-[var(--color-border-subtle)] first:border-t-0"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 bg-[var(--color-surface-muted)]/55 px-4 py-1.5">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-xs font-bold uppercase tracking-[0.07em] text-[var(--color-muted-foreground)]">
            {tc(column.labelKey)}
          </span>
          {periodLabel ? (
            <span className="text-xs text-[var(--color-muted-foreground)]">· {periodLabel}</span>
          ) : null}
        </div>
        <span className="text-xs tabular-nums text-[var(--color-muted-foreground)]">
          {resolvedEntries.length}
        </span>
      </div>
      {resolvedEntries.length > 0 && (
        <ol className="min-w-0">
          {resolvedEntries.map(({ row, item }, index) => (
            <NumberedWeekItemRow
              key={`${column.source}:${row.key}`}
              index={index}
              row={row}
              item={item}
              source={column.source}
              editorSlot={editorSlot}
              handlers={handlers}
              onKeptNext={(rowKey) => setKeptRows((prev) => new Set([...prev, rowKey]))}
            />
          ))}
        </ol>
      )}
      {resolvedEntries.length === 0 && !footer && (
        <p className="px-4 py-2 text-xs text-[var(--color-muted-foreground)]">
          {emptyWeekText(column.source, t, previousNotice)}
        </p>
      )}
      {footer}
    </Lane>
  );
}

export function LineageRowList({
  rows,
  periods,
  editorSlot,
  hidePreviousColumn,
  previousNotice,
  renderEntryFooter,
  handlers,
}: {
  readonly rows: readonly StatusOverviewLineageRow[];
  readonly periods?: StatusOverviewModel["periods"] | undefined;
  readonly editorSlot: ItemHandlers["editorSlot"];
  readonly hidePreviousColumn?: boolean | undefined;
  readonly previousNotice?: string | null | undefined;
  readonly renderEntryFooter?: ((source: "current" | "next") => ReactNode) | undefined;
  readonly handlers: Omit<ItemHandlers, "editorSlot">;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const visibleRows = hidePreviousColumn
    ? rows.filter(
        (row) => row.current !== null || row.next !== null || row.answerState === "pending",
      )
    : rows;
  if (visibleRows.length === 0 && !renderEntryFooter) {
    return <p className="px-4 py-2 text-sm text-[var(--color-muted-foreground)]">{t("ln.ni")}</p>;
  }
  const columns = hidePreviousColumn
    ? STATUS_OVERVIEW_COLUMNS.filter((column) => column.source !== "previous")
    : STATUS_OVERVIEW_COLUMNS;
  return (
    <div className="min-w-0">
      {columns.map((column) => (
        <WeekSection
          key={column.key}
          column={column}
          rows={visibleRows}
          periods={periods}
          editorSlot={editorSlot}
          handlers={handlers}
          previousNotice={column.source === "previous" ? previousNotice : undefined}
          footer={column.source === "previous" ? undefined : renderEntryFooter?.(column.source)}
        />
      ))}
    </div>
  );
}
