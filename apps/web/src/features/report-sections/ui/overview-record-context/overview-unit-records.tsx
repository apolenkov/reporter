import { Button } from "@weeklyreport/ui/components/ui/button";
import { type Dispatch, type JSX, type SetStateAction, useContext, useState } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { statusLabel } from "../../../../shared/lib/status/status-presentation";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import type { StatusOverviewUnit } from "../../model/status-overview-next-step/status-overview";
import type { ItemHandlers } from "../status-overview-inline-item-editor/status-overview-item-handlers";
import { useOverviewLayout } from "../week-page/overview-layout-context";
import { OverviewRecordContext } from "./overview-record-context";

type UnitRecord = NonNullable<StatusOverviewUnit["records"]>[number];

type LeadOverviewT = AppTranslator<"leadOverview">;

function kindLabel(record: UnitRecord, t: LeadOverviewT): string {
  return record.kind === "decision" ? t("sv.dk") : t("sv.rk");
}

/** "2 risks · 1 decision"; a kind without records is left out. */
export function recordCountsText(
  records: readonly Pick<UnitRecord, "kind">[],
  t: LeadOverviewT,
): string {
  const risks = records.filter((record) => record.kind === "risk").length;
  const decisions = records.length - risks;
  return [
    risks > 0 ? t("sv.rc", { count: risks }) : null,
    decisions > 0 ? t("sv.dc", { count: decisions }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function detailValue(record: UnitRecord, label: string): string | undefined {
  return record.details.find(([entryLabel]) => entryLabel === label)?.[1] ?? undefined;
}

const QUIET_START =
  "min-h-11 rounded-[var(--radius-sm)] px-2 text-sm font-semibold text-[var(--color-primary)] underline-offset-4 hover:underline";

interface RecordStartButtonProps {
  readonly unit: StatusOverviewUnit;
  readonly onAddRecord: ItemHandlers["onAddRecord"];
  readonly variant: "bare" | "outline";
  readonly startClass: string | undefined;
  readonly recordKind: "risk" | "decision";
}

function RecordStartButton(props: RecordStartButtonProps): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <Button
      type="button"
      variant={props.variant}
      size="sm"
      className={props.startClass}
      disabled={!props.onAddRecord}
      data-overview-focus={`add-${props.recordKind}:${props.unit.key}`}
      onClick={() =>
        props.onAddRecord?.({
          kind: props.recordKind,
          unitKind: props.unit.kind,
          unitId: props.unit.id,
        })
      }
    >
      {t(props.recordKind === "risk" ? "sv.ar" : "sv.ad")}
    </Button>
  );
}

function RecordStartButtons(props: Omit<RecordStartButtonProps, "recordKind">): JSX.Element {
  return (
    <>
      <RecordStartButton {...props} recordKind="risk" />
      <RecordStartButton {...props} recordKind="decision" />
    </>
  );
}

function canShowUnitStarts(
  unit: StatusOverviewUnit,
  editable: boolean | undefined,
  onAddRecord: ItemHandlers["onAddRecord"],
): boolean {
  if (unit.historical) return false;
  return editable === true || onAddRecord !== undefined;
}

interface OverviewUnitRecordsProps {
  readonly unit: StatusOverviewUnit;
  readonly editable?: boolean | undefined;
  readonly onAddRecord: ItemHandlers["onAddRecord"];
}

export function OverviewUnitRecords(props: OverviewUnitRecordsProps): JSX.Element | null {
  const { unit, editable, onAddRecord } = props;
  const t = useTranslations("leadOverview");
  const quiet = useOverviewLayout() === "week-page";
  const canShowStart = canShowUnitStarts(unit, editable, onAddRecord);
  const records = unit.records ?? [];
  // The week page counts the records on its own toggle.
  if (!canShowStart && (quiet || records.length === 0)) return null;
  const variant = quiet ? "bare" : "outline";
  const startClass = quiet ? QUIET_START : undefined;
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-sm">
      {canShowStart ? (
        <RecordStartButtons
          unit={unit}
          onAddRecord={onAddRecord}
          variant={variant}
          startClass={startClass}
        />
      ) : (
        <span className="px-2 text-xs text-[var(--color-muted-foreground)]">
          {recordCountsText(records, t)}
        </span>
      )}
    </div>
  );
}

function recordBadgeTone(record: UnitRecord, t: LeadOverviewT, locale: AppLocale): string {
  if (record.kind === "decision") {
    return "border-[var(--color-border)] bg-[var(--color-surface-muted)] text-[var(--color-foreground)]";
  }
  const severity = detailValue(record, t("sh.sv"));
  return severity === statusLabel("blocked", "screen", locale)
    ? "border-[var(--color-destructive)]/40 bg-[var(--color-destructive)]/10 text-[var(--color-destructive)]"
    : "border-[var(--color-status-at-risk-border)] bg-[var(--color-status-at-risk-bg)] text-[var(--color-status-at-risk-fg)]";
}

function recordBadgeLabel(record: UnitRecord, t: LeadOverviewT): string {
  if (record.kind === "decision") return t("sh.dc");
  const severity = detailValue(record, t("sh.sv"));
  return severity ? t("sv.rs", { severity }) : t("sh.r");
}

interface RecordBadgeProps {
  readonly record: UnitRecord;
}

function RecordBadge(props: RecordBadgeProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  return (
    <span
      className={`inline-flex items-center rounded px-1.5 py-0.5 text-xs font-semibold ${recordBadgeTone(props.record, t, locale)}`}
    >
      {recordBadgeLabel(props.record, t)}
    </span>
  );
}

function riskInlineDetails(record: UnitRecord, t: LeadOverviewT, impact: string | undefined) {
  const mitigation = detailValue(record, t("sh.m"));
  const parts = [
    impact ? t("sv.il", { text: impact }) : null,
    mitigation ? t("sv.ml", { text: mitigation }) : null,
  ].filter(Boolean);
  return { summary: parts.join(" · "), incomplete: !impact || !mitigation };
}

function decisionInlineDetails(record: UnitRecord, t: LeadOverviewT, impact: string | undefined) {
  const deadline = detailValue(record, t("sh.dl"));
  const parts = [
    impact ? t("sv.il", { text: impact }) : null,
    deadline && deadline !== t("sh.no") ? t("sv.dl", { text: deadline }) : null,
  ].filter(Boolean);
  return { summary: parts.join(" · "), incomplete: !impact };
}

function recordInlineDetails(
  record: UnitRecord,
  t: LeadOverviewT,
): {
  readonly summary: string;
  readonly incomplete: boolean;
} {
  const impact = detailValue(record, t("sh.i"));
  return record.kind === "risk"
    ? riskInlineDetails(record, t, impact)
    : decisionInlineDetails(record, t, impact);
}

export function hasIncompleteRecord(records: readonly UnitRecord[], t: LeadOverviewT): boolean {
  return records.some((record) => recordInlineDetails(record, t).incomplete);
}

interface SavedRecordProps {
  readonly record: UnitRecord;
  readonly editable?: boolean | undefined;
}

// A record command bound to this row's kind and stable id.
function boundUnitAction<K>(
  action: (kind: K, stableId: string) => void,
  kind: K,
  stableId: string,
): () => void {
  return () => {
    action(kind, stableId);
  };
}

function SavedRecordActions({ record, editable }: SavedRecordProps): JSX.Element | null {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const { deleteRecord, editRecord } = useContext(OverviewRecordContext);
  const stableId = record.stableId;
  if (editable === false || !stableId || (!editRecord && !deleteRecord)) return null;
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {editRecord ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={t("sv.er", { kind: kindLabel(record, t), text: record.text })}
          onClick={boundUnitAction(editRecord, record.kind, stableId)}
        >
          {tc("actions.edit")}
        </Button>
      ) : null}
      {deleteRecord ? (
        <DeleteRecordButton
          record={record}
          onConfirm={boundUnitAction(deleteRecord, record.kind, stableId)}
        />
      ) : null}
    </div>
  );
}

function SavedRecordRow({ record, editable }: SavedRecordProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const { summary, incomplete } = recordInlineDetails(record, t);
  return (
    <li className="flex min-w-0 flex-wrap items-start justify-between gap-2 border-t border-[var(--color-border-subtle)] px-4 py-2 text-sm first:border-t-0">
      <div
        id={`show-in-report:${record.key}`}
        tabIndex={-1}
        className="min-w-0 flex-1 space-y-0.5 focus-visible:outline-2 focus-visible:outline-[var(--color-ring)]"
      >
        <div className="flex flex-wrap items-center gap-2">
          <RecordBadge record={record} />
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
          <p className="break-words text-compact text-[var(--color-muted-foreground)]">{summary}</p>
        ) : null}
      </div>
      <SavedRecordActions record={record} editable={editable} />
    </li>
  );
}

interface DeleteRecordButtonProps {
  readonly record: UnitRecord;
  readonly onConfirm: () => void;
}

// Binds the confirm dialog's open flag to the delete button and its dismissal.
function askingSetter(setAsking: Dispatch<SetStateAction<boolean>>, asking: boolean): () => void {
  return () => {
    setAsking(asking);
  };
}

function DeleteRecordButton({ record, onConfirm }: DeleteRecordButtonProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const kind = kindLabel(record, t);
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="destructive-outline"
        size="sm"
        aria-haspopup="dialog"
        aria-label={t("sv.dr", { kind, text: record.text })}
        onClick={askingSetter(setAsking, true)}
      >
        {tc("actions.delete")}
      </Button>
      <ConfirmDeleteDialog
        open={asking}
        title={t("sv.dt", { kind })}
        preview={record.text}
        onConfirm={() => {
          setAsking(false);
          onConfirm();
        }}
        onCancel={askingSetter(setAsking, false)}
      />
    </>
  );
}

interface OverviewUnitSavedRecordsListProps {
  readonly unit: StatusOverviewUnit;
  readonly editable?: boolean | undefined;
}

export function OverviewUnitSavedRecordsList(
  props: OverviewUnitSavedRecordsListProps,
): JSX.Element | null {
  const t = useTranslations("leadOverview");
  const records = props.unit.records ?? [];
  if (records.length === 0) return null;
  return (
    <ul
      aria-label={t("sv.ll", { name: props.unit.name })}
      className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)]/25"
    >
      {records.map((record) => (
        <SavedRecordRow key={record.key} record={record} editable={props.editable} />
      ))}
    </ul>
  );
}
