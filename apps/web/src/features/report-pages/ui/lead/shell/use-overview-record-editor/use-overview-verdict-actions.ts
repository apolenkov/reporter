"use client";
import type { LeadStatusOverviewOutput, ReportSectionReadModel } from "@weeklyreport/shared";
import { useRef } from "react";

import type { AppLocale } from "../../../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { mutationErrorMessage } from "../../../../../../shared/lib/errors/mutation-error-message";
import {
  buildConfirmAllCarriedPatch,
  type PlanVerdict,
  planVerdictWrite,
  type VerdictSubject,
} from "../../../../../report-sections";
import type { OccupiedWeek } from "../overview-placement-confirmation/overview-placement-confirmation";
import { usePlacementConfirmation } from "../overview-placement-confirmation/overview-placement-confirmation";
import { useEditorSettle } from "../retained-record-copy-form/use-editor-settle";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";
import {
  useVerdictWrites,
  type UseVerdictWritesResult,
  verdictMessageFor,
} from "../use-overview-verdict-writes/use-overview-verdict-writes";
import type { OverviewUndoWrite, UndoOffer } from "./use-overview-undo";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;
type SectionItem = ReportSectionReadModel["items"][number];

// Every selected-week record for a stableId.
function focusCurrent(stableId: string) {
  const controls = document.querySelectorAll<HTMLElement>("[data-overview-focus]");
  [...controls].find((node) => node.dataset.overviewFocus === `title:current:${stableId}`)?.focus();
}

function recordsFor(editor: ReadyEditor, stableId: string): SectionItem[] {
  return editor.draft.section.items.filter((item) => item.stableId === stableId);
}

// The record a verdict updates; Current wins over Next.
function linkedItem(records: readonly SectionItem[]): SectionItem | null {
  return records.find((item) => item.type === "current") ?? records[0] ?? null;
}

// The record the answer is about: a work of an older week names it itself.
function priorRecord(
  output: LeadStatusOverviewOutput,
  item: VerdictSubject,
): NonNullable<VerdictSubject["prior"]> | null {
  if (item.prior) return item.prior;
  const predecessor = output.predecessor;
  if (predecessor.availability !== "available") return null;
  const record = predecessor.section.items.find(
    (candidate) => item.recordId !== null && candidate.id === item.recordId,
  );
  return record ? { reportId: predecessor.reportId, item: record } : null;
}

const ITEM_PATCH = "item-patch";
const VERDICT_NOT_SAVED = "verdict.notSaved" as const;
const VERDICT_NOT_APPLIED = "verdict.notApplied" as const;
type VerdictWrite = ReturnType<typeof planVerdictWrite>;
type PlanPatch = Extract<VerdictWrite, { kind: typeof ITEM_PATCH }>;
interface LinkedVerdict {
  readonly ready: ReadyEditor;
  readonly write: PlanPatch;
  readonly verdict: PlanVerdict;
}

// Restores the fields the verdict touched on the record it was written to.
function verdictReverse(before: SectionItem, write: PlanPatch): OverviewUndoWrite["reverse"] {
  return (ready) => {
    const updated = ready.draft.section.items.find(
      (row) => row.stableId === before.stableId && row.type === (write.patch.type ?? before.type),
    );
    if (!updated?.id) return null;
    return {
      kind: ITEM_PATCH,
      itemId: updated.id,
      patch: {
        type: before.type,
        carriedOver: before.carriedOver,
        workflowStatus: before.workflowStatus,
        nextStepText: before.nextStepText,
        pausedReason: before.pausedReason,
      },
    };
  };
}

async function saveLinkedVerdict(
  { ready, write, verdict }: LinkedVerdict,
  guardedWrite: (change: OverviewUndoWrite) => Promise<boolean>,
  t: AppTranslator<"leadErrors">,
) {
  const before = ready.draft.section.items.find((row) => row.id === write.itemId);
  if (!before?.stableId) return t(VERDICT_NOT_APPLIED);
  const saved = await guardedWrite({
    section: ready.draft.section,
    target: { kind: "item", stableId: before.stableId },
    patch: {
      kind: ITEM_PATCH,
      itemId: write.itemId,
      patch: write.patch,
    },
    message: verdictMessageFor(verdict, t),
    reverse: verdictReverse(before, write),
  });
  return saved ? null : t(VERDICT_NOT_APPLIED);
}

interface WeekRequest {
  readonly editor: ReadyEditor;
  readonly latest: React.RefObject<ReadyEditor | null>;
  readonly itemId: string;
}

// The item's records in the draft as it is now, while it stays writable.
interface WeekSelection {
  readonly ready: ReadyEditor;
  readonly siblings: SectionItem[];
}

function currentSelection({ editor, latest, itemId }: WeekRequest): WeekSelection | null {
  const ready = latest.current;
  return ready &&
    !ready.view.viewModel.isReadOnly &&
    ready.draft.receiptScope === editor.draft.receiptScope
    ? { ready, siblings: recordsFor(ready, itemId) }
    : null;
}

async function focusExisting(
  request: WeekRequest,
  ask: (week: "current" | "next") => Promise<boolean>,
  t: AppTranslator<"leadErrors">,
) {
  const accepted = await ask("current");
  if (accepted && currentSelection(request)) focusCurrent(request.itemId);
  return t("verdict.nothingMovedThisWeek");
}

async function selectedWeekTarget(
  request: WeekRequest,
  t: AppTranslator<"leadErrors">,
  ask?: (week: "current" | "next") => Promise<boolean>,
) {
  const origin = currentSelection(request);
  if (!origin) return t(VERDICT_NOT_SAVED);
  if (!ask || !origin.siblings.some((row) => row.type === "next")) return origin;
  if (origin.siblings.some((row) => row.type === "current")) return focusExisting(request, ask, t);
  if (!(await ask("next"))) return t("verdict.nothingMoved");
  return confirmedSelection(currentSelection(request), origin, { request, ask, t });
}

// The draft may have changed while the lead was answering.
async function confirmedSelection(
  fresh: WeekSelection | null,
  origin: WeekSelection,
  {
    request,
    ask,
    t,
  }: {
    readonly request: WeekRequest;
    readonly ask: (week: "current" | "next") => Promise<boolean>;
    readonly t: AppTranslator<"leadErrors">;
  },
): Promise<WeekSelection | string> {
  if (!fresh) return t(VERDICT_NOT_SAVED);
  if (fresh.siblings.some((row) => row.type === "current")) return focusExisting(request, ask, t);
  return JSON.stringify(fresh.siblings) === JSON.stringify(origin.siblings)
    ? fresh
    : t("verdict.targetWeekChanged");
}

interface VerdictContext {
  readonly editor: ReadyEditor | null;
  readonly output: LeadStatusOverviewOutput;
  readonly guardedWrite: ((change: OverviewUndoWrite) => Promise<boolean>) | undefined;
  readonly latest: React.RefObject<ReadyEditor | null>;
  readonly running: { current: boolean };
  readonly setRunning: (next: boolean) => void;
  readonly askPlacement: (week: "current" | "next") => Promise<boolean>;
  readonly writes: UseVerdictWritesResult;
  readonly locale: AppLocale;
  readonly t: AppTranslator<"leadErrors">;
}

interface VerdictRequest {
  readonly item: VerdictSubject & { readonly stableId: string };
  readonly verdict: PlanVerdict;
  readonly reason: string | undefined;
  readonly prior: NonNullable<ReturnType<typeof priorRecord>>;
}

async function performWrite(
  context: VerdictContext,
  { ready, write, verdict }: { ready: ReadyEditor; write: VerdictWrite; verdict: PlanVerdict },
  stableId: string,
): Promise<string | null> {
  const { guardedWrite, writes, t } = context;
  switch (write.kind) {
    case "blocked":
      return write.reason;
    case "already-recorded":
      return null;
    case ITEM_PATCH:
      return guardedWrite
        ? saveLinkedVerdict({ ready, write, verdict }, guardedWrite, t)
        : writes.patchItem(write.itemId, write.patch, { failure: t(VERDICT_NOT_APPLIED) });
    case "resolve-plan":
      return writes.resolveVerdict(ready, stableId, { write, verdict });
  }
}

async function placeAndWrite(
  context: VerdictContext,
  editor: ReadyEditor,
  { item, verdict, reason, prior }: VerdictRequest,
): Promise<string | null> {
  const { guardedWrite, latest, locale, t } = context;
  const placed = await selectedWeekTarget(
    { editor, latest, itemId: item.stableId },
    t,
    guardedWrite && verdict !== "next" ? context.askPlacement : undefined,
  );
  if (typeof placed === "string") return placed;
  const { ready, siblings } = placed;
  const linked = linkedItem(siblings);
  const write = planVerdictWrite({ verdict, reason, prior, linked, siblings, locale });
  return await performWrite(context, { ready, write, verdict }, item.stableId);
}

function hasStableId(item: VerdictSubject): item is VerdictSubject & { readonly stableId: string } {
  return item.stableId !== null;
}

function verdictRecorder(context: VerdictContext) {
  const { editor, output, running, setRunning, t } = context;
  return async (
    item: VerdictSubject,
    verdict: PlanVerdict,
    reason?: string,
  ): Promise<string | null> => {
    const prior = priorRecord(output, item);
    if (!editor || !prior || !hasStableId(item)) return t(VERDICT_NOT_SAVED);
    if (running.current) return t("verdict.waitForUpdate");
    setRunning(true);
    try {
      return await placeAndWrite(context, editor, { item, verdict, reason, prior });
    } catch (error) {
      return mutationErrorMessage(error, t(VERDICT_NOT_SAVED));
    } finally {
      setRunning(false);
    }
  };
}

export interface OverviewVerdictActions {
  placement: {
    ask: (week: OccupiedWeek) => Promise<boolean>;
    week: OccupiedWeek | null;
    choose: (accept: boolean) => void;
  };
  onVerdict: (
    item: VerdictSubject,
    verdict: PlanVerdict,
    reason?: string,
  ) => Promise<string | null>;
  onConfirmAll: () => void;
  pendingReviewCount: number;
}

// One verdict at a time: the flag survives rerenders.
function useRunningFlag() {
  const running = useRef(false);
  const setRunning = (next: boolean) => {
    running.current = next;
  };
  return { running, setRunning };
}

interface UseOverviewVerdictActionsOptions {
  readonly guardedWrite?: ((change: OverviewUndoWrite) => Promise<boolean>) | undefined;
  readonly announce?: ((offer: UndoOffer) => void) | undefined;
}

/**
 * Records a Previously planned verdict on the selected week's occurrence and
 * confirms all suggested continuations at once. The prior week is never
 * written: a linked occurrence is patched in the draft, otherwise the existing
 * plan-outcome command creates it. Nothing is dropped silently: a write waits
 * for an in-flight command or autosave, and one the draft did not take is
 * reported to the caller.
 */
export function useOverviewVerdictActions(
  editor: ReadyEditor | null,
  output: LeadStatusOverviewOutput,
  { guardedWrite, announce }: UseOverviewVerdictActionsOptions = {},
): OverviewVerdictActions {
  const t = useTranslations("leadErrors");
  const locale = useAppLocale();
  const placement = usePlacementConfirmation(editor?.draft.receiptScope ?? null);
  const { latest } = useEditorSettle(editor);
  const flag = useRunningFlag();
  const writes = useVerdictWrites(editor, guardedWrite, announce);
  const askPlacement = placement.ask;
  const shared = { editor, output, guardedWrite, latest, writes, locale, t };
  return {
    placement,
    onVerdict: verdictRecorder({ ...shared, ...flag, askPlacement }),
    onConfirmAll: (): void => {
      writes.whenIdle((ready) => {
        const patch = buildConfirmAllCarriedPatch(ready.draft.section);
        if (patch) ready.draft.apply(patch);
      });
    },
    pendingReviewCount: editor?.view.submitReadiness.pendingReviewCount ?? 0,
  };
}
