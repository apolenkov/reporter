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

function completionMatches(
  current: OverviewPlanState | null,
  saved: OverviewPlanState,
  attempt: PlanAttempt,
  locale: AppLocale,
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
  saved: OverviewPlanState,
  attempt: PlanAttempt,
  locale: AppLocale,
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
  input: ReturnType<typeof planAttemptInput>,
  commandId: string,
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

export async function executePlan(
  { editor, owner, running, active, setError, setPending, setDialog }: PlanRunContext,
  state: OverviewPlanState,
  locale: AppLocale = "en",
): Promise<void> {
  const t = createTranslatorFor(locale, "leadErrors");
  if (running.current || !editor) return;
  const recovery = overviewPlanRecoveryReason(editor, state, owner, locale);
  if (recovery || !editor.outcomes.canExecute) {
    setError(recovery ?? editor.outcomes.blockedReason ?? t("overview.inputRetained"));
    return;
  }
  running.current = true;
  setPending(true);
  setError(null);
  try {
    const input = planAttemptInput(state, locale);
    const key = planAttemptKey(state, locale);
    const commandId = state.attempt?.key === key ? state.attempt.commandId : crypto.randomUUID();
    const attempt = { key, commandId, owner };
    setDialog((current) => attachAttempt(current, state, attempt, locale));
    await runPlanAttempt(editor, state, input, commandId);
    setDialog((current) => (completionMatches(current, state, attempt, locale) ? null : current));
    if (active.current)
      toast.success(
        state.mode === "restore" ? t("overview.planRestored") : t("overview.planOutcomeSaved"),
      );
  } catch (error_) {
    setError(error_ instanceof Error ? error_.message : t("overview.outcomeSaveFailed"));
  } finally {
    running.current = false;
    setPending(false);
  }
}

// MOVE-NEXT-CURRENT: promotion needs no dialog — it consumes the commitment
// that is already recorded and archives the superseded result server-side.
export async function promotePlanItem(
  { editor, owner, running, active, setError, setPending }: PlanRunContext,
  item: StatusOverviewItem,
  otherInputOpen: boolean,
  locale: AppLocale = "en",
): Promise<void> {
  const t = createTranslatorFor(locale, "leadErrors");
  if (
    !editor ||
    editor.view.viewModel.isReadOnly ||
    otherInputOpen ||
    item.recordId === null ||
    item.stableId === null
  )
    return;
  if (running.current) return;
  const recovery = overviewPlanRecoveryReason(editor, null, owner, locale);
  if (recovery || !editor.outcomes.canExecute) {
    setError(recovery ?? editor.outcomes.blockedReason ?? t("overview.contextChangedTryAgain"));
    return;
  }
  running.current = true;
  setPending(true);
  setError(null);
  try {
    await editor.outcomes.promote(
      { recordId: item.recordId, commandId: crypto.randomUUID() },
      item.stableId,
    );
    if (active.current) toast.success(t("overview.itemMovedThisWeek"));
  } catch (error_) {
    setError(error_ instanceof Error ? error_.message : t("overview.itemMoveFailed"));
  } finally {
    running.current = false;
    setPending(false);
  }
}

export function planOpenBlocked(
  editor: ReadyEditor,
  otherInputOpen: boolean,
  dialog: OverviewPlanState | null,
  running: { readonly current: boolean },
): boolean {
  return editor.view.viewModel.isReadOnly || otherInputOpen || dialog !== null || running.current;
}
