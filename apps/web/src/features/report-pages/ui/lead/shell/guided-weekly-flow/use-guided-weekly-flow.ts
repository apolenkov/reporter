"use client";

import { useState } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import type {
  PasteStatus,
  StatusOverviewCreateTarget,
  StatusOverviewItem,
  StatusOverviewModel,
} from "../../../../../report-sections";
import {
  carryLists,
  choicesForMarked,
  markableStableIds,
  markedRows,
} from "../guided-weekly-state/guided-flow-lists";
import {
  emptyFlowState,
  type FlowUpdate,
  type ReportFlowState,
  settleStoredCarry,
  unsavedCarryMessage,
} from "../guided-weekly-state/guided-flow-state";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register/open-work-register-model";
import { applyPasteStatus, runPasteLines } from "../overview-week-actions/guided-weekly-paste";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import type {
  OverviewCommitChange,
  OverviewUndoWrite,
} from "../use-overview-record-editor/use-overview-undo";
import { type CarryApplyArgs, runCarryApply } from "./carry-batch/carry-apply";
import {
  applyKeptIds,
  type CarryApplyResult,
  isImmediatePredecessorAwaiting,
  tallyOf,
} from "./guided-weekly-actions";
import {
  type CarriedSummaryItem,
  type CarryCandidate,
  type CarryDestination,
  type CarryTally,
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
  readonly pasteStatusByKey: Readonly<Record<string, PasteStatus>>;
  readonly choices: Readonly<Record<string, CarryDestination>>;
  readonly pauseReasons: Readonly<Record<string, string>>;
  readonly pauseReasonsChecked: boolean;
  readonly applyFailureMessage: string | null;
  readonly tally: CarryTally;
  readonly pendingCount: number;
  readonly selectedIds: ReadonlySet<string>;
  readonly selectionCount: number;
  readonly allMarkableSelected: boolean;
  readonly choose: (stableId: string, destination: CarryDestination) => void;
  readonly setPauseReason: (stableId: string, reason: string) => void;
  readonly toggleSelected: (stableId: string) => void;
  readonly selectAllRows: (mark: boolean) => void;
  readonly chooseForSelected: (destination: CarryDestination) => void;
  readonly applyDestinations: () => Promise<CarryApplyResult>;
  readonly markKeptNext: (item: StatusOverviewItem) => void;
  readonly pasteLines: (
    target: StatusOverviewCreateTarget,
    lines: readonly string[],
    options: { readonly rawCount: number; readonly prepared: (ids: readonly string[]) => void },
  ) => Promise<boolean>;
}

interface ReportFlow {
  readonly active: ReportFlowState;
  readonly update: FlowUpdate;
}

function useReportFlowState(reportId: string, editor: ReadyEditor | null): ReportFlow {
  const [scoped, setScoped] = useState<ReportFlowState>(() => emptyFlowState(reportId));
  const active =
    scoped.reportId === reportId ? settleStoredCarry(scoped, editor) : emptyFlowState(reportId);
  if (active !== scoped) setScoped(active);
  const update: FlowUpdate = (targetId, patch) => {
    setScoped((prev) => (prev.reportId === targetId ? { ...prev, ...patch(prev) } : prev));
  };
  return { active, update };
}

function keepNext(update: FlowUpdate, reportId: string, item: StatusOverviewItem): void {
  const id = item.stableId ?? item.recordId ?? item.key;
  update(reportId, (cur) => ({
    chosenStep: cur.chosenStep ?? CARRY_STEP,
    keptNextIds: applyKeptIds(cur.keptNextIds, [id], true),
  }));
}

type CarryChoicesArgs = Omit<CarryApplyArgs, "carryBusy" | "setCarryBusy" | "t">;

// The mark boxes and the one decision that answers every marked row at once.
function selectionEdits({ reportId, candidates, update }: CarryChoicesArgs) {
  return {
    // One marked row asks for the shared decision together with the others.
    toggleSelected: (stableId: string) => {
      update(reportId, (cur) => ({
        chosenStep: cur.chosenStep ?? CARRY_STEP,
        selectedIds: applyKeptIds(cur.selectedIds, [stableId], !cur.selectedIds.has(stableId)),
      }));
    },
    selectAllRows: (mark: boolean) => {
      update(reportId, (cur) => ({
        chosenStep: cur.chosenStep ?? CARRY_STEP,
        selectedIds: applyKeptIds(cur.selectedIds, markableStableIds(candidates), mark),
      }));
    },
    // One decision for every marked row; Apply then writes them as one undoable batch.
    chooseForSelected: (destination: CarryDestination) => {
      update(reportId, (cur) => ({
        chosenStep: cur.chosenStep ?? CARRY_STEP,
        choices: choicesForMarked(
          cur.choices,
          markedRows(candidates, cur.selectedIds),
          destination,
        ),
      }));
    },
  };
}

function choiceEdits(args: CarryChoicesArgs) {
  const { reportId, update } = args;
  return {
    choose: (stableId: string, destination: CarryDestination) => {
      update(reportId, (cur) => ({
        chosenStep: cur.chosenStep ?? CARRY_STEP,
        choices: { ...cur.choices, [stableId]: destination },
      }));
    },
    setPauseReason: (stableId: string, reason: string) => {
      update(reportId, (cur) => ({
        pauseReasons: { ...cur.pauseReasons, [stableId]: reason },
      }));
    },
    ...selectionEdits(args),
  };
}

function useCarryChoices(args: CarryChoicesArgs) {
  const t = useTranslations("leadPeriod");
  const [carryBusy, setCarryBusy] = useState(false);
  const { active } = args;
  const { tally, pendingCount } = tallyOf(args.candidates, active.choices);
  // The marked rows the action bar counts: only rows a decision can still move.
  const selectionCount = markedRows(args.candidates, active.selectedIds).length;
  const markable = markableStableIds(args.candidates);
  const allMarkableSelected =
    markable.length > 0 && markable.every((stableId) => active.selectedIds.has(stableId));
  const applyDestinations = () => runCarryApply({ ...args, carryBusy, setCarryBusy, t });
  return {
    choices: active.choices,
    pauseReasons: active.pauseReasons,
    pauseReasonsChecked: active.pauseReasonsChecked,
    applyFailureMessage: unsavedCarryMessage(active, args.editor, t) ?? active.carryFailureMessage,
    tally,
    pendingCount,
    selectedIds: active.selectedIds,
    selectionCount,
    allMarkableSelected,
    carryBusy,
    ...choiceEdits(args),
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

// Picks the step to show and stores the pick when the screen must not move on its own.
function settleStep(
  args: UseGuidedWeeklyFlowArgs,
  { active, update }: ReportFlow,
  candidates: readonly CarryCandidate[],
): GuidedWeeklyStep {
  const { reportId, editor } = args;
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
  return step;
}

interface PasteHandlerArgs extends UseGuidedWeeklyFlowArgs {
  readonly update: FlowUpdate;
  readonly t: AppTranslator<"leadPeriod">;
  readonly locale: "en" | "ru";
}

function pasteHandler(args: PasteHandlerArgs): GuidedWeeklyFlowHandle["pasteLines"] {
  const { reportId, editor, pendingInput, update, t, locale } = args;
  return (target, lines, { rawCount, prepared }) => {
    return runPasteLines({
      editor,
      target,
      lines,
      rawCount,
      prepared,
      model: args.model,
      pendingInput,
      writeWithUndo: args.writeWithUndo,
      onStatus: (key, message) => {
        update(reportId, (cur) => ({
          pasteStatusByKey: applyPasteStatus(cur.pasteStatusByKey, key, message),
        }));
      },
      t,
      locale,
    });
  };
}

function visiblePasteStatuses(active: ReportFlowState, editor: ReadyEditor | null) {
  return Object.fromEntries(
    Object.entries(active.pasteStatusByKey).filter(
      ([, status]) => typeof status === "string" || status.valid(editor),
    ),
  );
}

export function useGuidedWeeklyFlow(args: UseGuidedWeeklyFlowArgs): GuidedWeeklyFlowHandle {
  const t = useTranslations("leadPeriod");
  const locale = useAppLocale();
  const { reportId, editor, priorOpenStableIds } = args;
  const flow = useReportFlowState(reportId, editor);
  const { active, update } = flow;
  const lists = carryLists({ ...args, priorOpenStableIds, active, locale });
  const { candidates, carriedItems, pendingCarryCount } = lists;
  const step = settleStep(args, flow, candidates);
  const carry = useCarryChoices({ ...args, candidates, active, update, locale });
  return {
    reportId,
    step,
    setStep: (nextStep) => {
      update(reportId, () => ({ chosenStep: nextStep }));
    },
    ...lists,
    placedCarryCount: carriedItems.length + candidates.length - pendingCarryCount,
    keptNextStableIds: active.keptNextIds,
    pasteStatusByKey: visiblePasteStatuses(active, editor),
    ...carry,
    markKeptNext: (item) => {
      keepNext(update, reportId, item);
    },
    pasteLines: pasteHandler({ ...args, update, t, locale }),
  };
}
