import type { ReportHealthPulse } from "../../model/lead-submit-readiness/report-health-pulse";
import type {
  buildStatusOverviewLineage,
  StatusOverviewLineageRow,
} from "../../model/stage-ownership/status-overview-lineage";
import type {
  StatusOverviewCreateTarget,
  StatusOverviewEditTarget,
  StatusOverviewItem,
  StatusOverviewModel,
  StatusOverviewRecordTarget,
  StatusOverviewUnit,
} from "../../model/status-overview-next-step/status-overview";
import type { PasteStatus } from "../overview-record-context/overview-entry-input";
import type { StatusOverviewActivityFieldsChange } from "../status-overview-activity-draft/status-overview-activity-editor";
import type {
  StatusOverviewEditorSlot,
  StatusOverviewRecordSlot,
} from "../status-overview-activity-draft/status-overview-editor-slot";
import type {
  SetStagesHandler,
  SetStatusHandler,
  VerdictHandler,
} from "../status-overview-inline-item-editor/status-overview-item-handlers";

export interface StatusOverviewProps {
  readonly lineage?: ReturnType<typeof buildStatusOverviewLineage> | undefined;
  readonly editable?: boolean;
  readonly health?: ReportHealthPulse | undefined;
  readonly editorSlot?: StatusOverviewEditorSlot | undefined;
  readonly recordSlot?: StatusOverviewRecordSlot | undefined;
  readonly model: StatusOverviewModel;
  readonly onEditItem?: ((target: StatusOverviewEditTarget) => void) | undefined;
  /** Commits the inline in-place text edit of one editable item. */
  readonly onEditItemText?: ((item: StatusOverviewItem, text: string) => void) | undefined;
  readonly onAddItem?: ((target: StatusOverviewCreateTarget, text: string) => void) | undefined;
  /** Splits multi-line clipboard paste into separate draft items for a unit week. */
  readonly onPasteLines?:
    | ((target: StatusOverviewCreateTarget, lines: readonly string[], rawCount: number) => void)
    | undefined;
  readonly pasteStatusByKey?: Readonly<Record<string, PasteStatus>> | undefined;
  /** Hides the read-only Last week column for the focused 2-column authoring step. */
  readonly hidePreviousColumn?: boolean | undefined;
  /** The interactive steps above the cards already include the fold action. */
  readonly hideStepsList?: boolean | undefined;
  /** Prior-plan stableIds already confirmed as staying in Next week in this session. */
  readonly keptNextStableIds?: ReadonlySet<string> | undefined;
  /** Starts a risk or decision already bound to the unit it was raised from. */
  readonly onAddRecord?: ((target: StatusOverviewRecordTarget) => void) | undefined;
  readonly ownedStageStartsForProduct?: ((productId: string) => readonly string[]) | undefined;
  readonly onPlanItem?: ((item: StatusOverviewItem) => void) | undefined;
  readonly onMoveItem?:
    ((item: StatusOverviewItem, target: "current" | "next", focusKey?: string) => void) | undefined;
  readonly onConfirmItem?: ((item: StatusOverviewItem) => void) | undefined;
  readonly onSetStatus?: SetStatusHandler | undefined;
  readonly onSetStages?: SetStagesHandler | undefined;
  readonly onResolvePlan?: ((item: StatusOverviewItem, focusKey?: string) => void) | undefined;
  readonly onRestorePlan?: ((item: StatusOverviewItem, focusKey?: string) => void) | undefined;
  readonly onVerdict?: VerdictHandler | undefined;
  /** An open editor must be saved or cancelled before another plan can be answered. */
  readonly planActionsBlocked?: boolean | undefined;
  /** Unconfirmed carried continuations; the confirm-all action shows above zero. */
  readonly pendingReviewCount?: number | undefined;
  readonly onConfirmAll?: (() => void) | undefined;
  /** Linked Next commitment on the same Current item (never a type-flip); the
   * promise form is the audited replacement path. */
  readonly onLinkedContinuation?:
    ((item: StatusOverviewItem, text: string) => void | Promise<void>) | undefined;
  /** Promotes the linked Next into the active result (audited server command). */
  readonly onPromoteContinuation?: ((item: StatusOverviewItem) => void) | undefined;
  /** Reports an open linked-continuation editor by its stable id. */
  readonly onLinkedEditingChange?: ((editorId: string, editing: boolean) => void) | undefined;
  readonly detailsHref?: string | undefined;
  readonly autosaveStatus?: string | undefined;
  /** Enable the per-activity weekly title/description editor. */
  readonly activityFieldsEditable?: boolean | undefined;
  readonly onActivityFieldsChange?:
    ((activityId: string, next: StatusOverviewActivityFieldsChange) => void) | undefined;
  readonly onActivityFieldsPendingChange?:
    ((activityId: string, pending: boolean) => void) | undefined;
}

/** Every focus target that belongs to one unit card. */
export function unitTargets({
  unit,
  rows,
}: {
  readonly unit: StatusOverviewUnit;
  readonly rows: readonly StatusOverviewLineageRow[];
}): Set<string> {
  const targets = new Set([unit.key, `add:${unit.key}`, `add:${unit.key}:next`]);
  for (const record of unit.records ?? []) targets.add(`finish-${record.key}`);
  for (const item of rows
    .flatMap((row) => [row.current, row.next])
    .filter((entry) => entry !== null)) {
    const id = item.stableId ?? item.recordId ?? item.key;
    targets.add(`title:${item.source}:${id}`);
    targets.add(`edit:${item.source}:${id}`);
    targets.add(`confirm:${item.source}:${id}`);
  }
  return targets;
}

// The header alone is worth paper with a note, an alarm or an unexplained mark.
function headerHasNews(unit: StatusOverviewUnit): boolean {
  return (
    unit.status === "blocked" ||
    unit.status === "at-risk" ||
    Boolean(unit.unbackedMark ?? unit.activityFields?.description?.trim())
  );
}

// Without news in the header or a record of a shown week, the card is empty on paper.
export function isEmptyOnPaper(
  unit: StatusOverviewUnit,
  rows: readonly StatusOverviewLineageRow[],
  hidePreviousColumn?: boolean,
): boolean {
  if (headerHasNews(unit) || (unit.records?.length ?? 0) > 0) return false;
  return rows.every(
    (row) =>
      row.current === null &&
      row.next === null &&
      row.answerState !== "pending" &&
      (hidePreviousColumn === true || row.last === null),
  );
}
