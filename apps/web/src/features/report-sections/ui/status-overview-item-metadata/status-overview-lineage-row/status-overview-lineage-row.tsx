"use client";

import { type JSX, type ReactNode, useRef, useState } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { usePhone } from "../../../../../shared/hooks/viewport/use-phone";
import { sortByPriorityRank } from "../../../model/priority/priority-sort";
import type { StatusOverviewLineageRow } from "../../../model/stage-ownership/status-overview-lineage";
import type {
  StatusOverviewItem,
  StatusOverviewModel,
} from "../../../model/status-overview-next-step/status-overview";
import type { ItemHandlers } from "../../status-overview-inline-item-editor/status-overview-item-handlers";
import { useColumnKeys } from "../../week-page/column-entry/week-column-keys";
import { entryIdentity, useNewEntryKey } from "../../week-page/column-entry/week-new-entry";
import { useOverviewLayout } from "../../week-page/overview-layout-context";
import { WeekColumns } from "../../week-page/week-columns";
import {
  itemInWeek,
  shouldOfferExistingNext,
  type WeekColumn,
} from "../../week-page/week-lane-entries";
import { EmptyWeekNote, Lane, WeekHeading } from "../status-overview-lane";
import { STATUS_OVERVIEW_COLUMNS } from "../status-overview-layout";
import { NumberedWeekItemRow } from "./status-overview-week-item-row";

export { RowOrderNumber } from "./status-overview-week-item-row";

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

interface WeekSectionProps {
  readonly column: WeekColumn;
  readonly rows: readonly StatusOverviewLineageRow[];
  readonly periods?: StatusOverviewModel["periods"] | undefined;
  readonly editorSlot: ItemHandlers["editorSlot"];
  readonly handlers: Omit<ItemHandlers, "editorSlot">;
  readonly previousNotice?: string | null | undefined;
  readonly footer?: ReactNode;
}

// A record the lead has just written is the one the eye has lost among the
// rows: it rests a second in the hover tone and is announced once.
function useNewEntryNotice(entries: readonly { readonly item: StatusOverviewItem }[]) {
  const quiet = useOverviewLayout() === "week-page";
  const t = useTranslations("leadOverview");
  const newKey = useNewEntryKey(entries, quiet);
  const notice = entries.find((entry) => entryIdentity(entry.item) === newKey)?.item.text;
  return { quiet, newKey, notice, t };
}

function NewEntryAnnouncement({ text }: { readonly text: string }): JSX.Element {
  return (
    <p role="status" className="sr-only">
      {text}
    </p>
  );
}

interface WeekEntry {
  readonly row: StatusOverviewLineageRow;
  readonly item: StatusOverviewItem;
}

interface ColumnRowsProps {
  readonly entries: readonly (WeekEntry & { readonly isNew: boolean })[];
  readonly keepNext: (rowKey: string) => void;
  readonly week: WeekSectionProps;
  readonly quiet: boolean;
}

function ColumnRows({ entries, keepNext, week, quiet }: ColumnRowsProps): JSX.Element {
  const list = useRef<HTMLOListElement>(null);
  useColumnKeys(list, quiet);
  const { column, editorSlot, handlers } = week;
  return (
    <ol className="min-w-0" ref={list}>
      {entries.map(({ row, item, isNew }, index) => (
        <NumberedWeekItemRow
          key={`${column.source}:${row.key}`}
          index={index}
          row={row}
          item={item}
          source={column.source}
          editorSlot={editorSlot}
          handlers={handlers}
          onKeptNext={keepNext}
          isNew={isNew}
        />
      ))}
    </ol>
  );
}

interface WeekEntryListProps {
  readonly entries: readonly WeekEntry[];
  readonly keepNext: (rowKey: string) => void;
  readonly week: WeekSectionProps;
  readonly fresh: ReturnType<typeof useNewEntryNotice>;
}

function WeekEntryList({ entries, keepNext, week, fresh }: WeekEntryListProps): JSX.Element {
  const { quiet, newKey, notice, t } = fresh;
  return (
    <>
      <ColumnRows
        entries={entries.map((entry) => ({
          ...entry,
          isNew: quiet && newKey !== null && entryIdentity(entry.item) === newKey,
        }))}
        keepNext={keepNext}
        week={week}
        quiet={quiet}
      />
      {notice !== undefined ? (
        <NewEntryAnnouncement text={t("wp.added", { text: notice })} />
      ) : null}
    </>
  );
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

function weekField(week: WeekSectionProps, count: number) {
  const { column, periods, previousNotice, footer } = week;
  const heading = <WeekHeading column={column} period={periods?.[column.key]} count={count} />;
  const field =
    footer ??
    (count === 0 && <EmptyWeekNote source={column.source} previousNotice={previousNotice} />);
  return { heading, field };
}

function WeekSection(props: WeekSectionProps): JSX.Element {
  const { column } = props;
  const quiet = useOverviewLayout() === "week-page";
  const { entries, keepNext } = useWeekEntries(props);
  // Watched by the section, not the list: the first record of an empty column is new too.
  const fresh = useNewEntryNotice(entries);
  const { heading, field } = weekField(props, entries.length);
  return (
    <Lane
      column={column}
      className={
        quiet ? "min-w-0" : "min-w-0 border-t border-[var(--color-border-subtle)] first:border-t-0"
      }
    >
      {quiet ? (
        <div className="grid min-w-0 gap-2">
          {heading}
          {field}
        </div>
      ) : (
        heading
      )}
      {entries.length > 0 && (
        <WeekEntryList entries={entries} keepNext={keepNext} week={props} fresh={fresh} />
      )}
      {!quiet && field}
    </Lane>
  );
}

interface LineageRowListProps {
  readonly readOnly?: boolean;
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
function WeekPageColumns({ list }: { readonly list: LineageRowListProps }) {
  // On a phone a last week without records would only push this week down.
  const nothingBefore = usePhone() && list.rows.every((row) => row.last === null);
  const [previous, current, next] = STATUS_OVERVIEW_COLUMNS;
  return (
    <div className="min-w-0">
      {list.hidePreviousColumn || nothingBefore ? null : (
        <div className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-4 print:bg-transparent">
          {weekSection(previous, list)}
        </div>
      )}
      <WeekColumns current={weekSection(current, list)} next={weekSection(next, list)} />
    </div>
  );
}

export function LineageRowList(props: LineageRowListProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const quiet = useOverviewLayout() === "week-page";
  const list = { ...props, rows: visibleLineageRows(props) };
  const emptyLabel = props.readOnly ? "ln.noEntries" : "ln.ni";
  if (list.rows.length === 0 && !props.renderEntryFooter) {
    return (
      <p className="px-4 py-2 text-sm text-[var(--color-muted-foreground)]">{t(emptyLabel)}</p>
    );
  }
  if (quiet) return <WeekPageColumns list={list} />;
  const [, current, next] = STATUS_OVERVIEW_COLUMNS;
  const columns = props.hidePreviousColumn ? [current, next] : STATUS_OVERVIEW_COLUMNS;
  return <div className="min-w-0">{columns.map((column) => weekSection(column, list))}</div>;
}
