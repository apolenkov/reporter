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
  allToThisWeek,
  carryLists,
  unsavedAttempt,
} from "../guided-weekly-state/guided-flow-lists";
import {
  carryResultPatch,
  clearAppliedChoices,
  emptyFlowState,
  type FlowUpdate,
  type ReportFlowState,
  settleStoredCarry,
  unsavedCarryMessage,
} from "../guided-weekly-state/guided-flow-state";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register/open-work-register-model";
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

function markCarried({ reportId, update }: ApplyArgs): (ids: readonly string[]) => void {
  return (ids) => {
    update(reportId, (cur) => ({
      ...clearAppliedChoices(cur, ids),
      sessionCarriedIds: applyKeptIds(cur.sessionCarriedIds, ids, true),
    }));
  };
}

async function writeCarry(
  args: ApplyArgs,
  editor: ReadyEditor,
  placements: ReturnType<typeof pendingPlacements>,
): Promise<CarryApplyResult> {
  const { reportId, active, update, t } = args;
  const earlier = active.unsavedCarry;
  const attempt = unsavedAttempt(placements, editor);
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
      onRecordCarried: markCarried(args),
      t,
      locale: args.locale,
    });
    update(reportId, (cur) => carryResultPatch(cur, result, { attempt, earlier, t }));
    return result;
  } finally {
    args.setCarryBusy(false);
  }
}

async function runCarryApply(args: ApplyArgs): Promise<CarryApplyResult> {
  const { editor, active } = args;
  if (!editor || args.pendingInput || args.carryBusy) return { status: "nothing" };
  const placements = pendingPlacements(args.candidates, active.choices, active.pauseReasons);
  if (placements.length === 0) {
    toast.info(args.t("guided.carryNothing"));
    return { status: "nothing" };
  }
  return writeCarry(args, editor, placements);
}

type CarryChoicesArgs = Omit<ApplyArgs, "carryBusy" | "setCarryBusy" | "t">;

function choiceEdits({ reportId, candidates, update }: CarryChoicesArgs) {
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
    chooseAllThisWeek: () => {
      update(reportId, (cur) => ({
        chosenStep: cur.chosenStep ?? CARRY_STEP,
        choices: allToThisWeek(cur.choices, candidates),
      }));
    },
  };
}

function useCarryChoices(args: CarryChoicesArgs) {
  const t = useTranslations("leadPeriod");
  const [carryBusy, setCarryBusy] = useState(false);
  const { active } = args;
  const { tally, pendingCount } = tallyOf(args.candidates, active.choices);
  const applyDestinations = () => runCarryApply({ ...args, carryBusy, setCarryBusy, t });
  return {
    choices: active.choices,
    pauseReasons: active.pauseReasons,
    pauseReasonsChecked: active.pauseReasonsChecked,
    applyFailureMessage: unsavedCarryMessage(active, args.editor, t) ?? active.carryFailureMessage,
    tally,
    pendingCount,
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
  return (target, lines, rawCount) => {
    runPasteLines({
      editor,
      target,
      lines,
      rawCount,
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
    pasteStatusByKey: active.pasteStatusByKey,
    ...carry,
    markKeptNext: (item) => {
      keepNext(update, reportId, item);
    },
    pasteLines: pasteHandler({ ...args, update, t, locale }),
  };
}
