import type { ReportSectionReadModel, ResolvePlanInput } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import { localizedUiError } from "../../../../../../shared/lib/errors/client-message-error";
import {
  isUnstagedProject,
  type RecordParent,
  type StatusOverviewItem,
  type StatusOverviewModel,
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

export function planProject(
  section: ReportSectionReadModel,
  id: string,
): { id: string; unstaged: boolean; owns: (name: string) => boolean } | null {
  const rows = section.projects.filter((project) => project.projectId === id);
  if (rows.length === 0) return null;
  return {
    id,
    unstaged: isUnstagedProject(rows, id),
    owns: (name: string) =>
      rows.some(({ ownedStages }) => ownedStages.some((stage) => stage.stageName === name)),
  };
}

function initialPlacement(
  raw: SectionItem,
  { draft: { section } }: ReadyEditor,
): Pick<OverviewPlanFields, "parent" | "stageNames"> {
  const project = raw.projectId && planProject(section, raw.projectId);
  if (project) {
    return {
      parent: { kind: "product", id: project.id },
      stageNames: project.unstaged ? [] : [...raw.stageNames],
    };
  }
  const activity = section.activities.find((row) => row.activityId === raw.activityId);
  if (activity) {
    return { parent: { kind: "activity", id: activity.activityId }, stageNames: [] };
  }
  return { parent: { kind: "unresolved" }, stageNames: [...raw.stageNames] };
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
    ...initialPlacement(raw, editor),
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
  return {
    outcome: kind === "replan" || kind === "plan" || kind === "reopen" ? "plan_next" : "continue",
    resultText: text,
    planText: text,
    nextStepText: "",
    reason: "",
    ...initialPlacement(item, editor),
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

function validatedStageNames(
  { parent, stageNames }: OverviewPlanFields,
  section: ReportSectionReadModel,
  t: ErrorTranslator,
) {
  if (parent.kind !== "product") return [];
  const project = planProject(section, parent.id);
  if (!project) throw localizedUiError(t("validation.parentEligible"));
  if (!project.unstaged && stageNames.length === 0)
    throw localizedUiError(t("validation.stageRequired"));
  if (!stageNames.every(project.owns)) throw localizedUiError(t("validation.stageEligible"));
  return stageNames;
}

export function overviewPlanInput(
  { fields, source, editorAtOpen }: Pick<OverviewPlanState, "fields" | "source" | "editorAtOpen">,
  locale: AppLocale = "en",
): Omit<ResolvePlanInput, "reportSectionId" | "version" | "commandId"> {
  const t = createTranslatorFor(locale, "leadErrors");
  const { outcome, parent } = fields;
  if (outcome === null) throw localizedUiError(t("overview.planOutcomeRequired"));
  if (parent.kind === "unresolved") throw localizedUiError(t("overview.parentRequired"));
  const text = outcome === "plan_next" ? fields.planText.trim() : fields.resultText.trim();
  requireOutcomeText(fields, text, t);
  return {
    source,
    outcome,
    parent,
    stageNames: validatedStageNames(fields, editorAtOpen.draft.section, t),
    ...(outcome === "wont_do" ? { reason: fields.reason.trim() } : { text }),
    ...(outcome === "continue" ? { nextStepText: fields.nextStepText.trim() || null } : {}),
  };
}
