"use client";

import { useState } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { useHydratedClient } from "../../../../../../shared/hooks/browser/use-hydrated-client";
import { usePhone } from "../../../../../../shared/hooks/viewport/use-phone";
import { shortItemLabel } from "../../../../../../shared/lib/format/short-label";
import type {
  PasteStatus,
  StatusOverviewCreateTarget,
  StatusOverviewModel,
  VerdictHandler,
} from "../../../../../report-sections";
import {
  awaitsFirstVisit,
  carryLists,
  markableRows,
  markedRows,
} from "../guided-weekly-state/guided-flow-lists";
import {
  emptyFlowState,
  type FlowUpdate,
  releaseConfirmed,
  type ReportFlowState,
  withIds,
} from "../guided-weekly-state/guided-flow-state";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register/open-work-register-model";
import { applyPasteStatus, runPasteLines } from "../overview-week-actions/guided-weekly-paste";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import type { OverviewUndoWrite } from "../use-overview-record-editor/use-overview-undo";
import { type CarryAnswers, useCarryAnswers } from "./carry-batch/use-carry-answers";
import type { CarriedSummaryItem, CarryCandidate, GuidedWeeklyStep } from "./guided-weekly-model";

const CARRY_STEP: GuidedWeeklyStep = "carry";

export interface GuidedWeeklyFlowHandle extends CarryAnswers {
  readonly reportId: string;
  readonly step: GuidedWeeklyStep;
  readonly setStep: (step: GuidedWeeklyStep) => void;
  readonly candidates: readonly CarryCandidate[];
  readonly carriedItems: readonly CarriedSummaryItem[];
  readonly pendingCarryCount: number;
  readonly keptNextStableIds: ReadonlySet<string>;
  readonly pasteStatusByKey: Readonly<Record<string, PasteStatus>>;
  readonly answerFailureMessage: string | null;
  readonly selectedIds: ReadonlySet<string>;
  readonly markedIds: readonly string[];
  readonly allMarkableSelected: boolean;
  readonly toggleSelected: (stableId: string) => void;
  readonly selectAllRows: (mark: boolean) => void;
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
    scoped.reportId === reportId ? releaseConfirmed(scoped, editor) : emptyFlowState(reportId);
  if (active !== scoped) setScoped(active);
  const update: FlowUpdate = (targetId, patch) => {
    setScoped((prev) => (prev.reportId === targetId ? { ...prev, ...patch(prev) } : prev));
  };
  return { active, update };
}

interface SelectionArgs extends ReportFlow {
  readonly reportId: string;
  readonly candidates: readonly CarryCandidate[];
}

// The mark boxes of the rows and the one box that marks them all.
function selectionOf({ reportId, candidates, active, update }: SelectionArgs) {
  const markable = markableRows(candidates).map(({ stableId }) => stableId);
  return {
    selectedIds: active.selectedIds,
    markedIds: markedRows(candidates, active).map(({ stableId }) => stableId),
    allMarkableSelected:
      markable.length > 0 && markable.every((stableId) => active.selectedIds.has(stableId)),
    toggleSelected: (stableId: string) => {
      update(reportId, (cur) => ({
        selectedIds: withIds(cur.selectedIds, [stableId], !cur.selectedIds.has(stableId)),
      }));
    },
    selectAllRows: (mark: boolean) => {
      update(reportId, (cur) => ({ selectedIds: withIds(cur.selectedIds, markable, mark) }));
    },
  };
}

// The refusal is named while its work is still in the list: a repeated save may store it.
function stoppedMessage(
  { stoppedBatch, differentAnswer }: ReportFlowState,
  candidates: readonly CarryCandidate[],
  t: AppTranslator<"guided">,
): string | null {
  const warning = differentAnswer
    ? t("carry.differentAnswer", { text: shortItemLabel(differentAnswer) })
    : null;
  if (!stoppedBatch || !candidates.some(({ stableId }) => stableId === stoppedBatch.stableId))
    return warning;
  const failure = t("carry.stopped", {
    text: shortItemLabel(stoppedBatch.text),
    reason: stoppedBatch.reason,
  });
  return warning ? `${failure} ${warning}` : failure;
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
  readonly onVerdict: VerdictHandler;
  /** Start of the immediately preceding week. */
  readonly lastWeekStart?: number | undefined;
  readonly initialStep?: GuidedWeeklyStep | undefined;
  readonly phone: boolean;
  /** Before it the width of the screen is unknown, so no step may be remembered. */
  readonly hydrated: boolean;
}

// A phone opens on this week's field; the tab of the last week carries the count.
function firstStep(phone: boolean, candidates: readonly CarryCandidate[]): GuidedWeeklyStep {
  return !phone && candidates.some(awaitsFirstVisit) ? CARRY_STEP : "write";
}

// Picks the step to show and stores the pick when the screen must not move on its own.
function settleStep(
  args: UseGuidedWeeklyFlowArgs,
  { active, update }: ReportFlow,
  candidates: readonly CarryCandidate[],
): GuidedWeeklyStep {
  const { reportId, editor } = args;
  const step: GuidedWeeklyStep =
    active.chosenStep ?? args.initialStep ?? firstStep(args.phone, candidates);
  // The list picks the first step once: an answer, an undo or a refresh must not move the Lead.
  if (
    args.hydrated &&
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

export function useGuidedWeeklyFlow(
  input: Omit<UseGuidedWeeklyFlowArgs, "phone" | "hydrated">,
): GuidedWeeklyFlowHandle {
  const args = { ...input, phone: usePhone(), hydrated: useHydratedClient() };
  const t = useTranslations("leadPeriod");
  const tg = useTranslations("guided");
  const locale = useAppLocale();
  const { reportId, editor } = args;
  const flow = useReportFlowState(reportId, editor);
  const { active, update } = flow;
  const lists = carryLists({ ...args, active, locale });
  const { candidates } = lists;
  const step = settleStep(args, flow, candidates);
  const answers = useCarryAnswers({ ...args, candidates, active, update });
  return {
    reportId,
    step,
    setStep: (nextStep) => {
      update(reportId, () => ({ chosenStep: nextStep }));
    },
    ...lists,
    ...selectionOf({ reportId, candidates, active, update }),
    ...answers,
    answerFailureMessage: stoppedMessage(active, candidates, tg),
    keptNextStableIds: active.keptNextIds,
    pasteStatusByKey: visiblePasteStatuses(active, editor),
    pasteLines: pasteHandler({ ...args, update, t, locale }),
  };
}
