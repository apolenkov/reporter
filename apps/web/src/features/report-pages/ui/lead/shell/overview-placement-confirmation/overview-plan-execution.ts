import type { SetStateAction } from "react";
import { toast } from "sonner";

import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import type { StatusOverviewItem } from "../../../../../report-sections";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";
import {
  overviewPlanInput,
  overviewPlanRecoveryReason,
  type OverviewPlanState,
} from "./overview-plan-command";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;

interface PlanAttempt {
  readonly key: string;
  readonly commandId: string;
  readonly owner: symbol;
}

function planAttemptInput(state: OverviewPlanState, locale: AppLocale) {
  return state.mode === "resolve"
    ? overviewPlanInput(state, locale)
    : { recordId: state.item.recordId ?? "" };
}

function planAttemptKey(state: OverviewPlanState, locale: AppLocale): string {
  return `${state.mode}:${JSON.stringify(planAttemptInput(state, locale))}`;
}

interface AttemptedSave {
  readonly saved: OverviewPlanState;
  readonly attempt: PlanAttempt;
  readonly locale: AppLocale;
}

function completionMatches(
  current: OverviewPlanState | null,
  { saved, attempt, locale }: AttemptedSave,
): boolean {
  if (
    current?.item.key !== saved.item.key ||
    current.generation !== saved.generation ||
    current.attempt?.key !== attempt.key ||
    current.attempt.commandId !== attempt.commandId ||
    current.attempt.owner !== attempt.owner
  )
    return false;
  try {
    return planAttemptKey(current, locale) === attempt.key;
  } catch {
    return false;
  }
}

function attachAttempt(
  current: OverviewPlanState | null,
  { saved, attempt, locale }: AttemptedSave,
): OverviewPlanState | null {
  if (current?.item.key !== saved.item.key || current.generation !== saved.generation)
    return current;
  try {
    return planAttemptKey(current, locale) === attempt.key ? { ...current, attempt } : current;
  } catch {
    return current;
  }
}

async function runPlanAttempt(
  editor: ReadyEditor,
  state: OverviewPlanState,
  {
    input,
    commandId,
  }: { readonly input: ReturnType<typeof planAttemptInput>; readonly commandId: string },
): Promise<void> {
  if ("outcome" in input) {
    await editor.outcomes.resolve({ ...input, commandId }, state.item.stableId);
    return;
  }
  await editor.outcomes.restore(
    { recordId: state.item.recordId ?? "", commandId },
    state.item.stableId ?? "",
  );
}

// Mutable refs and setters of one plan-actions hook instance. The runners below
// are plain functions so the in-flight and mounted flags can be written outside
// a hook body.
export interface PlanRunContext {
  readonly editor: ReadyEditor | null;
  readonly owner: symbol;
  readonly running: { current: boolean };
  readonly active: { current: boolean };
  readonly setError: (message: string | null) => void;
  readonly setPending: (pending: boolean) => void;
  readonly setDialog: (action: SetStateAction<OverviewPlanState | null>) => void;
}

function planRefusal(
  editor: ReadyEditor,
  recovery: string | null,
  fallback: string,
): string | null {
  if (!recovery && editor.outcomes.canExecute) return null;
  return recovery ?? editor.outcomes.blockedReason ?? fallback;
}

function beginPlanRun(context: PlanRunContext): void {
  const { running, setPending, setError } = context;
  running.current = true;
  setPending(true);
  setError(null);
}

function endPlanRun(context: PlanRunContext): void {
  const { running, setPending } = context;
  running.current = false;
  setPending(false);
}

function failureText(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

// The attempt is stored on the open dialog, so a retry reuses its command id.
function claimPlanAttempt(
  { owner, setDialog }: PlanRunContext,
  state: OverviewPlanState,
  locale: AppLocale,
) {
  const input = planAttemptInput(state, locale);
  const key = planAttemptKey(state, locale);
  const commandId = state.attempt?.key === key ? state.attempt.commandId : crypto.randomUUID();
  const attempt = { key, commandId, owner };
  setDialog((current) => attachAttempt(current, { saved: state, attempt, locale }));
  return { input, attempt };
}

function settlePlanAttempt({ setDialog, active }: PlanRunContext, save: AttemptedSave): void {
  setDialog((current) => (completionMatches(current, save) ? null : current));
  const t = createTranslatorFor(save.locale, "leadErrors");
  if (active.current)
    toast.success(
      save.saved.mode === "restore" ? t("overview.planRestored") : t("overview.planOutcomeSaved"),
    );
}

export async function executePlan(
  context: PlanRunContext,
  state: OverviewPlanState,
  locale: AppLocale = "en",
): Promise<void> {
  const { editor, owner, running, setError } = context;
  const t = createTranslatorFor(locale, "leadErrors");
  if (running.current || !editor) return;
  const recovery = overviewPlanRecoveryReason(editor, state, { owner, locale });
  const refusal = planRefusal(editor, recovery, t("overview.inputRetained"));
  if (refusal !== null) {
    setError(refusal);
    return;
  }
  beginPlanRun(context);
  try {
    const { input, attempt } = claimPlanAttempt(context, state, locale);
    await runPlanAttempt(editor, state, { input, commandId: attempt.commandId });
    settlePlanAttempt(context, { saved: state, attempt, locale });
  } catch (error_) {
    setError(failureText(error_, t("overview.outcomeSaveFailed")));
  } finally {
    endPlanRun(context);
  }
}

function promotableRecord({ recordId, stableId }: StatusOverviewItem) {
  return recordId === null || stableId === null ? null : { recordId, stableId };
}

interface PromotePlanItemOptions {
  readonly otherInputOpen: boolean;
  readonly locale?: AppLocale | undefined;
}

// MOVE-NEXT-CURRENT: promotion needs no dialog — it consumes the commitment
// that is already recorded and archives the superseded result server-side.
export async function promotePlanItem(
  context: PlanRunContext,
  item: StatusOverviewItem,
  { otherInputOpen, locale = "en" }: PromotePlanItemOptions,
): Promise<void> {
  const { editor, owner, running, active, setError } = context;
  const t = createTranslatorFor(locale, "leadErrors");
  const ids = promotableRecord(item);
  if (!editor || editor.view.viewModel.isReadOnly || otherInputOpen || !ids || running.current)
    return;
  const recovery = overviewPlanRecoveryReason(editor, null, { owner, locale });
  const refusal = planRefusal(editor, recovery, t("overview.contextChangedTryAgain"));
  if (refusal !== null) {
    setError(refusal);
    return;
  }
  beginPlanRun(context);
  try {
    await editor.outcomes.promote(
      { recordId: ids.recordId, commandId: crypto.randomUUID() },
      ids.stableId,
    );
    if (active.current) toast.success(t("overview.itemMovedThisWeek"));
  } catch (error_) {
    setError(failureText(error_, t("overview.itemMoveFailed")));
  } finally {
    endPlanRun(context);
  }
}

interface PlanOpenBlockedOptions {
  readonly dialog: OverviewPlanState | null;
  readonly running: { readonly current: boolean };
}

export function planOpenBlocked(
  editor: ReadyEditor,
  otherInputOpen: boolean,
  { dialog, running }: PlanOpenBlockedOptions,
): boolean {
  return editor.view.viewModel.isReadOnly || otherInputOpen || dialog !== null || running.current;
}
