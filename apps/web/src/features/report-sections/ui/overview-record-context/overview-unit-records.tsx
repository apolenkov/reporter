import { AlertDialog } from "@weeklyreport/ui/components/ui/alert-dialog";
import { type JSX, useContext } from "react";

import type { StatusOverviewUnit } from "../../model/status-overview-next-step/status-overview";
import type { ItemHandlers } from "../status-overview-inline-item-editor/status-overview-item-handlers";
import { OverviewRecordContext } from "./overview-record-context";

type UnitRecord = NonNullable<StatusOverviewUnit["records"]>[number];

export function OverviewUnitRecords({
  unit,
  editable,
  onAddRecord,
}: {
  readonly unit: StatusOverviewUnit;
  readonly editable?: boolean | undefined;
  readonly onAddRecord: ItemHandlers["onAddRecord"];
}): JSX.Element | null {
  const canShowStart = !unit.historical && (editable === true || onAddRecord !== undefined);
  const records = unit.records ?? [];
  if (!canShowStart && records.length === 0) return null;
  const risks = records.filter((row) => row.kind === "risk").length;
  const decisions = records.length - risks;
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-sm">
      {canShowStart ? (
        <>
          <button
            type="button"
            disabled={!onAddRecord}
            data-overview-focus={`add-risk:${unit.key}`}
            className="inline-flex min-h-9 items-center rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-1 text-xs font-semibold text-[var(--color-primary)] transition-colors hover:bg-[var(--color-surface-muted)] disabled:opacity-50"
            onClick={() =>
              onAddRecord?.({
                kind: "risk",
                unitKind: unit.kind,
                unitId: unit.id,
              })
            }
          >
            + Risk
          </button>
          <button
            type="button"
            disabled={!onAddRecord}
            data-overview-focus={`add-decision:${unit.key}`}
            className="inline-flex min-h-9 items-center rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-1 text-xs font-semibold text-[var(--color-primary)] transition-colors hover:bg-[var(--color-surface-muted)] disabled:opacity-50"
            onClick={() =>
              onAddRecord?.({
                kind: "decision",
                unitKind: unit.kind,
                unitId: unit.id,
              })
            }
          >
            + Decision
          </button>
        </>
      ) : (
        <span className="px-2 text-xs text-[var(--color-muted-foreground)]">
          {risks} {risks === 1 ? "risk" : "risks"} · {decisions}{" "}
          {decisions === 1 ? "decision" : "decisions"}
        </span>
      )}
    </div>
  );
}

function recordBadgeTone(record: UnitRecord): string {
  if (record.kind === "decision") {
    return "border-[var(--color-border)] bg-[var(--color-surface-muted)] text-[var(--color-foreground)]";
  }
  const severity = record.details.find(([label]) => label === "Severity")?.[1];
  return severity === "Blocked"
    ? "border-[var(--color-destructive)]/40 bg-[var(--color-destructive)]/10 text-[var(--color-destructive)]"
    : "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300";
}

function recordBadgeLabel(record: UnitRecord): string {
  if (record.kind === "decision") return "Decision";
  const severity = record.details.find(([label]) => label === "Severity")?.[1];
  return severity ? `Risk · ${severity}` : "Risk";
}

function recordInlineDetails(record: UnitRecord): {
  readonly summary: string;
  readonly incomplete: boolean;
} {
  const impact = record.details.find(([label]) => label === "Impact")?.[1];
  if (record.kind === "risk") {
    const mitigation = record.details.find(([label]) => label === "Mitigation")?.[1];
    const parts = [
      impact ? `Impact: ${impact}` : null,
      mitigation ? `Mitigation: ${mitigation}` : null,
    ].filter(Boolean);
    return { summary: parts.join(" · "), incomplete: !impact || !mitigation };
  }
  const deadline = record.details.find(([label]) => label === "Deadline")?.[1];
  const parts = [
    impact ? `Impact: ${impact}` : null,
    deadline && deadline !== "None" ? `Due: ${deadline}` : null,
  ].filter(Boolean);
  return { summary: parts.join(" · "), incomplete: !impact };
}

function SavedRecordActions({
  record,
  editable,
}: {
  readonly record: UnitRecord;
  readonly editable?: boolean | undefined;
}): JSX.Element | null {
  const { deleteRecord, editRecord } = useContext(OverviewRecordContext);
  const stableId = record.stableId;
  if (editable === false || !stableId || (!editRecord && !deleteRecord)) return null;
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {editRecord ? (
        <button
          type="button"
          aria-label={`Edit ${record.kind}: ${record.text}`}
          onClick={() => editRecord(record.kind, stableId)}
          className="min-h-8 rounded border border-[var(--color-border)] px-2 py-0.5 text-xs font-medium text-[var(--color-primary)] hover:bg-[var(--color-surface-hover)]"
        >
          Edit
        </button>
      ) : null}
      {deleteRecord ? (
        <DeleteRecordButton record={record} onConfirm={() => deleteRecord(record.kind, stableId)} />
      ) : null}
    </div>
  );
}

function SavedRecordRow({
  record,
  editable,
}: {
  readonly record: UnitRecord;
  readonly editable?: boolean | undefined;
}): JSX.Element {
  const { summary, incomplete } = recordInlineDetails(record);
  return (
    <li className="flex min-w-0 flex-wrap items-start justify-between gap-2 border-t border-[var(--color-border-subtle)] px-4 py-2 text-sm first:border-t-0">
      <div
        id={`show-in-report:${record.key}`}
        tabIndex={-1}
        className="min-w-0 flex-1 space-y-0.5 focus-visible:outline-2 focus-visible:outline-[var(--color-ring)]"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center rounded px-1.5 py-0.5 text-xs font-semibold ${recordBadgeTone(record)}`}
          >
            {recordBadgeLabel(record)}
          </span>
          <span className="font-medium break-words text-[var(--color-foreground)]">
            {record.text}
          </span>
          {incomplete ? (
            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-xs font-medium text-amber-800 dark:text-amber-300">
              Incomplete
            </span>
          ) : null}
        </div>
        {summary ? (
          <p className="break-words text-xs text-[var(--color-muted-foreground)]">{summary}</p>
        ) : null}
      </div>
      <SavedRecordActions record={record} editable={editable} />
    </li>
  );
}

function DeleteRecordButton({
  record,
  onConfirm,
}: {
  readonly record: UnitRecord;
  readonly onConfirm: () => void;
}) {
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger
        aria-label={`Delete ${record.kind}: ${record.text}`}
        className="min-h-8 rounded border border-[var(--color-border)] px-2 py-0.5 text-xs font-medium text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-destructive)]"
      >
        Delete
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-(--layer-overlay) bg-overlay" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-(--layer-dialog) w-[min(92vw,24rem)] -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-card p-4 shadow-lg">
          <AlertDialog.Title className="text-base font-semibold">
            Delete this {record.kind}?
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-1 text-sm text-[var(--color-muted-foreground)]">
            {record.text}
          </AlertDialog.Description>
          <div className="mt-4 flex justify-end gap-2">
            <AlertDialog.Cancel className="min-h-9 rounded border border-[var(--color-border)] px-3 text-sm">
              Cancel
            </AlertDialog.Cancel>
            <AlertDialog.Action
              onClick={onConfirm}
              className="min-h-9 rounded bg-[var(--color-destructive)] px-3 text-sm font-semibold text-white"
            >
              Delete
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

export function OverviewUnitSavedRecordsList({
  unit,
  editable,
}: {
  readonly unit: StatusOverviewUnit;
  readonly editable?: boolean | undefined;
}): JSX.Element | null {
  const records = unit.records ?? [];
  if (records.length === 0) return null;
  return (
    <ul
      aria-label={`Risks and decisions for ${unit.name}`}
      className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)]/25"
    >
      {records.map((record) => (
        <SavedRecordRow key={record.key} record={record} editable={editable} />
      ))}
    </ul>
  );
}
