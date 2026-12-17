import type { ReportSectionReadModel } from "@weeklyreport/shared";

import { type AppTranslator, useTranslations } from "../../../../../../i18n/provider";
import { type PlanVerdict, planVerdictWrite } from "../../../../../report-sections";
import type { LeadFormOutcomeActions } from "../../../../../report-sections/client";
import type { LeadFormWriteActions } from "../../chrome/overview-completion-focus/use-lead-form-write-actions";
import type { LeadFormLoadedProps } from "../lead-form-loaded-inputs/lead-form-loaded";
import { workSignature } from "../overview-record-state/overview-undo";
import { SETTLE_MS, useEditorSettle } from "../retained-record-copy-form/use-editor-settle";
import type { LeadFormEditorDraftHandle } from "../use-lead-form-data/use-lead-form-editor";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import type { OverviewUndoWrite, UndoOffer } from "../use-overview-record-editor/use-overview-undo";

interface UseVerdictWritesResult {
  patchItem: (
    itemId: string,
    patch: Partial<SectionItem>,
    failure: string,
    adoptMs?: number,
  ) => Promise<string | null>;
  resolveVerdict: (
    ready: ReadyEditor,
    stableId: string,
    write: ResolveWrite,
    verdict: PlanVerdict,
  ) => Promise<string | null>;
  whenIdle: (
    action: (ready: {
      readonly status: "ready";
      readonly generation: string | null;
      readonly draft: LeadFormEditorDraftHandle;
      readonly outcomes: LeadFormOutcomeActions;
      readonly writes: LeadFormWriteActions;
      readonly view: LeadFormLoadedProps;
    }) => void,
  ) => void;
}
type SectionItem = ReportSectionReadModel["items"][number];
type ResolveWrite = Extract<ReturnType<typeof planVerdictWrite>, { kind: "resolve-plan" }>;

export function verdictMessageFor(verdict: PlanVerdict, t: AppTranslator<"leadErrors">): string {
  switch (verdict) {
    case "done":
      return t("verdict.messageDone");
    case "continue":
      return t("verdict.messageContinue");
    case "next":
      return t("verdict.messageNext");
    case "paused":
      return t("verdict.messagePaused");
    case "wont_do":
      return t("verdict.messageWontDo");
  }
}
// The created occurrence reaches the draft with the command's own render.
const ADOPT_MS = 3000;

const hasPatch = (ready: ReadyEditor, itemId: string, patch: Partial<SectionItem>): boolean =>
  ready.draft.section.items.some(
    (item) =>
      item.id === itemId &&
      Object.entries(patch).every(([key, value]) => item[key as keyof SectionItem] === value),
  );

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

// The writes a verdict can need, each waiting for the editor instead of being
// dropped while a command or an autosave is in flight.
export function useVerdictWrites(
  editor: ReadyEditor | null,
  guardedWrite?: (change: OverviewUndoWrite) => Promise<boolean>,
  announce?: (offer: UndoOffer) => void,
): UseVerdictWritesResult {
  const t = useTranslations("leadErrors");
  const { until, whenIdle } = useEditorSettle(editor);
  const failed = t("verdict.notSaved");
  const pauseNotApplied = t("verdict.pauseNotApplied");
  const notApplied = t("verdict.notApplied");

  // Applies a draft patch once no command is in flight and confirms the draft
  // took it, so a patch the draft refused is reported, never silently lost.
  const patchItem = async (
    itemId: string,
    patch: Partial<SectionItem>,
    failure: string,
    adoptMs: number = SETTLE_MS,
  ): Promise<string | null> => {
    const ready = await until(
      (next) =>
        !next.outcomes.pending && next.draft.section.items.some((item) => item.id === itemId),
      adoptMs,
    );
    if (!ready) return failure;
    ready.draft.apply({ kind: "item-patch", itemId, patch });
    const applied = await until((next) => hasPatch(next, itemId, patch), ADOPT_MS);
    return applied ? null : failure;
  };

  // A patch leaves the draft dirty until autosave lands; the command needs a
  // clean saved baseline, so save now and wait for it instead of refusing.
  const settledForCommand = async (ready: ReadyEditor): Promise<ReadyEditor | string> => {
    if (ready.outcomes.canExecute) return ready;
    if (!ready.draft.dirty) return ready.outcomes.blockedReason ?? failed;
    await ready.draft.save();
    const fresh = await until(
      (next) => next.outcomes.canExecute || next.draft.autosave.state === "error",
    );
    return fresh?.outcomes.canExecute ? fresh : ((fresh ?? ready).outcomes.blockedReason ?? failed);
  };

  const resolveVerdict = async (
    ready: ReadyEditor,
    stableId: string,
    write: ResolveWrite,
    verdict: PlanVerdict,
  ): Promise<string | null> => {
    const settled = await settledForCommand(ready);
    if (typeof settled === "string") return settled;
    const result = await settled.outcomes.resolve(
      { ...write.input, commandId: crypto.randomUUID() },
      stableId,
    );
    if (announce && guardedWrite)
      return recordConfirmedOutcome(
        { ready, stableId, write, verdict, result },
        {
          announce,
          guardedWrite,
          until,
          message: verdictMessageFor(verdict, t),
          notApplied,
          pauseNotApplied,
        },
      );
    if (!write.thenPatch) return null;
    const created = result.section.items.find(
      (candidate) => candidate.stableId === result.stableId && candidate.type === "current",
    );
    return created?.id === undefined
      ? pauseNotApplied
      : patchItem(created.id, write.thenPatch, pauseNotApplied, ADOPT_MS);
  };

  return { patchItem, resolveVerdict, whenIdle };
}

async function recordConfirmedOutcome(
  {
    ready,
    stableId,
    write,
    verdict,
    result,
  }: {
    ready: ReadyEditor;
    stableId: string;
    write: ResolveWrite;
    verdict: PlanVerdict;
    result: Awaited<ReturnType<ReadyEditor["outcomes"]["resolve"]>>;
  },
  {
    announce,
    guardedWrite,
    until,
    message,
    notApplied,
    pauseNotApplied,
  }: {
    announce: (offer: UndoOffer) => void;
    guardedWrite: (change: OverviewUndoWrite) => Promise<boolean>;
    until: (predicate: (editor: ReadyEditor) => boolean) => Promise<ReadyEditor | null>;
    message: string;
    notApplied: string;
    pauseNotApplied: string;
  },
) {
  const target = { kind: "item" as const, stableId };
  const expected = workSignature(result.section, target);
  const confirmed = await until(
    (next) =>
      next.draft.receiptScope === ready.draft.receiptScope &&
      workSignature(next.draft.section, target) === expected,
  );
  if (!confirmed) return notApplied;
  const row = result.section.items.find(
    (record) =>
      record.stableId === stableId &&
      (write.input.source.kind === "prior" || record.id === write.input.source.recordId),
  );
  if (!row?.id) return notApplied;
  const reverse = reverseOutcome(stableId, row, verdict);
  if (write.thenPatch) {
    const saved = await guardedWrite({
      section: confirmed.draft.section,
      target,
      patch: { kind: "item-patch", itemId: row.id, patch: write.thenPatch },
      reverse,
      message,
    });
    return saved ? null : pauseNotApplied;
  }
  announce({
    target,
    signature: expected,
    reverse,
    message,
    scope: ready.draft.receiptScope,
  });
  return null;
}
