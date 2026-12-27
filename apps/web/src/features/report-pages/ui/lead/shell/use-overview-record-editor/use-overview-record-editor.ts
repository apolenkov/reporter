import { type RefObject, useEffect, useRef } from "react";

import { useAppLocale } from "../../../../../../i18n/provider";
import {
  type DecisionInput,
  type DraftPatch,
  type ItemReplyScope,
  type RiskInput,
  type StatusOverviewModel,
  type StatusOverviewRecordTarget,
  useItemReplyScope,
} from "../../../../../report-sections";
import { useRetainedOverviewState } from "../overview-input-provider/overview-input-provider";
import { canCloseSubmittedRecord } from "../overview-placement-confirmation/overview-record-context";
import {
  createEditOverviewRecordState,
  createOverviewRecordState,
  type OverviewRecordState,
  type SetOverviewRecord,
} from "../overview-record-state/overview-record-state";
import { type UndoTarget, workSignature } from "../overview-record-state/overview-undo";
import type { RetainedRecordCopy } from "../retained-record-copy-form/retained-record-copy";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import { useOverviewFocusReturn } from "../use-open-work-register/use-overview-focus-return";
import { submitRecordInput, useOverviewRecordSubmission } from "./use-overview-record-submission";

function closeRecordInput(editor: ReadyEditor | null, current: OverviewRecordState | null) {
  if (!current?.submission || current.submission.phase === "prepared") return null;
  if (canCloseSubmittedRecord(editor, current)) return null;
  return {
    ...current,
    submission: { ...current.submission, cancelRequested: true },
  };
}

// Stages travel with a copy only inside the same parent.
function carriedStages(state: OverviewRecordState, copy: RetainedRecordCopy) {
  const sameParent =
    copy.sourceParent.kind === state.parent.kind && copy.sourceParent.id === state.parent.id;
  return sameParent ? [...copy.input.stageNames] : state.value.stageNames;
}

function prefillRecordInput(
  state: OverviewRecordState,
  copy: RetainedRecordCopy,
): OverviewRecordState | null {
  const stageNames = carriedStages(state, copy);
  if (state.kind === "risk" && copy.kind === "risk")
    return { ...state, value: { ...copy.input, stageNames } };
  if (state.kind === "decision" && copy.kind === "decision")
    return { ...state, value: { ...copy.input, stageNames } };
  return null;
}

function useRecordOpener({
  editor,
  model,
  state,
  setState,
  blocked,
}: {
  readonly editor: ReadyEditor | null;
  readonly model: StatusOverviewModel;
  readonly state: OverviewRecordState | null;
  readonly setState: SetOverviewRecord;
  readonly blocked: boolean;
}) {
  const rememberFocus = useOverviewFocusReturn(state !== null);
  return (target: StatusOverviewRecordTarget, copy?: RetainedRecordCopy) => {
    if (!editor || state || blocked) return false;
    const empty = createOverviewRecordState(editor, model, target);
    const next = empty && copy ? prefillRecordInput(empty, copy) : empty;
    if (!next) return false;
    rememberFocus(`add-${target.kind}:${target.unitKind}:${target.unitId}`);
    setState(next);
    return true;
  };
}

export interface OverviewRecordEditorResult {
  readonly state: OverviewRecordState | null;
  readonly open: (target: StatusOverviewRecordTarget) => void;
  readonly openEdit: (kind: "risk" | "decision", stableId: string) => void;
  readonly openCopy: (copy: RetainedRecordCopy, target: StatusOverviewRecordTarget) => boolean;
  readonly submit: () => void;
  readonly switchKind: () => void;
  readonly changeRisk: (value: RiskInput) => void;
  readonly changeDecision: (value: DecisionInput) => void;
  readonly close: () => void;
}

interface RecordInputContext {
  readonly editor: ReadyEditor | null;
  readonly model: StatusOverviewModel;
  readonly state: OverviewRecordState | null;
  readonly setState: SetOverviewRecord;
  readonly blocked: boolean;
}

function recordInputActions({ editor, model, state, setState, blocked }: RecordInputContext) {
  return {
    openEdit: (kind: "risk" | "decision", stableId: string) => {
      if (!editor || state || blocked) return;
      const next = createEditOverviewRecordState(editor, model, { kind, stableId });
      if (next) setState(next);
    },
    switchKind: () => {
      switchRecordKind({ editor, model, state, setState });
    },
    changeRisk: (value: RiskInput) => {
      setState((current) => (current?.kind === "risk" ? { ...current, value } : current));
    },
    changeDecision: (value: DecisionInput) => {
      setState((current) => (current?.kind === "decision" ? { ...current, value } : current));
    },
    close: () => {
      setState((current) => closeRecordInput(editor, current));
    },
  };
}

interface UseOverviewRecordEditorOptions {
  readonly reportId: string;
  readonly blocked: boolean;
}

export function useOverviewRecordEditor(
  editor: ReadyEditor | null,
  model: StatusOverviewModel,
  { reportId, blocked }: UseOverviewRecordEditorOptions,
): OverviewRecordEditorResult {
  const locale = useAppLocale();
  const [state, setState] = useRetainedOverviewState("record", reportId);
  const open = useRecordOpener({ editor, model, state, setState, blocked });
  useOverviewRecordSubmission(editor, state, setState);
  return {
    state,
    open: (target: StatusOverviewRecordTarget) => {
      open(target);
    },
    openCopy: (copy: RetainedRecordCopy, target: StatusOverviewRecordTarget) => open(target, copy),
    submit: () => {
      submitRecordInput({ editor, state, setState, locale });
    },
    ...recordInputActions({ editor, model, state, setState, blocked }),
  };
}

function switchRecordKind({
  editor,
  model,
  state,
  setState,
}: {
  editor: ReadyEditor | null;
  model: StatusOverviewModel;
  state: OverviewRecordState | null;
  setState: SetOverviewRecord;
}) {
  if (!state || !editor || state.submission || state.baseline) return;
  const next = createOverviewRecordState(editor, model, {
    kind: state.kind === "risk" ? "decision" : "risk",
    unitId: state.parent.id,
    unitKind: state.parent.kind,
  });
  if (next) transferFields(state, next, setState);
}

function transferFields(
  state: OverviewRecordState,
  next: OverviewRecordState,
  setState: SetOverviewRecord,
) {
  const { text, impact, stageNames } = state.value;
  const common = { text, impact, stageNames };
  if (state.kind === "risk" && next.kind === "decision") {
    const { severity, mitigation } = state.value;
    setState({
      ...next,
      riskFields: { severity, mitigation },
      value: { ...next.value, ...common, deadline: state.decisionDeadline ?? "" },
    });
  } else if (state.kind === "decision" && next.kind === "risk") {
    setState({
      ...next,
      decisionDeadline: state.value.deadline,
      value: { ...next.value, ...common, ...state.riskFields },
    });
  }
}

export type Reverse = (editor: ReadyEditor) =>
  | DraftPatch
  | { kind: "restore-input"; restore: () => void }
  | {
      kind: "restore-outcome";
      recordId: string;
      stableId: string;
      undoEventId: string;
    }
  | null;

export interface RestoreConditions {
  input?: boolean;
  deletion?: boolean;
  restoreWeek?: "current" | "next";
}

export interface ConfirmedUndo extends RestoreConditions {
  target: UndoTarget;
  scope: string;
  signature: string;
  changed: boolean;
  // Marks the offer stale for good; a later undo of it is refused.
  invalidate: () => void;
  reverse: Reverse;
}

interface UndoOfferRefs {
  readonly environment: RefObject<{
    readonly editing: boolean;
    readonly editingId: string | null;
    readonly reply: ItemReplyScope | null;
  }>;
  readonly offers: RefObject<Set<ConfirmedUndo>>;
}

export function useUndoOfferRefs(
  editor: ReadyEditor | null,
  editing: boolean,
  editingId: string | null,
): UndoOfferRefs {
  const reply = useItemReplyScope();
  const environment = useRef({ editing, editingId, reply });
  const offers = useRef(new Set<ConfirmedUndo>());
  useEffect(() => {
    environment.current = { editing, editingId, reply };
    for (const offer of offers.current) {
      if (
        editor?.draft.receiptScope !== offer.scope ||
        workSignature(editor.draft.section, offer.target) !== offer.signature
      )
        offer.invalidate();
    }
  }, [editor, editing, editingId, reply]);
  useEffect(() => {
    const active = offers.current;
    return () => {
      for (const offer of active) offer.invalidate();
      active.clear();
    };
  }, []);
  return { environment, offers };
}
