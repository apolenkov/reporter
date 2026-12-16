import type { Dispatch, SetStateAction } from "react";

import type {
  DecisionInput,
  DraftPatch,
  LeadFormGeneration,
  Parent,
  RiskInput,
  StatusOverviewModel,
  StatusOverviewRecordTarget,
} from "../../../../../report-sections";
import {
  leadFormGenerationOf,
  ownedStagesForProject,
  resolveInitialStageNames,
} from "../../../../../report-sections";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";

type CreatedRecord = Extract<DraftPatch, { reportSectionId: string }>["record"];
type Input = RiskInput | DecisionInput;

export interface OverviewRecordSubmission {
  readonly token: string;
  readonly record: CreatedRecord;
  readonly before: CreatedRecord | null;
  readonly input: Input;
  readonly phase:
    "prepared" | "patched" | "saving" | "not-sent" | "restoring" | "unresolved" | "diverged";
  readonly cancelRequested: boolean;
  readonly cancelRetried: boolean;
  readonly discard: {
    readonly token: string;
    readonly armed: boolean;
    readonly notSent?: boolean;
  } | null;
}

interface RecordStateContext {
  readonly parent: Parent;
  readonly identity: { readonly id: string; readonly stableId: string };
  readonly generation: LeadFormGeneration;
  readonly reportSectionId: string;
  readonly receiptScope: string;
  readonly initial: Input;
  readonly baseline: CreatedRecord | null;
  readonly submission: OverviewRecordSubmission | null;
  readonly errors: Readonly<Record<string, string>>;
  readonly message: string | null;
}

export type OverviewRecordState = RecordStateContext &
  (
    | { readonly kind: "risk"; readonly value: RiskInput }
    | { readonly kind: "decision"; readonly value: DecisionInput }
  );

export type SetOverviewRecord = Dispatch<SetStateAction<OverviewRecordState | null>>;

export function updateRecordAttempt(
  setState: SetOverviewRecord,
  token: string,
  update: (
    current: OverviewRecordState,
    active: OverviewRecordSubmission,
  ) => OverviewRecordState | null,
): void {
  setState((current) =>
    current?.submission?.token === token ? update(current, current.submission) : current,
  );
}

export function isRecordInputEdited(state: OverviewRecordState): boolean {
  return state.submission !== null || JSON.stringify(state.value) !== JSON.stringify(state.initial);
}

export function createOverviewRecordState(
  editor: ReadyEditor,
  model: StatusOverviewModel,
  target: StatusOverviewRecordTarget,
): OverviewRecordState | null {
  const generation = leadFormGenerationOf(editor.draft.section);
  if (editor.view.viewModel.isReadOnly || editor.generation !== generation) return null;
  const unit = model.units.find(
    (candidate) =>
      candidate.kind === target.unitKind && candidate.id === target.unitId && !candidate.historical,
  );
  if (!unit) return null;
  const stages =
    target.unitKind === "product" ? ownedStagesForProject(editor.draft.section, target.unitId) : [];
  const common = {
    parent: { kind: unit.kind, id: unit.id, name: unit.name },
    identity: { id: crypto.randomUUID(), stableId: crypto.randomUUID() },
    generation,
    reportSectionId: editor.draft.section.reportSectionId,
    receiptScope: editor.draft.receiptScope,
    baseline: null,
    submission: null,
    errors: {},
    message: null,
  };
  const input = {
    text: "",
    impact: null,
    stageNames: resolveInitialStageNames({
      isCreate: true,
      availableStages: stages,
      rememberedStageName:
        target.unitKind === "product" ? editor.draft.stageMemory.recall(target.unitId) : undefined,
    }),
  };
  if (target.kind === "risk") {
    const value: RiskInput = {
      ...input,
      mitigation: null,
      severity: "at-risk",
    };
    return { ...common, kind: "risk", value, initial: value };
  }
  const value: DecisionInput = { ...input, deadline: "" };
  return { ...common, kind: "decision", value, initial: value };
}

function findEditableParentUnit(
  model: StatusOverviewModel,
  activityId: string | null | undefined,
  productId: string,
) {
  const unitKind = activityId ? "activity" : "product";
  const unitId = activityId ?? productId;
  return model.units.find(
    (candidate) => candidate.kind === unitKind && candidate.id === unitId && !candidate.historical,
  );
}

function buildEditRecordCommon(args: {
  readonly editor: ReadyEditor;
  readonly model: StatusOverviewModel;
  readonly generation: LeadFormGeneration;
  readonly entry: {
    readonly id: string;
    readonly activityId?: string | null | undefined;
    readonly productId: string;
  };
  readonly stableId: string;
}) {
  const { editor, model, generation, entry, stableId } = args;
  const unit = findEditableParentUnit(model, entry.activityId, entry.productId);
  if (!unit) return null;
  return {
    parent: { kind: unit.kind, id: unit.id, name: unit.name },
    identity: { id: entry.id, stableId },
    generation,
    reportSectionId: editor.draft.section.reportSectionId,
    receiptScope: editor.draft.receiptScope,
    submission: null,
    errors: {},
    message: null,
  };
}

function nullableTrimmed(text: string): string | null {
  return text.trim() ? text : null;
}

function editRiskRecord(
  editor: ReadyEditor,
  model: StatusOverviewModel,
  generation: LeadFormGeneration,
  stableId: string,
): OverviewRecordState | null {
  const entry = editor.view.viewModel.risks.find((r) => r.stableId === stableId && !r.foreign);
  if (!entry) return null;
  const common = buildEditRecordCommon({ editor, model, generation, entry, stableId });
  if (!common) return null;
  const value: RiskInput = {
    text: entry.text,
    impact: nullableTrimmed(entry.impact),
    mitigation: nullableTrimmed(entry.mitigation),
    severity: entry.severity,
    stageNames: entry.stageNames,
  };
  return { ...common, baseline: { kind: "risk", entry }, kind: "risk", value, initial: value };
}

function editDecisionRecord(
  editor: ReadyEditor,
  model: StatusOverviewModel,
  generation: LeadFormGeneration,
  stableId: string,
): OverviewRecordState | null {
  const entry = editor.view.viewModel.decisions.find((d) => d.stableId === stableId && !d.foreign);
  if (!entry) return null;
  const common = buildEditRecordCommon({ editor, model, generation, entry, stableId });
  if (!common) return null;
  const value: DecisionInput = {
    text: entry.text,
    impact: nullableTrimmed(entry.impact),
    deadline: entry.deadline ?? "",
    stageNames: entry.stageNames,
  };
  return {
    ...common,
    baseline: { kind: "decision", entry },
    kind: "decision",
    value,
    initial: value,
  };
}

export function createEditOverviewRecordState(
  editor: ReadyEditor,
  model: StatusOverviewModel,
  kind: "risk" | "decision",
  stableId: string,
): OverviewRecordState | null {
  const generation = leadFormGenerationOf(editor.draft.section);
  if (editor.view.viewModel.isReadOnly || editor.generation !== generation) return null;
  return kind === "risk"
    ? editRiskRecord(editor, model, generation, stableId)
    : editDecisionRecord(editor, model, generation, stableId);
}
