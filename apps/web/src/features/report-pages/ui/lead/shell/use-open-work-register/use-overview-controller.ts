import type { LeadStatusOverviewOutput } from "@weeklyreport/shared";
import type { JSX } from "react";

import type { AppLocale } from "../../../../../../i18n/config";
import { useAppLocale } from "../../../../../../i18n/provider";
import {
  type ActiveRecordEditor,
  buildStatusOverviewLineage,
  ownedStagesForProject,
  projectReportHealthPulse,
  projectStatusOverview,
  type StatusOverviewEditorSlot,
  type StatusOverviewItem,
  type StatusOverviewModel,
  type StatusOverviewRecordTarget,
} from "../../../../../report-sections";
import type { GuidedWeeklyStep } from "../guided-weekly-flow/guided-weekly-model";
import type { GuidedWeeklyFlowHandle } from "../guided-weekly-flow/use-guided-weekly-flow";
import type { OverviewItemDialogState } from "../lead-section-preview-auth/lead-status-overview-item-editor";
import { openWorkDisabledReason } from "../lead-status-overview-2/open-work-register/open-work-register-model";
import { rowRemoval } from "../overview-active-record/overview-active-record";
import type { ActivityWeeklyFieldsChange } from "../overview-active-record/overview-activity-fields";
import { buildActivityFieldsChange } from "../overview-active-record/overview-activity-fields";
import {
  overviewEditor,
  overviewInlineItemSlot,
} from "../overview-active-record/overview-inline-item-slot";
import { overviewPlanPresentation } from "../overview-placement-confirmation/overview-plan-presentation";
import { overviewRecordPresentation } from "../overview-placement-confirmation/overview-record-presentation";
import type { CompletionPresentation } from "../presentation/use-completion-presentation";
import { useEntryUndo } from "../retained-record-copy-form/use-entry-undo";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";
import {
  type OverviewRecordEditorResult,
  useOverviewRecordEditor,
} from "../use-overview-record-editor/use-overview-record-editor";
import type { LatestOverviewUndo } from "../use-overview-record-editor/use-overview-undo";
import {
  useOverviewUndo,
  type UseOverviewUndoResult,
} from "../use-overview-record-editor/use-overview-undo";
import {
  type OverviewVerdictActions,
  useOverviewVerdictActions,
} from "../use-overview-record-editor/use-overview-verdict-actions";
import type { OpenWorkRegisterQuery } from "./use-open-work-register";
import {
  buildOverviewActionBindings,
  type OverviewFlowResult,
  useOverviewFlow,
  usePendingActivityIds,
} from "./use-open-work-register";
import { type OverviewItemEditorResult, useOverviewItemEditor } from "./use-overview-item-editor";
import {
  type OverviewPlanActionsResult,
  useOverviewPlanActions,
} from "./use-overview-plan-actions";
import {
  type OverviewReadinessSlice,
  useOverviewCompletion,
  useOverviewReadiness,
} from "./use-overview-readiness";

export type AvailableEditor = LeadFormEditorHandle;
export type ReadyEditor = Extract<AvailableEditor, { status: "ready" }>;

export interface OverviewEditingResult {
  readonly dialog: OverviewItemEditorResult;
  readonly plan: OverviewPlanActionsResult;
  readonly record: OverviewRecordEditorResult;
  readonly planPresentation: ReturnType<typeof overviewPlanPresentation>;
  readonly recordPresentation: ReturnType<typeof overviewRecordPresentation>;
  readonly itemSlot: StatusOverviewEditorSlot | undefined;
  readonly itemEditor: JSX.Element | undefined;
  readonly pendingInput: boolean;
  // True while a form that only the Write step renders is open.
  readonly writeFormOpen: boolean;
}

export interface OverviewControllerResult
  extends OverviewEditingResult, Readonly<OverviewReadinessSlice> {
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
  readonly removeItem: (item: StatusOverviewItem) => (() => void) | undefined;
  readonly deleteUnitRecord: (kind: "risk" | "decision", stableId: string) => void;
  readonly latestUndo: LatestOverviewUndo | null;
  readonly guided: GuidedWeeklyFlowHandle;
  readonly health: ReturnType<typeof projectReportHealthPulse>;
  readonly verdict: OverviewVerdictActions & {
    readonly onAddRecord: (target: StatusOverviewRecordTarget) => void;
  };
  readonly openWork: OpenWorkRegisterQuery;
  readonly openWorkBlocker: string | null;
  readonly onActivityFieldsChange:
    ((activityId: string, next: ActivityWeeklyFieldsChange) => void) | undefined;
  readonly onActivityFieldsPendingChange: (activityId: string, pending: boolean) => void;
}

function editorAccess(editor: AvailableEditor) {
  const readyEditor = editor.status === "ready" ? editor : null;
  const isReadOnly = readyEditor?.view.viewModel.isReadOnly ?? true;
  return { readyEditor, isReadOnly, canEdit: readyEditor !== null && !isReadOnly };
}

interface OverviewControllerInput {
  readonly targetReportId: string;
  readonly output: LeadStatusOverviewOutput;
  readonly editor: AvailableEditor;
  readonly initialStep?: GuidedWeeklyStep | undefined;
}

interface OverviewModelView {
  readonly locale: AppLocale;
  readonly pendingActivityIds: ReadonlySet<string>;
  readonly onActivityFieldsPendingChange: (activityId: string, pending: boolean) => void;
  readonly readyEditor: ReadyEditor | null;
  readonly isReadOnly: boolean;
  readonly canEdit: boolean;
  readonly ownSection: ReadyEditor["draft"]["section"];
  readonly completion: CompletionPresentation;
  readonly model: StatusOverviewModel;
}

function useOverviewModel({ output, editor }: OverviewControllerInput): OverviewModelView {
  const locale = useAppLocale();
  const { pendingActivityIds, onActivityFieldsPendingChange } = usePendingActivityIds();
  const access = editorAccess(editor);
  const { readyEditor, isReadOnly, canEdit } = access;
  const ownSection = readyEditor?.draft.section ?? output.current.section;
  const completion = useOverviewCompletion(readyEditor, isReadOnly);
  const model = projectStatusOverview(output, {
    currentSection: readyEditor?.draft.section,
    currentItemsEditable: canEdit,
    locale,
  });
  return {
    locale,
    pendingActivityIds,
    onActivityFieldsPendingChange,
    ...access,
    ownSection,
    completion,
    model,
  };
}

interface OverviewControllerParts {
  readonly view: OverviewModelView;
  readonly editing: OverviewEditingResult;
  readonly readinessSlice: OverviewReadinessSlice;
  readonly history: OverviewHistory;
  readonly flow: OverviewFlowResult;
}

// What the screen derives from the model and the editor's access.
function controllerViewFields({ view, editing }: OverviewControllerParts) {
  const { readyEditor, canEdit, model, locale } = view;
  const { plan, pendingInput } = editing;
  return {
    readyEditor,
    ownedStageStartsForProduct:
      canEdit && readyEditor
        ? (productId: string) => ownedStagesForProject(readyEditor.draft.section, productId)
        : undefined,
    canEdit,
    canStartAction: canEdit && !pendingInput,
    completion: view.completion,
    model,
    lineage: buildStatusOverviewLineage(model.units),
    health: projectReportHealthPulse(model.units, view.ownSection),
    openWorkBlocker: openWorkDisabledReason(canEdit, pendingInput, {
      outcomeBlockedReason: plan.blockedReason,
      locale,
    }),
    onActivityFieldsChange: buildActivityFieldsChange(readyEditor),
    onActivityFieldsPendingChange: view.onActivityFieldsPendingChange,
  };
}

function controllerResult(parts: OverviewControllerParts): OverviewControllerResult {
  const { view, editing, readinessSlice, history, flow } = parts;
  const { undo, verdict } = history;
  const bindings = buildOverviewActionBindings({
    readyEditor: view.readyEditor,
    dialog: editing.dialog,
    model: view.model,
    undo,
    pendingInput: editing.pendingInput,
    locale: view.locale,
  });
  return {
    ...controllerViewFields(parts),
    ...editing,
    pendingInput: editing.pendingInput || readinessSlice.hasReasonDraft,
    activeRecord: bindings.activeRecord && {
      ...bindings.activeRecord,
      fields: overviewEditor(view.readyEditor, editing.dialog, bindings.activeRecord.discard),
      collapse: () => editing.dialog.requestCloseRef.current?.(),
    },
    removeItem: (item) =>
      rowRemoval({ editor: view.readyEditor, model: view.model, undo, locale: view.locale }, item),
    ...bindings.reversible,
    latestUndo: undo.latestUndo,
    guided: flow.guided,
    verdict: { ...verdict, onAddRecord: editing.record.open },
    ...readinessSlice,
    openWork: flow.openWork,
  };
}

export function useOverviewController(input: OverviewControllerInput): OverviewControllerResult {
  const { targetReportId, output, initialStep } = input;
  const view = useOverviewModel(input);
  const { readyEditor, model, pendingActivityIds } = view;
  const editing = useOverviewEditing({
    readyEditor,
    model,
    targetReportId,
    output,
    activityPending: pendingActivityIds.size > 0,
  });
  const readinessSlice = useOverviewReadiness(readyEditor, editing, pendingActivityIds);
  const history = useOverviewHistory(readyEditor, {
    dialog: editing.dialog.dialog,
    pendingInput: editing.pendingInput || readinessSlice.hasReasonDraft,
    output,
  });
  const flow = useOverviewFlow({
    targetReportId,
    readyEditor,
    model,
    output,
    editing,
    undo: history.undo,
    onVerdict: history.verdict.onVerdict,
    initialStep,
  });
  return controllerResult({ view, editing, readinessSlice, history, flow });
}

interface OverviewEditingInput {
  readonly readyEditor: ReadyEditor | null;
  readonly model: StatusOverviewModel;
  readonly targetReportId: string;
  readonly output: LeadStatusOverviewOutput;
  readonly activityPending: boolean;
}

// The three input forms of the screen; an open one blocks the record form.
function useOverviewForms(input: OverviewEditingInput) {
  const { readyEditor, model, targetReportId, output, activityPending } = input;
  const dialog = useOverviewItemEditor(readyEditor, model, { reportId: targetReportId, output });
  const plan = useOverviewPlanActions(readyEditor, output, {
    model,
    otherInputOpen: dialog.dialog !== null,
  });
  const record = useOverviewRecordEditor(readyEditor, model, {
    reportId: targetReportId,
    blocked: dialog.dialog !== null || plan.dialog !== null || activityPending,
  });
  return { dialog, plan, record };
}

function useOverviewEditing(input: OverviewEditingInput): OverviewEditingResult {
  const { readyEditor, model, activityPending } = input;
  const locale = useAppLocale();
  const { dialog, plan, record } = useOverviewForms(input);
  const planPresentation = overviewPlanPresentation(plan, model);
  const itemSlot = overviewInlineItemSlot(readyEditor, model, dialog);
  const recordPresentation = overviewRecordPresentation(readyEditor, model, { record, locale });
  const pendingInput =
    record.state !== null || dialog.dialog !== null || plan.dialog !== null || activityPending;
  return {
    dialog,
    plan,
    record,
    planPresentation,
    recordPresentation,
    itemSlot,
    itemEditor: overviewEditor(readyEditor, dialog),
    pendingInput,
    writeFormOpen: [itemSlot, planPresentation.slot, recordPresentation.slot].some(Boolean),
  };
}

interface OverviewHistory {
  readonly undo: UseOverviewUndoResult;
  readonly verdict: OverviewVerdictActions;
}

function useOverviewHistory(
  readyEditor: ReadyEditor | null,
  {
    dialog,
    pendingInput,
    output,
  }: {
    readonly dialog: OverviewItemDialogState | null;
    readonly pendingInput: boolean;
    readonly output: LeadStatusOverviewOutput;
  },
): OverviewHistory {
  const undo = useOverviewUndo(readyEditor, pendingInput, dialog?.stableId ?? null);
  useEntryUndo(readyEditor, dialog, undo.announce);
  const verdict = useOverviewVerdictActions(readyEditor, output, {
    guardedWrite: undo.write,
    announce: undo.announce,
  });
  return { undo, verdict };
}
