"use client";

import { useState } from "react";

import { useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import type {
  StatusOverviewCreateTarget,
  StatusOverviewItem,
  StatusOverviewModel,
} from "../../../../../report-sections";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register-model";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import {
  type OverviewCommitChange,
  type OverviewUndoWrite,
} from "../use-overview-record-editor/use-overview-undo";
import {
  applyKeptIds,
  applyPasteStatus,
  executeBatchCarry,
  executePasteLines,
} from "./guided-weekly-actions";
import {
  type CarriedSummaryItem,
  type CarryCandidate,
  collectCarriedItems,
  collectCarryCandidates,
  type GuidedWeeklyStep,
} from "./guided-weekly-model";

export interface GuidedWeeklyFlowHandle {
  readonly reportId: string;
  readonly step: GuidedWeeklyStep;
  readonly setStep: (step: GuidedWeeklyStep) => void;
  readonly candidates: readonly CarryCandidate[];
  readonly carriedItems: readonly CarriedSummaryItem[];
  readonly carryBusy: boolean;
  readonly keptNextStableIds: ReadonlySet<string>;
  readonly pasteStatusByKey: Readonly<Record<string, string>>;
  readonly batchCarry: (
    candidates: readonly CarryCandidate[],
    targetWeek: "current" | "next",
  ) => Promise<readonly string[]>;
  readonly markKeptNext: (item: StatusOverviewItem) => void;
  readonly pasteLines: (
    target: StatusOverviewCreateTarget,
    lines: readonly string[],
    rawCount: number,
  ) => void;
}

interface ReportFlowState {
  readonly reportId: string;
  readonly chosenStep: GuidedWeeklyStep | null;
  readonly keptNextIds: ReadonlySet<string>;
  readonly sessionCarriedIds: ReadonlySet<string>;
  readonly pasteStatusByKey: Readonly<Record<string, string>>;
}

function emptyFlowState(reportId: string): ReportFlowState {
  return {
    reportId,
    chosenStep: null,
    keptNextIds: new Set(),
    sessionCarriedIds: new Set(),
    pasteStatusByKey: {},
  };
}

function useReportFlowState(reportId: string) {
  const [scoped, setScoped] = useState<ReportFlowState>(() => emptyFlowState(reportId));
  if (scoped.reportId !== reportId) setScoped(emptyFlowState(reportId));
  const active = scoped.reportId === reportId ? scoped : emptyFlowState(reportId);
  const update = (
    targetId: string,
    patch: (current: ReportFlowState) => Partial<ReportFlowState>,
  ) => setScoped((prev) => (prev.reportId === targetId ? { ...prev, ...patch(prev) } : prev));
  return { active, update };
}

type FlowUpdate = (
  targetId: string,
  patch: (current: ReportFlowState) => Partial<ReportFlowState>,
) => void;

function keepNext(reportId: string, update: FlowUpdate, item: StatusOverviewItem): void {
  const id = item.stableId ?? item.recordId ?? item.key;
  update(reportId, (cur) => ({
    chosenStep: cur.chosenStep ?? "carry",
    keptNextIds: applyKeptIds(cur.keptNextIds, [id], true),
  }));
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
}

export function useGuidedWeeklyFlow(args: UseGuidedWeeklyFlowArgs): GuidedWeeklyFlowHandle {
  const t = useTranslations("leadPeriod");
  const commonT = useTranslations("common");
  const locale = useAppLocale();
  const { reportId, editor, model, openWorkItems, priorOpenStableIds, pendingInput } = args;
  const { active, update } = useReportFlowState(reportId);
  const [carryBusy, setCarryBusy] = useState(false);

  const { all: candidates, predecessorCount } = collectCarryCandidates(
    model,
    openWorkItems,
    active.keptNextIds,
    locale,
  );
  const carriedItems = collectCarriedItems(model, active.sessionCarriedIds, priorOpenStableIds);
  const step: GuidedWeeklyStep = active.chosenStep ?? (predecessorCount > 0 ? "carry" : "write");
  // Pending input locks the stepper, so a form hidden on another step would trap the Lead.
  if (args.writeFormOpen && step !== "write") update(reportId, () => ({ chosenStep: "write" }));

  const markKeptNext = (item: StatusOverviewItem) => keepNext(reportId, update, item);

  const batchCarry = async (
    selected: readonly CarryCandidate[],
    targetWeek: "current" | "next",
  ): Promise<readonly string[]> => {
    if (!editor || pendingInput || carryBusy || selected.length === 0) return [];
    update(reportId, (cur) => ({ chosenStep: cur.chosenStep ?? "carry" }));
    setCarryBusy(true);
    try {
      return await executeBatchCarry({
        editor,
        selected,
        targetWeek,
        commitBatch: args.commitBatch,
        onKeepNextIds: (ids, keep) =>
          update(reportId, (cur) => ({ keptNextIds: applyKeptIds(cur.keptNextIds, ids, keep) })),
        onRecordCarried: (ids) =>
          update(reportId, (cur) => ({
            sessionCarriedIds: applyKeptIds(cur.sessionCarriedIds, ids, true),
          })),
        t,
        commonT,
      });
    } finally {
      setCarryBusy(false);
    }
  };

  const pasteLines = (
    target: StatusOverviewCreateTarget,
    lines: readonly string[],
    rawCount: number,
  ): void => {
    if (!editor || pendingInput) return;
    executePasteLines({
      editor,
      target,
      lines,
      rawCount,
      writeWithUndo: args.writeWithUndo,
      onStatus: (key, message) =>
        update(reportId, (cur) => ({
          pasteStatusByKey: applyPasteStatus(cur.pasteStatusByKey, key, message),
        })),
      t,
      locale,
    });
  };

  return {
    reportId,
    step,
    setStep: (nextStep) => update(reportId, () => ({ chosenStep: nextStep })),
    candidates,
    carriedItems,
    carryBusy,
    keptNextStableIds: active.keptNextIds,
    pasteStatusByKey: active.pasteStatusByKey,
    batchCarry,
    markKeptNext,
    pasteLines,
  };
}
