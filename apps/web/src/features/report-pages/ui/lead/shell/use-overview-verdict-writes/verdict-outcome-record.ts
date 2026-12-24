import type { ReportSectionReadModel } from "@weeklyreport/shared";

import type { PlanVerdict, planVerdictWrite } from "../../../../../report-sections";
import { workSignature } from "../overview-record-state/overview-undo";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import type { OverviewUndoWrite, UndoOffer } from "../use-overview-record-editor/use-overview-undo";

type SectionItem = ReportSectionReadModel["items"][number];
type ResolveWrite = Extract<ReturnType<typeof planVerdictWrite>, { kind: "resolve-plan" }>;

interface ResolvedVerdict {
  readonly ready: ReadyEditor;
  readonly stableId: string;
  readonly write: ResolveWrite;
  readonly verdict: PlanVerdict;
  readonly result: Awaited<ReturnType<ReadyEditor["outcomes"]["resolve"]>>;
}

interface OutcomeWriters {
  readonly announce: (offer: UndoOffer) => void;
  readonly guardedWrite: (change: OverviewUndoWrite) => Promise<boolean>;
  readonly until: (predicate: (editor: ReadyEditor) => boolean) => Promise<ReadyEditor | null>;
  readonly message: string;
  readonly notApplied: string;
  readonly pauseNotApplied: string;
}

function reverseOutcome(
  stableId: string,
  row: SectionItem,
  verdict: PlanVerdict,
): UndoOffer["reverse"] {
  if (verdict === "wont_do") {
    const undoEventId = row.resolution?.eventId;
    const recordId = row.id;
    return () =>
      recordId && undoEventId ? { kind: "restore-outcome", recordId, stableId, undoEventId } : null;
  }
  const week = row.type;
  return (ready) => {
    const items =
      week === "current"
        ? ready.view.viewModel.ownCurrentWeekItems
        : ready.view.viewModel.ownNextWeekItems;
    const occurrence = items.find((record) => record.stableId === stableId);
    if (!occurrence) return null;
    return {
      kind: "week-items",
      week,
      items: items.filter((record) => record !== occurrence),
    };
  };
}

function resolvedRow({ result, stableId, write }: ResolvedVerdict): SectionItem | undefined {
  return result.section.items.find(
    (record) =>
      record.stableId === stableId &&
      (write.input.source.kind === "prior" || record.id === write.input.source.recordId),
  );
}

export async function recordConfirmedOutcome(
  outcome: ResolvedVerdict,
  { announce, guardedWrite, until, message, notApplied, pauseNotApplied }: OutcomeWriters,
): Promise<string | null> {
  const { ready, stableId, write, verdict, result } = outcome;
  const target = { kind: "item" as const, stableId };
  const expected = workSignature(result.section, target);
  const confirmed = await until(
    (next) =>
      next.draft.receiptScope === ready.draft.receiptScope &&
      workSignature(next.draft.section, target) === expected,
  );
  const row = confirmed ? resolvedRow(outcome) : undefined;
  if (!confirmed || !row?.id) return notApplied;
  const reverse = reverseOutcome(stableId, row, verdict);
  if (!write.thenPatch) {
    const scope = ready.draft.receiptScope;
    announce({ target, signature: expected, reverse, message, scope });
    return null;
  }
  const patch = { kind: "item-patch" as const, itemId: row.id, patch: write.thenPatch };
  const section = confirmed.draft.section;
  const saved = await guardedWrite({ section, target, patch, reverse, message });
  return saved ? null : pauseNotApplied;
}
