import { type ReportSectionReadModel, UNDO_REVIEW_COMMENTS_MESSAGE } from "@weeklyreport/shared";
import { toast } from "sonner";

import type { AppLocale } from "../../../../../../i18n/config";
import type { AppTranslator } from "../../../../../../i18n/provider";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import { localizeServerMessage } from "../../../../../../shared/lib/errors/server-error-message";
import { sectionToDraftPayload } from "../../../../../report-sections";
import { focusCompletionIssue } from "../../chrome/overview-completion-focus/overview-completion-focus";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import type {
  ConfirmedUndo,
  Reverse,
} from "../use-overview-record-editor/use-overview-record-editor";

type UndoWeek = "current" | "next";

export interface UndoTarget {
  readonly kind: "item" | "risk" | "decision" | "batch";
  readonly stableId: string;
  readonly stableIds?: readonly string[] | undefined;
  readonly week?: UndoWeek | undefined;
}
const MAX_CAUSE_DEPTH = 5;

function originalServerMessage(error: unknown, depth = 0): string | null {
  if (!(error instanceof Error) || depth > MAX_CAUSE_DEPTH) return null;
  return error.message === UNDO_REVIEW_COMMENTS_MESSAGE
    ? error.message
    : originalServerMessage(error.cause, depth + 1);
}

export function undoFailureMessage(error: unknown, locale: AppLocale = "en"): string {
  const message = originalServerMessage(error);
  return message !== null
    ? localizeServerMessage(message, { trpcCode: null, httpStatus: null }, locale)
    : createTranslatorFor(locale, "leadErrors")("overview.undoNotConfirmed");
}

interface UndoRefusalState {
  readonly deletion?: boolean | undefined;
  readonly ownEditor?: boolean;
  readonly occupied?: UndoWeek | undefined;
  readonly saving: boolean;
  readonly editing: boolean;
  readonly reply: boolean;
  readonly changed: boolean;
}

function editingRefusal(
  state: UndoRefusalState,
  t: ReturnType<typeof createTranslatorFor<"leadErrors">>,
): string {
  return state.deletion === false && state.ownEditor
    ? t("overview.undoItemEditing")
    : t("overview.undoDeletedEditing");
}

function replyRefusal(
  state: UndoRefusalState,
  t: ReturnType<typeof createTranslatorFor<"leadErrors">>,
): string {
  return state.deletion === false ? t("overview.undoItemReply") : t("overview.undoDeletedReply");
}

function changedRefusal(
  state: UndoRefusalState,
  t: ReturnType<typeof createTranslatorFor<"leadErrors">>,
): string {
  return state.deletion === false
    ? t("overview.undoItemChanged")
    : t("overview.undoDeletedChanged");
}

function occupiedRefusal(
  week: UndoWeek,
  t: ReturnType<typeof createTranslatorFor<"leadErrors">>,
): string {
  return t("overview.undoOccupied", {
    week: week === "current" ? t("overview.weekThis") : t("overview.weekNext"),
  });
}

export function undoRefusal(state: UndoRefusalState, locale: AppLocale = "en"): string | null {
  const t = createTranslatorFor(locale, "leadErrors");
  if (state.saving) return t("overview.stillSavingUndo");
  if (state.editing) return editingRefusal(state, t);
  if (state.reply) return replyRefusal(state, t);
  if (state.occupied) return occupiedRefusal(state.occupied, t);
  if (state.changed) return changedRefusal(state, t);
  return null;
}
function targetRows(
  payload: ReturnType<typeof sectionToDraftPayload>,
  kind: Exclude<UndoTarget["kind"], "batch">,
) {
  if (kind === "item") return payload.items;
  if (kind === "risk") return payload.risks;
  return payload.decisions;
}

export function workSignature(section: ReportSectionReadModel, target: UndoTarget): string {
  const payload = sectionToDraftPayload(section);
  if (target.kind === "batch") {
    const items = payload.items
      .filter((row) => target.week === undefined || row.type === target.week)
      .map((row) => ({ ...row, id: undefined }))
      .toSorted(
        (left, right) =>
          (left.stableId ?? "").localeCompare(right.stableId ?? "") ||
          left.text.localeCompare(right.text),
      );
    return JSON.stringify(items);
  }
  const rows = targetRows(payload, target.kind);
  const fields = rows
    .filter((row) => row.stableId === target.stableId)
    .map((row) => ({ ...row, id: undefined }));
  const outcomes =
    target.kind === "item"
      ? section.items
          .filter((row) => row.stableId === target.stableId)
          .map((row) => [row.resolution ?? null, row.outcomeHistory ?? []])
      : [];
  return JSON.stringify([fields, outcomes]);
}

interface UndoDestinationActionOptions {
  readonly inScope: () => boolean;
  readonly locale?: AppLocale | undefined;
}

export function undoDestinationAction(
  week: UndoWeek | undefined,
  target: UndoTarget,
  { inScope, locale = "en" }: UndoDestinationActionOptions,
): { cancel?: { label: string; onClick: () => void } } {
  if (!week) return {};
  const selector = `[data-overview-week-tab="${week}"]`;
  const show = () => {
    if (inScope()) focusCompletionIssue(`title:${week}:${target.stableId}`);
  };
  const tab = document.querySelector<HTMLElement>(selector);
  if (!tab || tab.closest<HTMLElement>(".overview-table")?.dataset.narrow !== "true") {
    show();
    return {};
  }
  return {
    cancel: {
      label: createTranslatorFor(locale, "leadErrors")("overview.undoShow"),
      onClick: show,
    },
  };
}

export function restoreOutcome({
  ready,
  offer,
  patch,
  locale,
  t,
}: {
  readonly ready: ReadyEditor;
  readonly offer: ConfirmedUndo;
  readonly patch: Extract<NonNullable<ReturnType<Reverse>>, { kind: "restore-outcome" }>;
  readonly locale: AppLocale;
  readonly t: AppTranslator<"leadErrors">;
}): boolean {
  if (!ready.outcomes.canExecute) {
    toast.error(ready.outcomes.blockedReason ?? t("overview.stillSavingUndo"));
    return false;
  }
  offer.invalidate();
  void ready.outcomes
    .restore(
      { recordId: patch.recordId, undoEventId: patch.undoEventId, commandId: crypto.randomUUID() },
      patch.stableId,
    )
    .then(() => toast.success(t("overview.changeUndone")))
    .catch((error: unknown) => toast.error(undoFailureMessage(error, locale)));
  return true;
}
