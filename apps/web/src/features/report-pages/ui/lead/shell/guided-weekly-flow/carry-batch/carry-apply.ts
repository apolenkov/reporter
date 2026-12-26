"use client";

import { toast } from "sonner";

import type { AppTranslator } from "../../../../../../../i18n/provider";
import { unsavedAttempt } from "../../guided-weekly-state/guided-flow-lists";
import {
  carryResultPatch,
  clearAppliedChoices,
  type FlowUpdate,
  type ReportFlowState,
} from "../../guided-weekly-state/guided-flow-state";
import type { ReadyEditor } from "../../use-open-work-register/use-overview-controller";
import type { OverviewCommitChange } from "../../use-overview-record-editor/use-overview-undo";
import {
  applyKeptIds,
  type CarryApplyResult,
  executeCarryApply,
  pendingPlacements,
} from "../guided-weekly-actions";
import type { CarryCandidate } from "../guided-weekly-model";

export interface CarryApplyArgs {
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

function markCarried({ reportId, update }: CarryApplyArgs): (ids: readonly string[]) => void {
  return (ids) => {
    update(reportId, (cur) => ({
      ...clearAppliedChoices(cur, ids),
      sessionCarriedIds: applyKeptIds(cur.sessionCarriedIds, ids, true),
    }));
  };
}

async function writeCarry(
  args: CarryApplyArgs,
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

// One apply, one draft save, one Undo for every pending destination choice.
export async function runCarryApply(args: CarryApplyArgs): Promise<CarryApplyResult> {
  const { editor, active } = args;
  if (!editor || args.pendingInput || args.carryBusy) return { status: "nothing" };
  const placements = pendingPlacements(args.candidates, active.choices, active.pauseReasons);
  if (placements.length === 0) {
    toast.info(args.t("guided.carryNothing"));
    return { status: "nothing" };
  }
  return writeCarry(args, editor, placements);
}
