import { useCallback, useState, useSyncExternalStore } from "react";

import type { AppLocale } from "../../../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import type { LeadSubmitReadiness } from "../../../../../report-sections";
import { autosaveReadinessCopy } from "../../chrome/autosave-state-copy";
import type { OverviewItemDialogState } from "../lead-section-preview-auth/lead-status-overview-item-editor";
import { overviewPendingRecords } from "../overview-input-provider/overview-pending-records";
import { isRecordInputEdited } from "../overview-record-state/overview-record-state";
import type { CompletionPresentation } from "../presentation/use-completion-presentation";
import { useCompletionPresentation } from "../presentation/use-completion-presentation";
import { useSaveStatus } from "../use-overview-verdict-writes/use-save-status";
import type { ReadyEditor } from "./use-overview-controller";

const FALLBACK_READINESS = {
  canOpenConfirmation: false,
  submitPending: false,
  blockingIssues: [],
  pendingReviewCount: 0,
  willAutoPromote: [],
  unsetStatuses: [],
  autosaveState: "idle" as const,
};

const REPORT_DETAILS = "report-details";
const emptySubscription = () => () => undefined;
interface DraftIssue {
  readonly id: string;
  readonly label: string;
  readonly overviewFocus: string;
}

function activityDraftIssues(
  activityIds: ReadonlySet<string>,
  t: AppTranslator<"leadErrors">,
): DraftIssue[] {
  return [...activityIds].map((id) => ({
    id: `unsaved:${id}`,
    label: t("overview.unsavedActivityFields"),
    overviewFocus: `activity:${id}`,
  }));
}

function itemDraftIssue(
  editing: EditingState,
  itemDirty: boolean,
  t: AppTranslator<"leadErrors">,
): DraftIssue | null {
  const item = editing.dialog.dialog;
  if (!item || (!itemDirty && !item.submission)) return null;
  return {
    id: `unsaved:item:${item.stableId ?? "entry"}`,
    label: t("overview.unsavedUpdate", {
      text: item.draftStore.getSnapshot().text || t("overview.emptyText"),
    }),
    overviewFocus:
      item.mode === "create"
        ? `entry:${item.target.unitKind}:${item.target.unitId}:${item.week}`
        : `title:${item.target.focusNextStep ? "next" : item.week}:${item.stableId ?? item.target.recordId}`,
  };
}

function recordDraftIssue(
  editing: EditingState,
  t: AppTranslator<"leadErrors">,
): DraftIssue | null {
  const record = editing.record.state;
  if (!record || !isRecordInputEdited(record)) return null;
  return {
    id: `unsaved:${record.kind}:${record.identity.stableId}`,
    label: t("overview.unsaved", {
      kind: record.kind === "risk" ? t("overview.kindRisk") : t("overview.kindDecision"),
      text: record.value.text,
    }),
    overviewFocus: `${record.parent.kind}:${record.parent.id}`,
  };
}

function overviewDraftIssues(
  editing: EditingState,
  { itemDirty, activityIds }: { itemDirty: boolean; activityIds: ReadonlySet<string> },
  t: AppTranslator<"leadErrors">,
): DraftIssue[] {
  const issues = activityDraftIssues(activityIds, t);
  const item = itemDraftIssue(editing, itemDirty, t);
  if (item) issues.push(item);
  const record = recordDraftIssue(editing, t);
  if (record) issues.push(record);
  if (editing.plan.dialog) {
    issues.push({
      id: "unsaved-plan",
      label: t("overview.planAwaitingConfirmation"),
      overviewFocus: editing.plan.dialog.unitKey ?? REPORT_DETAILS,
    });
  }
  return issues;
}

interface EditingState {
  dialog: { dialog: OverviewItemDialogState | null };
  record: { state: Parameters<typeof isRecordInputEdited>[0] | null };
  plan: {
    dialog: { unitKey?: string | null | undefined } | null;
    pending: boolean;
  };
}
interface ReasonIssue {
  label: string;
  overviewFocus: string;
}
function useReasonIssues() {
  const [issues, setIssues] = useState<ReadonlyMap<string, ReasonIssue>>(() => new Map());
  const onReasonDraft = useCallback((id: string, issue: ReasonIssue | null) => {
    setIssues((previous) => {
      const next = new Map(previous);
      if (issue) next.set(id, issue);
      else next.delete(id);
      return next;
    });
  }, []);
  return { issues, onReasonDraft };
}
interface UnsavedSources {
  readonly reasonIssues: ReadonlyMap<string, ReasonIssue>;
  readonly locale: AppLocale;
  readonly t: AppTranslator<"leadErrors">;
}

// Adds what the forms do not hold: reason drafts, queued records and the section.
function appendUnsavedRows(
  unsaved: DraftIssue[],
  readyEditor: ReadyEditor | null,
  { reasonIssues, locale, t }: UnsavedSources,
): void {
  for (const [id, issue] of reasonIssues) unsaved.push({ id, ...issue });
  for (const row of overviewPendingRecords(readyEditor, locale))
    if (!unsaved.some((issue) => issue.id === row.id)) unsaved.push(row);
  appendSectionRow(unsaved, readyEditor, t);
}

// The section itself counts only when no form row explains the pending write.
function appendSectionRow(
  unsaved: DraftIssue[],
  readyEditor: ReadyEditor | null,
  t: AppTranslator<"leadErrors">,
): void {
  if (
    unsaved.length === 0 &&
    (readyEditor?.draft.autosave.dirty || readyEditor?.draft.autosave.isInFlight)
  )
    unsaved.push({
      id: "unsaved-section",
      label: t("overview.sectionChangesPending"),
      overviewFocus: REPORT_DETAILS,
    });
}

function readinessWith(
  readyEditor: ReadyEditor | null,
  unsaved: readonly DraftIssue[],
  locale: AppLocale,
): LeadSubmitReadiness {
  if (!readyEditor) return FALLBACK_READINESS;
  const { submitReadiness } = readyEditor.view;
  // A pending write holds confirmation without adding work to the Review list.
  const failed = readyEditor.draft.autosave.state === "error";
  const blockingIssues = failed
    ? [
        { id: "save-error", label: autosaveReadinessCopy("error", true, locale) },
        ...submitReadiness.blockingIssues,
      ]
    : submitReadiness.blockingIssues;
  return {
    ...submitReadiness,
    canOpenConfirmation: submitReadiness.canOpenConfirmation && !failed && unsaved.length === 0,
    blockingIssues,
  };
}

function useDirtyItem(editing: EditingState): boolean {
  const store = editing.dialog.dialog?.draftStore;
  return useSyncExternalStore(
    store?.subscribe ?? emptySubscription,
    () => store?.isDirty() ?? false,
    () => false,
  );
}

export interface OverviewReadinessSlice {
  readiness: LeadSubmitReadiness;
  saveStatus: string | undefined;
  pendingInputReason: string | undefined;
  onReasonDraft: (id: string, issue: ReasonIssue | null) => void;
  hasReasonDraft: boolean;
}

export function useOverviewReadiness(
  readyEditor: ReadyEditor | null,
  editing: EditingState,
  pendingActivityIds: ReadonlySet<string>,
): OverviewReadinessSlice {
  const t = useTranslations("leadErrors");
  const locale = useAppLocale();
  const { issues, onReasonDraft } = useReasonIssues();
  const itemDirty = useDirtyItem(editing);
  const drafts = { itemDirty, activityIds: pendingActivityIds };
  const unsaved = overviewDraftIssues(editing, drafts, t);
  appendUnsavedRows(unsaved, readyEditor, { reasonIssues: issues, locale, t });
  const readiness = readinessWith(readyEditor, unsaved, locale);
  const saveStatus = useSaveStatus(readyEditor, unsaved.length, editing.plan.pending);
  return {
    readiness,
    saveStatus,
    pendingInputReason: unsaved.find((issue) => issue.id.startsWith("unsaved:"))?.label,
    onReasonDraft,
    hasReasonDraft: issues.size > 0,
  };
}

const FALLBACK_AUTOSAVE = {
  state: "idle" as const,
  lastSavedAt: null,
  dirty: false,
  currentPayloadMatchesSavedBaseline: false,
  isInFlight: false,
  forceSave: () => Promise.resolve(),
};

export function useOverviewCompletion(
  editor: ReadyEditor | null,
  isReadOnly: boolean,
): CompletionPresentation {
  return useCompletionPresentation({
    autosave: editor?.view.autosave ?? FALLBACK_AUTOSAVE,
    handleSubmit: editor?.view.writeActions.handleSubmit ?? (() => undefined),
    readiness: editor?.view.submitReadiness ?? FALLBACK_READINESS,
    isSlidesMode: false,
    isReadOnly,
  });
}
