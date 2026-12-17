import { AlertDialog } from "@weeklyreport/ui/components/ui/alert-dialog";
import { type JSX, useContext } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { statusLabel } from "../../../../shared/lib/status/status-presentation";
import type { StatusOverviewUnit } from "../../model/status-overview-next-step/status-overview";
import type { ItemHandlers } from "../status-overview-inline-item-editor/status-overview-item-handlers";
import { OverviewRecordContext } from "./overview-record-context";

type UnitRecord = NonNullable<StatusOverviewUnit["records"]>[number];

type LeadOverviewT = AppTranslator<"leadOverview">;

function kindLabel(record: UnitRecord, t: LeadOverviewT): string {
  return record.kind === "decision" ? t("sv.dk") : t("sv.rk");
}

export function OverviewUnitRecords({
  unit,
  editable,
  onAddRecord,
}: {
  readonly unit: StatusOverviewUnit;
  readonly editable?: boolean | undefined;
  readonly onAddRecord: ItemHandlers["onAddRecord"];
}): JSX.Element | null {
  const t = useTranslations("leadOverview");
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
            {t("sv.ar")}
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
            {t("sv.ad")}
          </button>
        </>
      ) : (
        <span className="px-2 text-xs text-[var(--color-muted-foreground)]">
          {t("sv.c", { risks, decisions })}
        </span>
      )}
    </div>
  );
}

function recordBadgeTone(record: UnitRecord, t: LeadOverviewT, locale: AppLocale): string {
  if (record.kind === "decision") {
    return "border-[var(--color-border)] bg-[var(--color-surface-muted)] text-[var(--color-foreground)]";
  }
  const severity = record.details.find(([label]) => label === t("sh.sv"))?.[1];
  return severity === statusLabel("blocked", "screen", locale)
    ? "border-[var(--color-destructive)]/40 bg-[var(--color-destructive)]/10 text-[var(--color-destructive)]"
    : "border-[var(--color-status-at-risk-border)] bg-[var(--color-status-at-risk-bg)] text-[var(--color-status-at-risk-fg)]";
}

function recordBadgeLabel(record: UnitRecord, t: LeadOverviewT): string {
  if (record.kind === "decision") return t("sh.dc");
  const severity = record.details.find(([label]) => label === t("sh.sv"))?.[1];
  return severity ? t("sv.rs", { severity }) : t("sh.r");
}

function recordInlineDetails(
  record: UnitRecord,
  t: LeadOverviewT,
): {
  readonly summary: string;
  readonly incomplete: boolean;
} {
  const impact = record.details.find(([label]) => label === t("sh.i"))?.[1];
  if (record.kind === "risk") {
    const mitigation = record.details.find(([label]) => label === t("sh.m"))?.[1];
    const parts = [
      impact ? t("sv.il", { text: impact }) : null,
      mitigation ? t("sv.ml", { text: mitigation }) : null,
    ].filter(Boolean);
    return { summary: parts.join(" · "), incomplete: !impact || !mitigation };
  }
  const deadline = record.details.find(([label]) => label === t("sh.dl"))?.[1];
  const parts = [
    impact ? t("sv.il", { text: impact }) : null,
    deadline && deadline !== t("sh.no") ? t("sv.dl", { text: deadline }) : null,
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
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const { deleteRecord, editRecord } = useContext(OverviewRecordContext);
  const stableId = record.stableId;
  if (editable === false || !stableId || (!editRecord && !deleteRecord)) return null;
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {editRecord ? (
        <button
          type="button"
          aria-label={t("sv.er", { kind: kindLabel(record, t), text: record.text })}
          onClick={() => editRecord(record.kind, stableId)}
          className="min-h-8 rounded border border-[var(--color-border)] px-2 py-0.5 text-xs font-medium text-[var(--color-primary)] hover:bg-[var(--color-surface-hover)]"
        >
          {tc("actions.edit")}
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
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const { summary, incomplete } = recordInlineDetails(record, t);
  return (
    <li className="flex min-w-0 flex-wrap items-start justify-between gap-2 border-t border-[var(--color-border-subtle)] px-4 py-2 text-sm first:border-t-0">
      <div
        id={`show-in-report:${record.key}`}
        tabIndex={-1}
        className="min-w-0 flex-1 space-y-0.5 focus-visible:outline-2 focus-visible:outline-[var(--color-ring)]"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center rounded px-1.5 py-0.5 text-xs font-semibold ${recordBadgeTone(record, t, locale)}`}
          >
            {recordBadgeLabel(record, t)}
          </span>
          <span className="font-medium break-words text-[var(--color-foreground)]">
            {record.text}
          </span>
          {incomplete ? (
            <span className="rounded bg-[var(--color-status-at-risk-bg)] px-1.5 py-0.5 text-xs font-medium text-[var(--color-status-at-risk-fg)]">
              {t("sv.in")}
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
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const kind = kindLabel(record, t);
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger
        aria-label={t("sv.dr", { kind, text: record.text })}
        className="min-h-8 rounded border border-[var(--color-border)] px-2 py-0.5 text-xs font-medium text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-destructive)]"
      >
        {tc("actions.delete")}
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-(--layer-overlay) bg-overlay" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-(--layer-dialog) w-[min(92vw,24rem)] -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-card p-4 shadow-lg">
          <AlertDialog.Title className="text-base font-semibold">
            {t("sv.dt", { kind })}
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-1 text-sm text-[var(--color-muted-foreground)]">
            {record.text}
          </AlertDialog.Description>
          <div className="mt-4 flex justify-end gap-2">
            <AlertDialog.Cancel className="min-h-9 rounded border border-[var(--color-border)] px-3 text-sm">
              {tc("actions.cancel")}
            </AlertDialog.Cancel>
            <AlertDialog.Action
              onClick={onConfirm}
              className="min-h-9 rounded bg-[var(--color-destructive)] px-3 text-sm font-semibold text-white"
            >
              {tc("actions.delete")}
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
  const t = useTranslations("leadOverview");
  const records = unit.records ?? [];
  if (records.length === 0) return null;
  return (
    <ul
      aria-label={t("sv.ll", { name: unit.name })}
      className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)]/25"
    >
      {records.map((record) => (
        <SavedRecordRow key={record.key} record={record} editable={editable} />
      ))}
    </ul>
  );
}
