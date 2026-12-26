import type { LeadOpenWorkHistoryOccurrence, ReportSectionReadModel } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../../i18n/translate";
import { formatPeriodRangeWithYear } from "../../../../../../../shared/lib/format/format-date";

type SectionItem = ReportSectionReadModel["items"][number];

type OpenWorkAction =
  | { readonly kind: "resume"; readonly label: string }
  | { readonly kind: "continue"; readonly label: string }
  | { readonly kind: "replan"; readonly label: string }
  | { readonly kind: "plan"; readonly label: string }
  | { readonly kind: "reopen"; readonly label: string };

export interface OpenWorkRegisterItem {
  readonly key: string;
  readonly occurrence: LeadOpenWorkHistoryOccurrence;
  readonly periodLabel: string;
  /**
   * System reason for work the rollover paused automatically. Projection
   * only: the stored occurrence keeps its original status tuple.
   */
  readonly automaticPauseReason?: string | null;
  readonly action: OpenWorkAction;
}

export interface OpenWorkRegisterModel {
  readonly openItems: readonly OpenWorkRegisterItem[];
  readonly terminalItems: readonly OpenWorkRegisterItem[];
}

function actionFor(
  item: LeadOpenWorkHistoryOccurrence["item"],
  t: ReturnType<typeof createTranslatorFor<"leadRecords">>,
): OpenWorkAction {
  switch (item.workflowStatus) {
    case "paused":
      return { kind: "resume", label: t("overview.openWork.actionResume") };
    case "postponed":
      return { kind: "replan", label: t("overview.openWork.actionReplan") };
    case "planned":
      return { kind: "plan", label: t("overview.openWork.actionPlan") };
    case "in_progress":
      return { kind: "continue", label: t("overview.openWork.actionContinue") };
    case "done":
      throw new Error("Terminal work cannot be projected into the open register.");
  }
}

function isTerminal(item: LeadOpenWorkHistoryOccurrence["item"]): boolean {
  return item.workflowStatus === "done" || item.resolution != null;
}

/**
 * A Current planned item with no explicit next-period commitment does not
 * become active work on rollover; the register shows it as paused instead.
 */
function isAutomaticallyPaused(item: LeadOpenWorkHistoryOccurrence["item"]): boolean {
  return item.type === "current" && item.workflowStatus === "planned" && !item.nextStepText?.trim();
}

function registerItem(
  occurrence: LeadOpenWorkHistoryOccurrence,
  action: OpenWorkAction,
  { locale, automaticPauseReason }: RegisterRowContext,
): OpenWorkRegisterItem {
  return {
    key: occurrence.item.stableId,
    occurrence,
    periodLabel: formatPeriodRangeWithYear(occurrence.periodStart, occurrence.periodEnd, locale),
    automaticPauseReason: automaticPauseReason ?? null,
    action,
  };
}

interface RegisterRowContext {
  readonly locale: AppLocale;
  readonly automaticPauseReason?: string;
}

// Seeing a task marks its lineage as decided, so only its newest occurrence stays.
function newestPerTask(
  occurrences: readonly LeadOpenWorkHistoryOccurrence[],
  currentItems: readonly Pick<SectionItem, "stableId">[],
): readonly LeadOpenWorkHistoryOccurrence[] {
  const decided = new Set(currentItems.flatMap((item) => (item.stableId ? [item.stableId] : [])));
  return occurrences.filter((occurrence) => {
    if (decided.has(occurrence.item.stableId)) return false;
    decided.add(occurrence.item.stableId);
    return true;
  });
}

function openRow(
  occurrence: LeadOpenWorkHistoryOccurrence,
  t: ReturnType<typeof createTranslatorFor<"leadRecords">>,
  locale: AppLocale,
): OpenWorkRegisterItem {
  if (!isAutomaticallyPaused(occurrence.item)) {
    return registerItem(occurrence, actionFor(occurrence.item, t), { locale });
  }
  return registerItem(
    occurrence,
    { kind: "resume", label: t("overview.openWork.actionResume") },
    { locale, automaticPauseReason: t("overview.openWork.notScheduled") },
  );
}

/**
 * Reduces newest-first history into one authoritative open occurrence per task.
 * Seeing a task marks its lineage as decided even when that occurrence is
 * terminal, so an older open state can never resurrect completed/cancelled work.
 */
export function projectOpenWorkRegister(
  occurrences: readonly LeadOpenWorkHistoryOccurrence[],
  currentItems: readonly Pick<SectionItem, "stableId">[],
  locale: AppLocale = "en",
): OpenWorkRegisterModel {
  const t = createTranslatorFor(locale, "leadRecords");
  const newest = newestPerTask(occurrences, currentItems);
  return {
    openItems: newest
      .filter((occurrence) => !isTerminal(occurrence.item))
      .map((occurrence) => openRow(occurrence, t, locale)),
    terminalItems: newest
      .filter((occurrence) => isTerminal(occurrence.item))
      .map((occurrence) =>
        registerItem(
          occurrence,
          { kind: "reopen", label: t("overview.openWork.actionReopen") },
          { locale },
        ),
      ),
  };
}

export function openWorkOutsideTimeline(
  items: readonly OpenWorkRegisterItem[],
  timelineItems: readonly { readonly stableId: string | null }[],
): readonly OpenWorkRegisterItem[] {
  const visible = new Set(timelineItems.map((item) => item.stableId));
  return items.filter((item) => !visible.has(item.occurrence.item.stableId));
}

interface OpenWorkDisabledReasonOptions {
  readonly outcomeBlockedReason: string | null;
  readonly locale?: AppLocale | undefined;
}

export function openWorkDisabledReason(
  canEdit: boolean,
  pendingInput: boolean,
  { outcomeBlockedReason, locale = "en" }: OpenWorkDisabledReasonOptions,
): string | null {
  if (!canEdit) return createTranslatorFor(locale, "leadErrors")("overview.openWorkNotEditable");
  if (pendingInput) {
    return createTranslatorFor(locale, "leadErrors")("overview.openWorkPendingInput");
  }
  return outcomeBlockedReason;
}
