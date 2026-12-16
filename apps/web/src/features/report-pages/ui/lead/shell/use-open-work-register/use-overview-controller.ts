import type { LeadStatusOverviewOutput } from "@weeklyreport/shared";
import { type JSX, useCallback, useState } from "react";

import {
  type ActiveRecordEditor,
  buildStatusOverviewLineage,
  type LeadSubmitReadiness,
  ownedStagesForProject,
  type PlanVerdict,
  projectReportHealthPulse,
  projectStatusOverview,
  type StatusOverviewEditorSlot,
  type StatusOverviewItem,
  type StatusOverviewModel,
  type StatusOverviewRecordTarget,
} from "../../../../../report-sections";
import {
  type GuidedWeeklyFlowHandle,
  useGuidedWeeklyFlow,
} from "../guided-weekly-flow/use-guided-weekly-flow";
import type { OverviewItemDialogState } from "../lead-section-preview-auth/lead-status-overview-item-editor";
import { openWorkDisabledReason } from "../lead-status-overview-2/open-work-register-model";
import { recordPanel } from "../overview-active-record/overview-active-record";
import type { ActivityWeeklyFieldsChange } from "../overview-active-record/overview-activity-fields";
import { buildActivityFieldsChange } from "../overview-active-record/overview-activity-fields";
import { overviewInlineItemSlot } from "../overview-active-record/overview-inline-item-slot";
import type { OccupiedWeek } from "../overview-placement-confirmation/overview-placement-confirmation";
import { overviewPlanPresentation } from "../overview-placement-confirmation/overview-plan-presentation";
import { overviewRecordPresentation } from "../overview-placement-confirmation/overview-record-presentation";
import { buildReversibleOverviewActions } from "../overview-record-state/overview-reversible-changes";
import type { CompletionPresentation } from "../presentation/use-completion-presentation";
import { useCompletionPresentation } from "../presentation/use-completion-presentation";
import { useEntryUndo } from "../retained-record-copy-form/use-entry-undo";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";
import {
  type OverviewRecordEditorResult,
  useOverviewRecordEditor,
} from "../use-overview-record-editor/use-overview-record-editor";
import type { LatestOverviewUndo } from "../use-overview-record-editor/use-overview-undo";
import { useOverviewUndo } from "../use-overview-record-editor/use-overview-undo";
import { useOverviewVerdictActions } from "../use-overview-record-editor/use-overview-verdict-actions";
import type { OpenWorkRegisterQuery } from "./use-open-work-register";
import { useOpenWorkRegister } from "./use-open-work-register";
import {
  buildOverviewEditor,
  type OverviewItemEditorResult,
  useOverviewItemEditor,
} from "./use-overview-item-editor";
import {
  type OverviewPlanActionsResult,
  useOverviewPlanActions,
} from "./use-overview-plan-actions";
import { FALLBACK_READINESS, useOverviewReadiness } from "./use-overview-readiness";

export type AvailableEditor = LeadFormEditorHandle;
export type ReadyEditor = Extract<AvailableEditor, { status: "ready" }>;

interface OverviewVerdictState {
  readonly placement: {
    readonly ask: (week: OccupiedWeek) => Promise<boolean>;
    readonly week: OccupiedWeek | null;
    readonly choose: (accept: boolean) => void;
  };
  readonly onVerdict: (
    item: StatusOverviewItem,
    verdict: PlanVerdict,
    reason?: string,
  ) => Promise<string | null>;
  readonly onConfirmAll: () => void;
  readonly pendingReviewCount: number;
  readonly onAddRecord: (target: StatusOverviewRecordTarget) => void;
}

interface OverviewReasonIssue {
  readonly label: string;
  readonly overviewFocus: string;
}

interface OverviewEditingResult {
  readonly dialog: OverviewItemEditorResult;
  readonly plan: OverviewPlanActionsResult;
  readonly record: OverviewRecordEditorResult;
  readonly planPresentation: ReturnType<typeof overviewPlanPresentation>;
  readonly recordPresentation: ReturnType<typeof overviewRecordPresentation>;
  readonly itemSlot: StatusOverviewEditorSlot | undefined;
  readonly itemEditor: JSX.Element | undefined;
  readonly pendingInput: boolean;
}

export interface OverviewControllerResult extends OverviewEditingResult {
  readonly readyEditor: ReadyEditor | null;
  readonly ownedStageStartsForProduct: ((productId: string) => string[]) | undefined;
  readonly canEdit: boolean;
  readonly canStartAction: boolean;
  readonly completion: CompletionPresentation;
  readonly model: StatusOverviewModel;
  readonly lineage: ReturnType<typeof buildStatusOverviewLineage>;
  readonly activeRecord: ActiveRecordEditor | null;
  readonly move: (item: StatusOverviewItem) => void;
  readonly editItemText: (item: StatusOverviewItem, text: string) => void;
  readonly deleteUnitRecord: (kind: "risk" | "decision", stableId: string) => void;
  readonly latestUndo: LatestOverviewUndo | null;
  readonly guided: GuidedWeeklyFlowHandle;
  readonly health: ReturnType<typeof projectReportHealthPulse>;
  readonly verdict: OverviewVerdictState;
  readonly saveStatus: string | undefined;
  readonly readiness: LeadSubmitReadiness;
  readonly onReasonDraft: (id: string, issue: OverviewReasonIssue | null) => void;
  readonly openWork: OpenWorkRegisterQuery;
  readonly openWorkBlocker: string | null;
  readonly onActivityFieldsChange:
    ((activityId: string, next: ActivityWeeklyFieldsChange) => void) | undefined;
  readonly onActivityFieldsPendingChange: (activityId: string, pending: boolean) => void;
}

const FALLBACK_AUTOSAVE = {
  state: "idle" as const,
  lastSavedAt: null,
  dirty: false,
  currentPayloadMatchesSavedBaseline: false,
  isInFlight: false,
  forceSave: () => Promise.resolve(),
};
function useOverviewCompletion(editor: ReadyEditor | null, isReadOnly: boolean) {
  return useCompletionPresentation({
    autosave: editor?.view.autosave ?? FALLBACK_AUTOSAVE,
    handleSubmit: editor?.view.writeActions.handleSubmit ?? (() => undefined),
    readiness: editor?.view.submitReadiness ?? FALLBACK_READINESS,
    isSlidesMode: false,
    isReadOnly,
  });
}

function usePendingActivityIds() {
  const [pendingActivityIds, setPendingActivityIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const onActivityFieldsPendingChange = useCallback(
    (activityId: string, pending: boolean): void => {
      setPendingActivityIds((current) => {
        if (current.has(activityId) === pending) return current;
        const next = new Set(current);
        if (pending) next.add(activityId);
        else next.delete(activityId);
        return next;
      });
    },
    [],
  );
  return { pendingActivityIds, onActivityFieldsPendingChange };
}

export function useOverviewController({
  targetReportId,
  output,
  editor,
}: {
  readonly targetReportId: string;
  readonly output: LeadStatusOverviewOutput;
  readonly editor: AvailableEditor;
}): OverviewControllerResult {
  const { pendingActivityIds, onActivityFieldsPendingChange } = usePendingActivityIds();
  const readyEditor = editor.status === "ready" ? editor : null;
  const isReadOnly = readyEditor?.view.viewModel.isReadOnly ?? true;
  const canEdit = readyEditor !== null && !isReadOnly;
  const completion = useOverviewCompletion(readyEditor, isReadOnly);
  const model = projectStatusOverview(output, {
    currentSection: readyEditor?.draft.section,
    currentItemsEditable: canEdit,
  });
  const editing = useOverviewEditing({
    readyEditor,
    model,
    targetReportId,
    output,
    activityPending: pendingActivityIds.size > 0,
  });
  const { plan, record, pendingInput } = editing;
  const readinessSlice = useOverviewReadiness(readyEditor, editing, pendingActivityIds);
  const { undo, verdict } = useOverviewHistory(
    readyEditor,
    editing.dialog.dialog,
    pendingInput || readinessSlice.hasReasonDraft,
    output,
  );
  const openWork = useOpenWorkRegister(
    targetReportId,
    readyEditor?.draft.section.items ?? output.current.section.items,
  );
  const guided = useGuidedWeeklyFlow({
    reportId: targetReportId,
    editor: readyEditor,
    model,
    openWorkItems: openWork.openItems,
    priorOpenStableIds: openWork.priorOpenStableIds,
    pendingInput,
    writeWithUndo: undo.write,
    commitBatch: undo.commit,
  });
  const section = readyEditor?.draft.section ?? output.current.section;
  return {
    readyEditor,
    ownedStageStartsForProduct: canEdit
      ? (productId: string) => ownedStagesForProject(readyEditor.draft.section, productId)
      : undefined,
    canEdit,
    canStartAction: canEdit && !pendingInput,
    completion,
    model,
    lineage: buildStatusOverviewLineage(model.units),
    ...editing,
    activeRecord: recordPanel(readyEditor, editing.dialog, model, undo),
    ...buildReversibleOverviewActions(
      readyEditor,
      pendingInput,
      undo.write,
      editing.dialog.editItemText,
    ),
    latestUndo: undo.latestUndo,
    guided,
    health: projectReportHealthPulse(model.units, section),
    verdict: { ...verdict, onAddRecord: record.open },
    saveStatus: readinessSlice.saveStatus,
    readiness: readinessSlice.readiness,
    onReasonDraft: readinessSlice.onReasonDraft,
    openWork,
    openWorkBlocker: openWorkDisabledReason(canEdit, pendingInput, plan.blockedReason),
    onActivityFieldsChange: buildActivityFieldsChange(readyEditor),
    onActivityFieldsPendingChange,
  };
}

function useOverviewEditing({
  readyEditor,
  model,
  targetReportId,
  output,
  activityPending,
}: {
  readonly readyEditor: ReadyEditor | null;
  readonly model: StatusOverviewModel;
  readonly targetReportId: string;
  readonly output: LeadStatusOverviewOutput;
  readonly activityPending: boolean;
}): OverviewEditingResult {
  const dialog = useOverviewItemEditor(readyEditor, model, targetReportId, output);
  const plan = useOverviewPlanActions(readyEditor, output, model, dialog.dialog !== null);
  const planPresentation = overviewPlanPresentation(plan, model);
  const itemSlot = overviewInlineItemSlot(readyEditor, model, dialog);
  const itemEditor = overviewEditor(readyEditor, dialog);
  const record = useOverviewRecordEditor(
    readyEditor,
    model,
    targetReportId,
    dialog.dialog !== null || plan.dialog !== null || activityPending,
  );
  const recordPresentation = overviewRecordPresentation(readyEditor, model, record);
  const pendingInput =
    record.state !== null || dialog.dialog !== null || plan.dialog !== null || activityPending;
  return {
    dialog,
    plan,
    record,
    planPresentation,
    recordPresentation,
    itemSlot,
    itemEditor,
    pendingInput,
  };
}

function overviewEditor(
  editor: ReadyEditor | null,
  dialog: Parameters<typeof overviewInlineItemSlot>[2] & {
    readonly changeWeek: (week: "current" | "next") => void;
    readonly dismissDetails: () => void;
  },
) {
  return buildOverviewEditor(editor, dialog.recoveryReason ? null : dialog.dialog, {
    onSave: dialog.save,
    onSaveAndAddAnother: dialog.saveAndAddAnother,
    onCancel: dialog.dialog?.detailsOpen ? dialog.dismissDetails : dialog.close,
    onWeekChange: dialog.changeWeek,
    requestCloseRef: dialog.requestCloseRef,
  });
}

function useOverviewHistory(
  readyEditor: ReadyEditor | null,
  dialog: OverviewItemDialogState | null,
  pendingInput: boolean,
  output: LeadStatusOverviewOutput,
) {
  const undo = useOverviewUndo(readyEditor, pendingInput, dialog?.stableId ?? null);
  useEntryUndo(readyEditor, dialog, undo.announce);
  const verdict = useOverviewVerdictActions(readyEditor, output, undo.write, undo.announce);
  return { undo, verdict };
}
