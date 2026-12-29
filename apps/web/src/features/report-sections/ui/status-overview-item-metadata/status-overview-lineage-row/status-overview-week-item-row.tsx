"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import type { StatusOverviewLineageRow } from "../../../model/stage-ownership/status-overview-lineage";
import type { StatusOverviewItem } from "../../../model/status-overview-next-step/status-overview";
import { ReportItemSlot } from "../../status-overview-activity-draft/status-overview-additional-updates";
import type { ItemHandlers } from "../../status-overview-inline-item-editor/status-overview-item-handlers";
import { useOverviewLayout } from "../../week-page/overview-layout-context";
import { editorBelongsToWeekItem, type WeekColumn } from "../../week-page/week-lane-entries";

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

export interface NumberedWeekItemRowProps {
  readonly index: number;
  readonly row: StatusOverviewLineageRow;
  readonly item: StatusOverviewItem;
  readonly source: WeekColumn["source"];
  readonly editorSlot: ItemHandlers["editorSlot"];
  readonly handlers: Omit<ItemHandlers, "editorSlot">;
  readonly onKeptNext: (rowKey: string) => void;
  /** The record the lead has just added: it flashes once and is announced. */
  readonly isNew?: boolean | undefined;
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

function itemRowClass(quiet: boolean, isNew: boolean): string {
  const base = `min-w-0 border-[var(--color-border-subtle)] ${
    quiet ? "border-b py-2 last:border-b-0 max-md:py-1" : "border-t px-4 py-1.5 first:border-t-0"
  }`;
  return isNew ? `${base} overview-new-entry` : base;
}

// The row itself answers no keys: `useColumnKeys` on the column listens for
// the bare arrows pressed on the row's controls.
export function NumberedWeekItemRow(props: NumberedWeekItemRowProps): JSX.Element {
  const { index, row, item, source, editorSlot } = props;
  const quiet = useOverviewLayout() === "week-page";
  const isNew = props.isNew === true;
  return (
    <li
      data-testid="overview-lineage-row"
      data-new-record={isNew ? "" : undefined}
      className={itemRowClass(quiet, isNew)}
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
