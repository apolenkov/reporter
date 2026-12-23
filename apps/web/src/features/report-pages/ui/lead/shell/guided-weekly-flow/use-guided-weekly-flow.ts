"use client";

import { useState } from "react";
import { toast } from "sonner";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import type {
  StatusOverviewCreateTarget,
  StatusOverviewItem,
  StatusOverviewModel,
} from "../../../../../report-sections";
import {
  carryResultPatch,
  clearAppliedChoices,
  emptyFlowState,
  receiptSequence,
  type ReportFlowState,
  settleStoredCarry,
  type UnsavedCarry,
  unsavedCarryMessage,
} from "../guided-weekly-state/guided-flow-state";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register-model";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import type {
  OverviewCommitChange,
  OverviewUndoWrite,
} from "../use-overview-record-editor/use-overview-undo";
import {
  applyKeptIds,
  applyPasteStatus,
  type CarryApplyResult,
  executeCarryApply,
  isAwaitingDecision,
  isImmediatePredecessorAwaiting,
  pendingPlacements,
  runPasteLines,
  tallyOf,
} from "./guided-weekly-actions";
import {
  type CarriedSummaryItem,
  type CarryCandidate,
  type CarryDestination,
  type CarryTally,
  collectCarriedItems,
  collectCarryCandidates,
  type GuidedWeeklyStep,
} from "./guided-weekly-model";

const CARRY_STEP: GuidedWeeklyStep = "carry";

export interface GuidedWeeklyFlowHandle {
  readonly reportId: string;
  readonly step: GuidedWeeklyStep;
  readonly setStep: (step: GuidedWeeklyStep) => void;
  readonly candidates: readonly CarryCandidate[];
  readonly carriedItems: readonly CarriedSummaryItem[];
  readonly pendingCarryCount: number;
  readonly placedCarryCount: number;
  readonly carryBusy: boolean;
  readonly keptNextStableIds: ReadonlySet<string>;
  readonly pasteStatusByKey: Readonly<Record<string, string>>;
  readonly choices: Readonly<Record<string, CarryDestination>>;
  readonly pauseReasons: Readonly<Record<string, string>>;
  readonly pauseReasonsChecked: boolean;
  readonly applyFailureMessage: string | null;
  readonly tally: CarryTally;
  readonly pendingCount: number;
  readonly choose: (stableId: string, destination: CarryDestination) => void;
  readonly setPauseReason: (stableId: string, reason: string) => void;
  readonly chooseAllThisWeek: () => void;
  readonly applyDestinations: () => Promise<CarryApplyResult>;
  readonly markKeptNext: (item: StatusOverviewItem) => void;
  readonly pasteLines: (
    target: StatusOverviewCreateTarget,
    lines: readonly string[],
    rawCount: number,
  ) => void;
}

type FlowUpdate = (
  reportId: string,
  patch: (current: ReportFlowState) => Partial<ReportFlowState>,
) => void;

function useReportFlowState(reportId: string, editor: ReadyEditor | null) {
  const [scoped, setScoped] = useState<ReportFlowState>(() => emptyFlowState(reportId));
  const active =
    scoped.reportId === reportId ? settleStoredCarry(scoped, editor) : emptyFlowState(reportId);
  if (active !== scoped) setScoped(active);
  const update: FlowUpdate = (targetId, patch) =>
    setScoped((prev) => (prev.reportId === targetId ? { ...prev, ...patch(prev) } : prev));
  return { active, update };
}

function keepNext(update: FlowUpdate, reportId: string, item: StatusOverviewItem): void {
  const id = item.stableId ?? item.recordId ?? item.key;
  update(reportId, (cur) => ({
    chosenStep: cur.chosenStep ?? CARRY_STEP,
    keptNextIds: applyKeptIds(cur.keptNextIds, [id], true),
  }));
}

interface ApplyArgs {
  readonly reportId: string;
  readonly editor: ReadyEditor | null;
  readonly candidates: readonly CarryCandidate[];
  readonly active: ReportFlowState;
  readonly pendingInput: boolean;
  readonly carryBusy: boolean;
  readonly setCarryBusy: (busy: boolean) => void;
  readonly update: FlowUpdate;
  readonly commitBatch: (change: OverviewCommitChange) => Promise<boolean>;
  readonly t: AppTranslator<"leadPeriod">;
  readonly locale: "en" | "ru";
}

async function runCarryApply(args: ApplyArgs): Promise<CarryApplyResult> {
  const { reportId, editor, active, pendingInput, carryBusy, update, t } = args;
  if (!editor || pendingInput || carryBusy) return { status: "nothing" };
  const placements = pendingPlacements(args.candidates, active.choices, active.pauseReasons);
  if (placements.length === 0) {
    toast.info(t("guided.carryNothing"));
    return { status: "nothing" };
  }
  const earlier = active.unsavedCarry;
  const attempt: UnsavedCarry = {
    items: placements.map(({ candidate, destination, pauseReason }) => ({
      stableId: candidate.stableId,
      text: candidate.text,
      destination,
      pauseReason: pauseReason?.trim() ?? null,
    })),
    receiptSequence: receiptSequence(editor),
    failed: false,
  };
  update(reportId, () => ({
    unsavedCarry: attempt,
    carryFailureMessage: null,
    pauseReasonsChecked: false,
  }));
  args.setCarryBusy(true);
  try {
    const result = await executeCarryApply({
      editor,
      placements,
      commitBatch: args.commitBatch,
      onRecordCarried: (ids) =>
        update(reportId, (cur) => ({
          ...clearAppliedChoices(cur, ids),
          sessionCarriedIds: applyKeptIds(cur.sessionCarriedIds, ids, true),
        })),
      t,
      locale: args.locale,
    });
    update(reportId, (cur) => carryResultPatch(cur, result, { attempt, earlier }, t));
    return result;
  } finally {
    args.setCarryBusy(false);
  }
}

function useCarryChoices(args: {
  readonly reportId: string;
  readonly editor: ReadyEditor | null;
  readonly candidates: readonly CarryCandidate[];
  readonly active: ReportFlowState;
  readonly update: FlowUpdate;
  readonly pendingInput: boolean;
  readonly commitBatch: (change: OverviewCommitChange) => Promise<boolean>;
  readonly locale: "en" | "ru";
}) {
  const t = useTranslations("leadPeriod");
  const [carryBusy, setCarryBusy] = useState(false);
  const { reportId, candidates, active, update } = args;
  const { tally, pendingCount } = tallyOf(candidates, active.choices);
  const choose = (stableId: string, destination: CarryDestination) =>
    update(reportId, (cur) => ({
      chosenStep: cur.chosenStep ?? CARRY_STEP,
      choices: { ...cur.choices, [stableId]: destination },
    }));
  const setPauseReason = (stableId: string, reason: string) =>
    update(reportId, (cur) => ({
      pauseReasons: { ...cur.pauseReasons, [stableId]: reason },
    }));
  const chooseAllThisWeek = () =>
    update(reportId, (cur) => {
      const nextChoices = { ...cur.choices };
      for (const candidate of candidates) {
        if (
          cur.choices[candidate.stableId] === undefined &&
          candidate.batchEligible &&
          candidate.storedDestination === null &&
          candidate.workflowStatus !== "paused"
        ) {
          nextChoices[candidate.stableId] = "current";
        }
      }
      return { chosenStep: cur.chosenStep ?? CARRY_STEP, choices: nextChoices };
    });
  const applyDestinations = () =>
    runCarryApply({
      reportId,
      editor: args.editor,
      candidates,
      active,
      pendingInput: args.pendingInput,
      carryBusy,
      setCarryBusy,
      update,
      commitBatch: args.commitBatch,
      t,
      locale: args.locale,
    });
  return {
    choices: active.choices,
    pauseReasons: active.pauseReasons,
    pauseReasonsChecked: active.pauseReasonsChecked,
    applyFailureMessage: unsavedCarryMessage(active, args.editor, t) ?? active.carryFailureMessage,
    tally,
    pendingCount,
    carryBusy,
    choose,
    setPauseReason,
    chooseAllThisWeek,
    applyDestinations,
  };
}

interface UseGuidedWeeklyFlowArgs {
  readonly reportId: string;
  readonly editor: ReadyEditor | null;
  readonly model: StatusOverviewModel;
  readonly openWorkItems: readonly OpenWorkRegisterItem[];
  readonly priorOpenStableIds?: ReadonlySet<string> | undefined;
  readonly pendingInput: boolean;
  // An open form that only Step 2 can show.
  readonly writeFormOpen: boolean;
  readonly writeWithUndo: (change: OverviewUndoWrite) => Promise<boolean>;
  readonly commitBatch: (change: OverviewCommitChange) => Promise<boolean>;
  readonly initialStep?: GuidedWeeklyStep | undefined;
}

export function useGuidedWeeklyFlow(args: UseGuidedWeeklyFlowArgs): GuidedWeeklyFlowHandle {
  const t = useTranslations("leadPeriod");
  const locale = useAppLocale();
  const { reportId, editor, model, openWorkItems, priorOpenStableIds, pendingInput } = args;
  const { active, update } = useReportFlowState(reportId, editor);
  const { all: candidates } = collectCarryCandidates(model, openWorkItems, {
    keptNextIds: active.keptNextIds,
    locale,
    sectionItems: editor?.draft.section.items ?? [],
    settledIds: active.sessionCarriedIds,
  });
  // One row per record: a listed or unsaved record is not in the summary yet.
  const notCarriedYet = new Set(
    [...candidates, ...(active.unsavedCarry?.items ?? [])].map(({ stableId }) => stableId),
  );
  const carriedItems = collectCarriedItems(
    model,
    active.sessionCarriedIds,
    priorOpenStableIds,
  ).filter(({ stableId }) => !notCarriedYet.has(stableId));
  const pendingCarryCount = candidates.filter(isAwaitingDecision).length;
  const initialCarryCount = candidates.filter(isImmediatePredecessorAwaiting).length;
  const step: GuidedWeeklyStep =
    active.chosenStep ?? args.initialStep ?? (initialCarryCount > 0 ? CARRY_STEP : "write");
  // The list picks the first step once: an answer, an undo or a refresh must not move the Lead.
  if (
    active.chosenStep === null &&
    !args.initialStep &&
    editor?.view.viewModel.isReadOnly === false
  )
    update(reportId, () => ({ chosenStep: step }));
  // Pending input locks the stepper, so a form hidden on another step would trap the Lead.
  if (args.writeFormOpen && step !== "write") update(reportId, () => ({ chosenStep: "write" }));
  const carry = useCarryChoices({
    reportId,
    editor,
    candidates,
    active,
    update,
    pendingInput,
    commitBatch: args.commitBatch,
    locale,
  });
  return {
    reportId,
    step,
    setStep: (nextStep) => update(reportId, () => ({ chosenStep: nextStep })),
    candidates,
    carriedItems,
    pendingCarryCount,
    placedCarryCount: carriedItems.length + candidates.length - pendingCarryCount,
    keptNextStableIds: active.keptNextIds,
    pasteStatusByKey: active.pasteStatusByKey,
    ...carry,
    markKeptNext: (item) => keepNext(update, reportId, item),
    pasteLines: (target, lines, rawCount) =>
      runPasteLines({
        editor,
        target,
        lines,
        rawCount,
        pendingInput,
        writeWithUndo: args.writeWithUndo,
        onStatus: (key, message) =>
          update(reportId, (cur) => ({
            pasteStatusByKey: applyPasteStatus(cur.pasteStatusByKey, key, message),
          })),
        t,
        locale,
      }),
  };
}
