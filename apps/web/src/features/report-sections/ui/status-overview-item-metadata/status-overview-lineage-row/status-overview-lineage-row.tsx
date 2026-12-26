"use client";

import { type JSX, type ReactNode, useState } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { sortByPriorityRank } from "../../../model/priority/priority-sort";
import type { StatusOverviewLineageRow } from "../../../model/stage-ownership/status-overview-lineage";
import type {
  StatusOverviewItem,
  StatusOverviewModel,
} from "../../../model/status-overview-next-step/status-overview";
import { ReportItemSlot } from "../../status-overview-activity-draft/status-overview-additional-updates";
import type { ItemHandlers } from "../../status-overview-inline-item-editor/status-overview-item-handlers";
import { useOverviewLayout } from "../../week-page/overview-layout-context";
import { WeekColumns } from "../../week-page/week-columns";
import {
  editorBelongsToWeekItem,
  itemInWeek,
  shouldOfferExistingNext,
  type WeekColumn,
} from "../../week-page/week-lane-entries";
import { EmptyWeekNote, Lane, WeekHeading } from "../status-overview-lane";
import { STATUS_OVERVIEW_COLUMNS } from "../status-overview-layout";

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

export function RowOrderNumber({
  index,
  className = "inline-flex min-h-[var(--touch-target-min)] w-5 shrink-0 select-none items-center justify-end text-right text-xs font-semibold leading-none text-[var(--color-muted-foreground)]",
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

interface NumberedWeekItemRowProps {
  readonly index: number;
  readonly row: StatusOverviewLineageRow;
  readonly item: StatusOverviewItem;
  readonly source: WeekColumn["source"];
  readonly editorSlot: ItemHandlers["editorSlot"];
  readonly handlers: Omit<ItemHandlers, "editorSlot">;
  readonly onKeptNext: (rowKey: string) => void;
}

// Keeping the linked Next has to be remembered by the lane, so the row stays offered there.
function keptNextVerdict({
  row,
  handlers,
  onKeptNext,
}: Pick<NumberedWeekItemRowProps, "row" | "handlers" | "onKeptNext">): ItemHandlers["onVerdict"] {
  const record = handlers.onVerdict;
  if (!record) return undefined;
  const nextKey = row.next?.recordId ?? row.next?.key;
  return async (targetItem, verdict, reason) => {
    const failure = await record(targetItem, verdict, reason);
    if (failure === null && verdict === "next" && nextKey) onKeptNext(row.key);
    return failure;
  };
}

function RowItemSlot({ week }: { readonly week: NumberedWeekItemRowProps }) {
  const { row, item, source, handlers } = week;
  return (
    <ReportItemSlot
      item={item}
      activity={handlers.ownedStages === undefined}
      occupied={
        source === "next" ? !!row.current : !!row.next && row.next.recordId !== item.recordId
      }
      published={!!row.last || !!row.priorCommitment}
      {...handlers}
      onVerdict={keptNextVerdict(week)}
    />
  );
}

function RowEditor({
  item,
  source,
  editorSlot,
}: Pick<NumberedWeekItemRowProps, "item" | "source" | "editorSlot">) {
  if (!editorBelongsToWeekItem(item, source, editorSlot)) return null;
  return (
    <div className="mt-2 min-w-0 rounded border border-[var(--color-border-subtle)] bg-[var(--color-card)] px-3 py-2.5">
      {editorSlot?.content}
    </div>
  );
}

function PreviousParentNote({ parent }: { readonly parent: string }) {
  const t = useTranslations("leadOverview");
  return (
    <p className="mb-1 pl-[1.875rem] break-words text-xs text-[var(--color-muted-foreground)]">
      {t("ln.pi", { parent })}
    </p>
  );
}

function NumberedWeekItemRow(props: NumberedWeekItemRowProps): JSX.Element {
  const { index, row, item, source, editorSlot } = props;
  const quiet = useOverviewLayout() === "week-page";
  return (
    <li
      data-testid="overview-lineage-row"
      className={`min-w-0 border-[var(--color-border-subtle)] py-1.5 ${
        quiet ? "border-b py-1" : "border-t px-4 first:border-t-0"
      }`}
    >
      {source === "previous" && row.previousParent ? (
        <PreviousParentNote parent={row.previousParent} />
      ) : null}
      <div className="flex min-w-0 items-start gap-2.5">
        {quiet ? null : <RowOrderNumber index={index} />}
        <div className="min-w-0 flex-1">
          <RowItemSlot week={props} />
        </div>
      </div>
      <RowEditor item={item} source={source} editorSlot={editorSlot} />
    </li>
  );
}

interface WeekSectionProps {
  readonly column: WeekColumn;
  readonly rows: readonly StatusOverviewLineageRow[];
  readonly periods?: StatusOverviewModel["periods"] | undefined;
  readonly editorSlot: ItemHandlers["editorSlot"];
  readonly handlers: Omit<ItemHandlers, "editorSlot">;
  readonly previousNotice?: string | null | undefined;
  readonly footer?: ReactNode;
}

function useWeekEntries({ column, rows, handlers }: WeekSectionProps) {
  const [keptRows, setKeptRows] = useState<ReadonlySet<string>>(() => new Set());
  const hasVerdict = Boolean(handlers.onVerdict);
  const entries = sortByPriorityRank(
    rows.flatMap((row) => {
      const offer = shouldOfferExistingNext(row, hasVerdict, {
        keptNext: keptRows.has(row.key),
        keptNextStableIds: handlers.keptNextStableIds,
      });
      const item = itemInWeek(row, column.source, offer);
      return item ? [{ row, item }] : [];
    }),
    (entry) => entry.item,
  );
  const keepNext = (rowKey: string) => {
    setKeptRows((prev) => new Set([...prev, rowKey]));
  };
  return { entries, keepNext };
}

function WeekEntryList({
  entries,
  keepNext,
  week: { column, editorSlot, handlers },
}: ReturnType<typeof useWeekEntries> & { readonly week: WeekSectionProps }) {
  return (
    <ol className="min-w-0">
      {entries.map(({ row, item }, index) => (
        <NumberedWeekItemRow
          key={`${column.source}:${row.key}`}
          index={index}
          row={row}
          item={item}
          source={column.source}
          editorSlot={editorSlot}
          handlers={handlers}
          onKeptNext={keepNext}
        />
      ))}
    </ol>
  );
}

function WeekSection(props: WeekSectionProps): JSX.Element {
  const { column, periods, previousNotice, footer } = props;
  const quiet = useOverviewLayout() === "week-page";
  const { entries, keepNext } = useWeekEntries(props);
  return (
    <Lane
      column={column}
      className={
        quiet ? "min-w-0" : "min-w-0 border-t border-[var(--color-border-subtle)] first:border-t-0"
      }
    >
      <WeekHeading column={column} period={periods?.[column.key]} count={entries.length} />
      {entries.length > 0 && <WeekEntryList entries={entries} keepNext={keepNext} week={props} />}
      {entries.length === 0 && !footer && (
        <EmptyWeekNote source={column.source} previousNotice={previousNotice} />
      )}
      {footer}
    </Lane>
  );
}

interface LineageRowListProps {
  readonly rows: readonly StatusOverviewLineageRow[];
  readonly periods?: StatusOverviewModel["periods"] | undefined;
  readonly editorSlot: ItemHandlers["editorSlot"];
  readonly hidePreviousColumn?: boolean | undefined;
  readonly previousNotice?: string | null | undefined;
  readonly renderEntryFooter?: ((source: "current" | "next") => ReactNode) | undefined;
  readonly handlers: Omit<ItemHandlers, "editorSlot">;
}

function visibleLineageRows({ rows, hidePreviousColumn }: LineageRowListProps) {
  if (!hidePreviousColumn) return rows;
  return rows.filter(
    (row) => row.current !== null || row.next !== null || row.answerState === "pending",
  );
}

function weekSection(column: WeekColumn, list: LineageRowListProps) {
  const previous = column.source === "previous";
  return (
    <WeekSection
      key={column.key}
      column={column}
      rows={list.rows}
      periods={list.periods}
      editorSlot={list.editorSlot}
      handlers={list.handlers}
      previousNotice={previous ? list.previousNotice : undefined}
      footer={column.source === "previous" ? undefined : list.renderEntryFooter?.(column.source)}
    />
  );
}

// The week page stands last week above the current and next columns.
function weekPageColumns(list: LineageRowListProps) {
  const [previous, current, next] = STATUS_OVERVIEW_COLUMNS;
  return (
    <div className="min-w-0">
      {list.hidePreviousColumn ? null : (
        <div className="px-4 pt-2 pb-3">{weekSection(previous, list)}</div>
      )}
      <WeekColumns current={weekSection(current, list)} next={weekSection(next, list)} />
    </div>
  );
}

export function LineageRowList(props: LineageRowListProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const quiet = useOverviewLayout() === "week-page";
  const list = { ...props, rows: visibleLineageRows(props) };
  if (list.rows.length === 0 && !props.renderEntryFooter) {
    return <p className="px-4 py-2 text-sm text-[var(--color-muted-foreground)]">{t("ln.ni")}</p>;
  }
  if (quiet) return weekPageColumns(list);
  const [, current, next] = STATUS_OVERVIEW_COLUMNS;
  const columns = props.hidePreviousColumn ? [current, next] : STATUS_OVERVIEW_COLUMNS;
  return <div className="min-w-0">{columns.map((column) => weekSection(column, list))}</div>;
}
