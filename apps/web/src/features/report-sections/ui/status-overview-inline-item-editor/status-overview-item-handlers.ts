import type { ItemWorkflowStatus } from "@weeklyreport/shared";

import type { ItemStatusInput } from "../../model/lead-actions/lead-item-status-patch";
import type {
  StatusOverviewCreateTarget,
  StatusOverviewEditTarget,
  StatusOverviewItem,
  StatusOverviewRecordTarget,
} from "../../model/status-overview-next-step/status-overview";
import type {
  PlanVerdict,
  PlanVerdictRequest,
} from "../../model/status-overview-next-step/status-overview-verdict";
import type { PasteStatus } from "../overview-record-context/overview-entry-input";
import type {
  StatusOverviewEditorSlot,
  StatusOverviewRecordSlot,
} from "../status-overview-activity-draft/status-overview-editor-slot";

/** The earlier work an answer is given for. */
export interface VerdictSubject extends Pick<
  StatusOverviewItem,
  "key" | "recordId" | "stableId" | "text"
> {
  /** The record itself, when the work is older than the immediately preceding week. */
  readonly prior?: PlanVerdictRequest["prior"] | undefined;
}

/** Records the answer for an earlier work; resolves to a failure message, or null when recorded. */
export type VerdictHandler = (
  item: VerdictSubject,
  verdict: PlanVerdict,
  reason?: string,
) => Promise<string | null>;

export interface SetStatusOptions {
  readonly focusKey?: string | undefined;
  readonly input?: ItemStatusInput | undefined;
}

export type SetStatusHandler =
  | ((
      item: StatusOverviewItem,
      status: ItemWorkflowStatus,
      options?: SetStatusOptions,
    ) => Promise<string | null>)
  | ((item: StatusOverviewItem, status: ItemWorkflowStatus, options?: SetStatusOptions) => void);

export type SetStagesHandler =
  | ((
      item: StatusOverviewItem,
      stageNames: readonly string[],
      focusKey?: string,
    ) => Promise<string | null>)
  | ((item: StatusOverviewItem, stageNames: readonly string[], focusKey?: string) => void);

/** Overview row callbacks threaded from the shell into every timeline lane. */
export interface ItemHandlers {
  readonly editable?: boolean | undefined;
  readonly editorSlot?: StatusOverviewEditorSlot | undefined;
  readonly recordSlot?: StatusOverviewRecordSlot | undefined;
  readonly onEditItem?: ((target: StatusOverviewEditTarget) => void) | undefined;
  /** Commits the inline in-place text edit of one editable item. */
  readonly onEditItemText?: ((item: StatusOverviewItem, text: string) => void) | undefined;
  readonly onAddItem?: ((target: StatusOverviewCreateTarget, text: string) => void) | undefined;
  readonly onPasteLines?:
    | ((target: StatusOverviewCreateTarget, lines: readonly string[], rawCount: number) => void)
    | undefined;
  readonly pasteStatusByKey?: Readonly<Record<string, PasteStatus>> | undefined;
  readonly keptNextStableIds?: ReadonlySet<string> | undefined;
  readonly onAddRecord?: ((target: StatusOverviewRecordTarget) => void) | undefined;
  readonly onPlanItem?: ((item: StatusOverviewItem) => void) | undefined;
  readonly onMoveItem?:
    ((item: StatusOverviewItem, target: "current" | "next", focusKey?: string) => void) | undefined;
  readonly onConfirmItem?: ((item: StatusOverviewItem) => void) | undefined;
  readonly onSetStatus?: SetStatusHandler | undefined;
  readonly onSetStages?: SetStagesHandler | undefined;
  readonly ownedStages?: readonly string[] | undefined;
  readonly ownedStageStarts?: readonly string[] | undefined;
  readonly onResolvePlan?: ((item: StatusOverviewItem, focusKey?: string) => void) | undefined;
  readonly onRestorePlan?: ((item: StatusOverviewItem, focusKey?: string) => void) | undefined;
  readonly onVerdict?: VerdictHandler | undefined;
  /** Linked Next commitment on the same Current item (never a type-flip). The
   * promise form is the audited replacement path, which reports its own
   * failure so the editor can retain the chosen text. */
  readonly onLinkedContinuation?:
    ((item: StatusOverviewItem, text: string) => void | Promise<void>) | undefined;
  /** Promotes the linked Next into the active result. */
  readonly onPromoteContinuation?: ((item: StatusOverviewItem) => void) | undefined;
  /** Reports an open linked-continuation editor by its stable id. */
  readonly onLinkedEditingChange?: ((editorId: string, editing: boolean) => void) | undefined;
  /** Routes an unconfirmed carried row from the read-only preview back to Step 2. */
  readonly onClarify?: ((item: StatusOverviewItem) => void) | undefined;
}
