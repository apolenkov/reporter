import type { ReportSectionReadModel, ResolvePlanInput } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import { localizedUiError } from "../../../../../../shared/lib/errors/client-message-error";
import type {
  RecordParent,
  StatusOverviewItem,
  StatusOverviewModel,
} from "../../../../../report-sections";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register/open-work-register-model";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;
type SectionItem = ReportSectionReadModel["items"][number];
export type PlanOutcome = ResolvePlanInput["outcome"];

export interface OverviewPlanFields {
  readonly outcome: PlanOutcome | null;
  readonly resultText: string;
  readonly planText: string;
  readonly nextStepText: string;
  readonly reason: string;
  readonly parent: RecordParent;
  readonly stageNames: readonly string[];
}

export interface OverviewPlanState {
  readonly generation: string | null;
  readonly mode: "resolve" | "restore";
  readonly item: StatusOverviewItem;
  readonly source: ResolvePlanInput["source"];
  readonly unitKey: string | null;
  readonly editorAtOpen: ReadyEditor;
  readonly fields: OverviewPlanFields;
  // Fields as opened, to tell an edited composer from an untouched one.
  readonly baseline: OverviewPlanFields;
  readonly attempt?:
    | {
        readonly key: string;
        readonly commandId: string;
        readonly owner: symbol;
      }
    | null
    | undefined;
}

function initialParent(raw: SectionItem, editor: ReadyEditor): RecordParent {
  if (
    raw.projectId &&
    editor.draft.section.projects.some((project) => project.projectId === raw.projectId)
  ) {
    return { kind: "product", id: raw.projectId };
  }
  if (
    raw.activityId &&
    editor.draft.section.activities.some((activity) => activity.activityId === raw.activityId)
  ) {
    return { kind: "activity", id: raw.activityId };
  }
  return { kind: "unresolved" };
}

function sourceColumn(
  source: StatusOverviewItem["source"],
): "priorCommitments" | "currentWeek" | "nextWeek" {
  if (source === "previous") return "priorCommitments";
  if (source === "current") return "currentWeek";
  return "nextWeek";
}

function openedPlanFields(
  editor: ReadyEditor,
  raw: SectionItem,
  item: StatusOverviewItem,
): OverviewPlanFields {
  return {
    outcome: null,
    resultText: item.text,
    planText:
      item.source !== "previous" && raw.type === "current" ? (raw.nextStepText ?? "") : item.text,
    nextStepText: item.source === "previous" ? "" : (raw.nextStepText ?? ""),
    reason: "",
    parent: initialParent(raw, editor),
    stageNames: [...raw.stageNames],
  };
}

function planUnitKey(model: StatusOverviewModel, item: StatusOverviewItem): string | null {
  const column = sourceColumn(item.source);
  return (
    model.units.find((unit) =>
      unit.columns[column].items.some((candidate) => candidate.key === item.key),
    )?.key ?? null
  );
}

export function createOverviewPlanState(
  editor: ReadyEditor,
  model: StatusOverviewModel,
  {
    item,
    raw,
    source,
    mode,
  }: {
    readonly item: StatusOverviewItem;
    readonly raw: SectionItem;
    readonly source: ResolvePlanInput["source"];
    readonly mode: "resolve" | "restore";
  },
): OverviewPlanState {
  const fields = openedPlanFields(editor, raw, item);
  return {
    generation: editor.generation,
    mode,
    item,
    source,
    editorAtOpen: editor,
    unitKey: planUnitKey(model, item),
    fields,
    baseline: fields,
    attempt: null,
  };
}

function openWorkOverviewItem(openWork: OpenWorkRegisterItem): StatusOverviewItem {
  const item = openWork.occurrence.item;
  return {
    key: `open-work:${item.stableId}`,
    recordId: item.id,
    source: "previous",
    editTarget: null,
    stableId: item.stableId,
    text: item.text,
    tag: item.tag,
    stageNames: item.stageNames,
    pausedReason: item.pausedReason ?? null,
    resolution: item.resolution ?? null,
    outcomeHistory: item.outcomeHistory ?? [],
    comments: item.comments ?? [],
    canResolve: true,
    canRestore: false,
    workflowStatus: item.workflowStatus,
    continuity: null,
  };
}

function openWorkPlanFields(
  editor: ReadyEditor,
  { occurrence: { item }, action: { kind } }: OpenWorkRegisterItem,
): OverviewPlanFields {
  const nextStep = item.nextStepText?.trim() ?? "";
  const text = nextStep === "" ? item.text : nextStep;
  const parent = initialParent(item, editor);
  return {
    outcome: kind === "replan" || kind === "plan" || kind === "reopen" ? "plan_next" : "continue",
    resultText: text,
    planText: text,
    nextStepText: "",
    reason: "",
    parent,
    stageNames: parent.kind === "activity" ? [] : [...item.stageNames],
  };
}

/** Captures immutable prior lineage before opening the resume/replan composer. */
export function createOpenWorkPlanState(
  editor: ReadyEditor,
  openWork: OpenWorkRegisterItem,
): OverviewPlanState {
  const fields = openWorkPlanFields(editor, openWork);
  return {
    generation: editor.generation,
    mode: "resolve",
    item: openWorkOverviewItem(openWork),
    source: {
      kind: "prior",
      reportId: openWork.occurrence.reportId,
      recordId: openWork.occurrence.item.id,
    },
    unitKey: null,
    editorAtOpen: editor,
    fields,
    baseline: fields,
    attempt: null,
  };
}

export function nextPlanHint(state: OverviewPlanState, locale: AppLocale = "en"): string {
  const t = createTranslatorFor(locale, "leadRecords");
  return state.source.kind === "current" && state.item.source === "current"
    ? t("overview.plan.currentResultStays")
    : t("overview.plan.commitmentNextWeek");
}

/** True when input beyond the outcome choice differs from what the composer opened with. */
export function isPlanInputEdited({
  fields,
  baseline,
}: Pick<OverviewPlanState, "fields" | "baseline">): boolean {
  const input = (value: OverviewPlanFields) => JSON.stringify({ ...value, outcome: null });
  return input(fields) !== input(baseline);
}

function planSourceFields(item: SectionItem): string {
  return JSON.stringify({
    text: item.text,
    type: item.type,
    workflowStatus: item.workflowStatus,
    pausedReason: item.pausedReason ?? null,
    nextStepText: item.nextStepText ?? null,
    projectId: item.projectId ?? null,
    activityId: item.activityId ?? null,
    stageNames: item.stageNames,
    priorityRank: item.priorityRank ?? null,
    resolution: item.resolution ?? null,
    outcomeEventIds: (item.outcomeHistory ?? []).map((event) => event.id),
  });
}

function findPlanSource(
  section: ReportSectionReadModel,
  state: OverviewPlanState,
): SectionItem | undefined {
  return section.items.find((item) =>
    state.item.stableId ? item.stableId === state.item.stableId : item.id === state.source.recordId,
  );
}

function planSourceChanged(editor: ReadyEditor, state: OverviewPlanState): boolean {
  const before = findPlanSource(state.editorAtOpen.draft.section, state);
  const current = findPlanSource(editor.draft.section, state);
  return !before || !current || planSourceFields(before) !== planSourceFields(current);
}

function planDriftKey(editor: ReadyEditor, state: OverviewPlanState, owner: symbol) {
  if (state.source.kind === "prior") return null;
  // The mounted coordinator still owns the exact prepared request for an
  // idempotent retry, even if its successful server state arrived meanwhile.
  if (state.attempt) return state.attempt.owner === owner ? null : "overview.planSaveUnknown";
  return planSourceChanged(editor, state) ? "overview.planChanged" : null;
}

interface OverviewPlanRecoveryReasonOptions {
  readonly owner: symbol;
  readonly locale?: AppLocale | undefined;
}

export function overviewPlanRecoveryReason(
  editor: ReadyEditor | null,
  state: OverviewPlanState | null,
  { owner, locale = "en" }: OverviewPlanRecoveryReasonOptions,
): string | null {
  if (!state) return null;
  const t = createTranslatorFor(locale, "leadErrors");
  if (!editor || editor.view.viewModel.isReadOnly) return t("overview.reportNotEditableBelow");
  if (editor.generation !== state.generation) return t("overview.planContextChanged");
  const drift = planDriftKey(editor, state, owner);
  return drift === null ? null : t(drift);
}

// Shared with the composer actions, which drop this error once the parent
// (and with it the stage set) changes.
export function stageRequiredError(locale: AppLocale = "en"): string {
  return createTranslatorFor(locale, "leadErrors")("validation.stageRequired");
}

type ErrorTranslator = ReturnType<typeof createTranslatorFor<"leadErrors">>;

function requireOutcomeText(
  { outcome, reason }: OverviewPlanFields,
  text: string,
  t: ErrorTranslator,
): void {
  if (outcome !== "wont_do" && !text) throw localizedUiError(t("overview.describeResult"));
  if (outcome === "wont_do" && !reason.trim()) throw localizedUiError(t("overview.explainWontDo"));
}

function validateFields(fields: OverviewPlanFields, locale: AppLocale) {
  const t = createTranslatorFor(locale, "leadErrors");
  if (fields.outcome === null) throw localizedUiError(t("overview.planOutcomeRequired"));
  if (fields.parent.kind === "unresolved") throw localizedUiError(t("overview.parentRequired"));
  const text = fields.outcome === "plan_next" ? fields.planText.trim() : fields.resultText.trim();
  requireOutcomeText(fields, text, t);
  if (fields.parent.kind === "product" && fields.stageNames.length === 0)
    throw localizedUiError(stageRequiredError(locale));
  return { text, outcome: fields.outcome, parent: fields.parent };
}

export function overviewPlanInput(
  state: Pick<OverviewPlanState, "fields" | "source">,
  locale: AppLocale = "en",
): Omit<ResolvePlanInput, "reportSectionId" | "version" | "commandId"> {
  const fields = state.fields;
  const { text, outcome, parent } = validateFields(fields, locale);
  return {
    source: state.source,
    outcome,
    parent,
    stageNames: fields.parent.kind === "activity" ? [] : fields.stageNames,
    ...(fields.outcome === "wont_do" ? { reason: fields.reason.trim() } : { text }),
    ...(fields.outcome === "continue" ? { nextStepText: fields.nextStepText.trim() || null } : {}),
  };
}
