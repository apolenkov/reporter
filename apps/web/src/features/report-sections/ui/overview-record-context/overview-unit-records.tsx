import { Button } from "@weeklyreport/ui/components/ui/button";
import { CircleAlert, MessageSquare, OctagonAlert, Pencil } from "lucide-react";
import { type JSX, useContext } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { statusLabel } from "../../../../shared/lib/status/status-presentation";
import { reviewRecordAnchor } from "../../../../shared/ui/feedback/review-record-focus";
import { WeekRecordRow } from "../../../../shared/ui/layout/week-record-row";
import type { StatusOverviewUnit } from "../../model/status-overview-next-step/status-overview";
import type { ItemHandlers } from "../status-overview-inline-item-editor/status-overview-item-handlers";
import { useOverviewLayout } from "../week-page/overview-layout-context";
import { DeleteRecordButton } from "./delete-record-button";
import { OverviewRecordContext } from "./overview-record-context";

export type UnitRecord = NonNullable<StatusOverviewUnit["records"]>[number];

type LeadOverviewT = AppTranslator<"leadOverview">;

export function kindLabel(record: UnitRecord, t: LeadOverviewT): string {
  return record.kind === "decision" ? t("sv.dk") : t("sv.rk");
}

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

function canShowUnitStarts({ unit, editable, onAddRecord }: OverviewUnitRecordsProps): boolean {
  if (unit.historical) return false;
  return editable === true || onAddRecord !== undefined;
}

interface OverviewUnitRecordsProps {
  readonly unit: StatusOverviewUnit;
  readonly editable?: boolean | undefined;
  readonly onAddRecord: ItemHandlers["onAddRecord"];
}

export function OverviewUnitRecords(props: OverviewUnitRecordsProps): JSX.Element | null {
  const { unit, onAddRecord } = props;
  const t = useTranslations("leadOverview");
  const quiet = useOverviewLayout() === "week-page";
  const canShowStart = canShowUnitStarts(props);
  const records = unit.records ?? [];
  // The week page counts the records on its own toggle.
  if (!canShowStart && (quiet || records.length === 0)) return null;
  const variant = quiet ? "bare" : "outline";
  const startClass = quiet ? QUIET_START : undefined;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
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

function recordBadgeTone(record: UnitRecord): string {
  if (record.kind === "decision") {
    return "border-[var(--color-border)] bg-[var(--color-surface-muted)] text-[var(--color-foreground)]";
  }
  // The raw severity code decides, so a record projected in one language keeps
  // its meaning after the reader switches the page to the other one.
  return record.severity === "blocked"
    ? "border-[var(--color-destructive)]/40 bg-[var(--color-destructive)]/10 text-[var(--color-destructive)]"
    : "border-[var(--color-status-at-risk-border)] bg-[var(--color-status-at-risk-bg)] text-[var(--color-status-at-risk-fg)]";
}

export function recordBadgeLabel(record: UnitRecord, t: LeadOverviewT, locale: AppLocale): string {
  if (record.kind === "decision") return t("sh.dc");
  const severity = record.severity && statusLabel(record.severity, "screen", locale);
  return severity ? t("sv.rs", { severity }) : t("sh.r");
}

function RecordBadge(props: SavedRecordProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const blocked = props.record.severity === "blocked";
  const RiskIcon = blocked ? OctagonAlert : CircleAlert;
  const Icon = props.record.kind === "decision" ? MessageSquare : RiskIcon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-semibold ${recordBadgeTone(props.record)}`}
    >
      <Icon aria-hidden="true" className="size-4" />
      {recordBadgeLabel(props.record, t, locale)}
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

export function recordInlineDetails(
  record: UnitRecord,
  t: LeadOverviewT,
): { readonly summary: string; readonly incomplete: boolean } {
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

export function recordField(record: UnitRecord, t: LeadOverviewT): string {
  if (!detailValue(record, t("sh.i"))) return "impact";
  return record.kind === "risk" ? "mitigation" : "text";
}

function SavedRecordActions({ record, editable }: SavedRecordProps): JSX.Element | null {
  const t = useTranslations("leadOverview");
  const wrapper =
    useOverviewLayout() === "week-page"
      ? "week-record-buttons flex items-center gap-2"
      : "flex shrink-0 items-center md:pr-1";
  const { deleteRecord, editRecord } = useContext(OverviewRecordContext);
  const stableId = record.stableId;
  if (editable === false || !stableId || (!editRecord && !deleteRecord)) return null;
  return (
    <div className={wrapper}>
      {deleteRecord ? (
        <DeleteRecordButton
          kind={kindLabel(record, t)}
          text={record.text}
          onConfirm={deleteRecord.bind(undefined, record.kind, stableId)}
        />
      ) : null}
      {editRecord && (
        <EditRecordButton
          record={record}
          onEdit={() => {
            editRecord(record.kind, stableId);
          }}
        />
      )}
    </div>
  );
}

const baseRecordClass = "min-w-0 border-t border-[var(--color-border-subtle)] px-4 py-2 text-sm";
const inlineRecordClass =
  "flex min-h-[calc(var(--touch-target-min)+1.0625rem)] flex-wrap items-start justify-between gap-2";

function SavedRecordRow({ record, editable }: SavedRecordProps): JSX.Element {
  const weekly = useOverviewLayout() === "week-page";
  const text = <SavedRecordText record={record} weekly={weekly} />;
  const actions = <SavedRecordActions record={record} editable={editable} />;
  const status = (
    <span className="inline-flex min-h-11 items-center">
      <RecordBadge record={record} />
    </span>
  );
  return (
    <li
      id={record.recordId ? reviewRecordAnchor(record.kind, record.recordId) : undefined}
      tabIndex={-1}
      className={weekly ? baseRecordClass : `${baseRecordClass} ${inlineRecordClass}`}
    >
      {weekly ? (
        <WeekRecordRow status={status} actions={actions}>
          {text}
        </WeekRecordRow>
      ) : (
        <>
          {text}
          {actions}
        </>
      )}
    </li>
  );
}

type OverviewUnitSavedRecordsListProps = Pick<OverviewUnitRecordsProps, "unit" | "editable">;

export function OverviewUnitSavedRecordsList(
  props: OverviewUnitSavedRecordsListProps,
): JSX.Element | null {
  const t = useTranslations("leadOverview");
  const records = props.unit.records ?? [];
  if (records.length === 0) return null;
  return (
    <ul aria-label={t("sv.ll", { name: props.unit.name })} className="min-w-0">
      {records.map((record) => (
        <SavedRecordRow key={record.key} record={record} editable={props.editable} />
      ))}
    </ul>
  );
}

function SavedRecordText({ record, weekly }: SavedRecordProps & { readonly weekly: boolean }) {
  const t = useTranslations("leadOverview");
  const { summary, incomplete } = recordInlineDetails(record, t);
  return (
    <div
      id={`show-in-report:${record.key}`}
      tabIndex={-1}
      className={`min-w-0 flex-1 focus-visible:outline-2 focus-visible:outline-[var(--color-ring)] ${weekly ? "space-y-2" : "space-y-0.5"}`}
    >
      <div className={`flex flex-wrap items-center gap-2 ${weekly ? "min-h-11" : ""}`}>
        {!weekly && <RecordBadge record={record} />}
        <span className="font-medium break-words text-[var(--color-foreground)]">
          {record.text}
        </span>
        {record.authorName && <span className="text-muted-foreground">{record.authorName}</span>}
        {incomplete ? (
          <span className="rounded bg-[var(--color-status-at-risk-bg)] px-1.5 py-0.5 text-xs font-medium text-[var(--color-status-at-risk-fg)]">
            {record.unfinishedLabel ?? t("sv.in")}
          </span>
        ) : null}
      </div>
      {summary ? (
        <p className="break-words text-compact text-[var(--color-muted-foreground)]">{summary}</p>
      ) : null}
    </div>
  );
}

function EditRecordButton({
  record,
  onEdit,
}: {
  readonly record: UnitRecord;
  readonly onEdit: () => void;
}) {
  const t = useTranslations("leadOverview");
  return (
    <Button
      type="button"
      variant="bare"
      className="size-11 text-muted-foreground"
      size="sm"
      data-overview-focus={`finish-${record.key}`}
      data-record-field={recordField(record, t)}
      aria-label={t("sv.er", { kind: kindLabel(record, t), text: record.text })}
      onClick={onEdit}
    >
      <Pencil aria-hidden="true" className="size-4" />
    </Button>
  );
}
