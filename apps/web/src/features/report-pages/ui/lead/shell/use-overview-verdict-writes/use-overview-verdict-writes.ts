import type { ReportSectionReadModel } from "@weeklyreport/shared";

import { type AppTranslator, useTranslations } from "../../../../../../i18n/provider";
import type { PlanVerdict, planVerdictWrite } from "../../../../../report-sections";
import type { LeadFormOutcomeActions } from "../../../../../report-sections/client";
import type { LeadFormWriteActions } from "../../chrome/overview-completion-focus/use-lead-form-write-actions";
import type { LeadFormLoadedProps } from "../lead-form-loaded-inputs/lead-form-loaded";
import { SETTLE_MS, useEditorSettle } from "../retained-record-copy-form/use-editor-settle";
import type { LeadFormEditorDraftHandle } from "../use-lead-form-data/use-lead-form-editor";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import type { OverviewUndoWrite, UndoOffer } from "../use-overview-record-editor/use-overview-undo";
import { recordConfirmedOutcome } from "./verdict-outcome-record";

interface PatchItemOptions {
  readonly failure: string;
  readonly adoptMs?: number;
}

interface VerdictResolution {
  readonly write: ResolveWrite;
  readonly verdict: PlanVerdict;
}

export interface UseVerdictWritesResult {
  patchItem: (
    itemId: string,
    patch: Partial<SectionItem>,
    options: PatchItemOptions,
  ) => Promise<string | null>;
  resolveVerdict: (
    ready: ReadyEditor,
    stableId: string,
    resolution: VerdictResolution,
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
type UntilEditor = (
  predicate: (editor: ReadyEditor) => boolean,
  timeoutMs?: number,
) => Promise<ReadyEditor | null>;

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

// Applies a draft patch once no command is in flight and confirms the draft
// took it, so a patch the draft refused is reported, never silently lost.
function createPatchItem(until: UntilEditor): UseVerdictWritesResult["patchItem"] {
  return async (itemId, patch, { failure, adoptMs = SETTLE_MS }) => {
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
}

// A patch leaves the draft dirty until autosave lands; the command needs a
// clean saved baseline, so save now and wait for it instead of refusing.
async function settledForCommand(
  ready: ReadyEditor,
  { until, failed }: { readonly until: UntilEditor; readonly failed: string },
): Promise<ReadyEditor | string> {
  if (ready.outcomes.canExecute) return ready;
  if (!ready.draft.dirty) return ready.outcomes.blockedReason ?? failed;
  await ready.draft.save();
  const fresh = await until(
    (next) => next.outcomes.canExecute || next.draft.autosave.state === "error",
  );
  return fresh?.outcomes.canExecute ? fresh : ((fresh ?? ready).outcomes.blockedReason ?? failed);
}

interface VerdictWriteContext {
  readonly until: UntilEditor;
  readonly patchItem: UseVerdictWritesResult["patchItem"];
  readonly guardedWrite: ((change: OverviewUndoWrite) => Promise<boolean>) | undefined;
  readonly announce: ((offer: UndoOffer) => void) | undefined;
  readonly t: AppTranslator<"leadErrors">;
  readonly failed: string;
  readonly pauseNotApplied: string;
  readonly notApplied: string;
}

// The follow-up patch belongs to the current-week row the command just created.
async function adoptFollowUp(
  result: Awaited<ReturnType<ReadyEditor["outcomes"]["resolve"]>>,
  write: ResolveWrite,
  { patchItem, pauseNotApplied }: VerdictWriteContext,
): Promise<string | null> {
  if (!write.thenPatch) return null;
  const created = result.section.items.find(
    (candidate) => candidate.stableId === result.stableId && candidate.type === "current",
  );
  return created?.id === undefined
    ? pauseNotApplied
    : patchItem(created.id, write.thenPatch, { failure: pauseNotApplied, adoptMs: ADOPT_MS });
}

function createResolveVerdict(
  context: VerdictWriteContext,
): UseVerdictWritesResult["resolveVerdict"] {
  const { until, guardedWrite, announce, t, notApplied, pauseNotApplied } = context;
  return async (ready, stableId, { write, verdict }) => {
    const settled = await settledForCommand(ready, context);
    if (typeof settled === "string") return settled;
    const result = await settled.outcomes.resolve(
      { ...write.input, commandId: crypto.randomUUID() },
      stableId,
    );
    if (!announce || !guardedWrite) return adoptFollowUp(result, write, context);
    const message = verdictMessageFor(verdict, t);
    return recordConfirmedOutcome(
      { ready, stableId, write, verdict, result },
      { announce, guardedWrite, until, message, notApplied, pauseNotApplied },
    );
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
  const patchItem = createPatchItem(until);
  const resolveVerdict = createResolveVerdict({
    until,
    patchItem,
    guardedWrite,
    announce,
    t,
    failed: t("verdict.notSaved"),
    pauseNotApplied: t("verdict.pauseNotApplied"),
    notApplied: t("verdict.notApplied"),
  });
  return { patchItem, resolveVerdict, whenIdle };
}
