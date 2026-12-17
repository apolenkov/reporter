import { Check, ChevronsRight, Circle, CircleDot, CirclePause } from "lucide-react";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import type { ChipChoice } from "../../../../shared/ui/forms/choice-chip-row";
import type { ItemProgressStatus } from "../../model/status-overview-next-step/types";

const CSS_PRIMARY = "var(--color-primary)";
export const IN_PROGRESS_STATUS = "in-progress";
// Shared quiet-chip palette for the not-in-flight states.
const CSS_MUTED = "var(--color-muted)";
const CSS_MUTED_FG = "var(--color-muted-foreground)";
const CHIP_IDLE_BORDER = "var(--color-border-strong)";

function buildChoices(
  week: "current" | "next",
  locale: AppLocale,
): readonly ChipChoice<ItemProgressStatus>[] {
  const tc = createTranslatorFor(locale, "common");
  const tl = createTranslatorFor(locale, "leadOverview");
  return [
    {
      value: "planned",
      label: week === "current" ? tl("sh.ns2") : tc("progress.planned"),
      icon: Circle,
      bg: CSS_MUTED,
      color: CSS_MUTED_FG,
      border: CHIP_IDLE_BORDER,
    },
    {
      value: IN_PROGRESS_STATUS,
      label: tc("progress.inProgress"),
      icon: CircleDot,
      bg: "var(--color-success)",
      color: CSS_PRIMARY,
      border: "var(--color-brand-accent)",
    },
    {
      value: "paused",
      label: tc("progress.paused"),
      icon: CirclePause,
      bg: CSS_MUTED,
      color: CSS_MUTED_FG,
      border: CHIP_IDLE_BORDER,
    },
    {
      value: "postponed",
      label: tc("progress.postponed"),
      icon: ChevronsRight,
      bg: CSS_MUTED,
      color: CSS_MUTED_FG,
      border: CHIP_IDLE_BORDER,
    },
    {
      value: "completed",
      label: tc("progress.done"),
      icon: Check,
      bg: CSS_PRIMARY,
      color: "var(--color-primary-foreground)",
      border: CSS_PRIMARY,
    },
  ];
}

// Week placement does not restrict progress; alarms derive from covering risks.
export const ITEM_STATUS_CHOICES: readonly ChipChoice<ItemProgressStatus>[] = buildChoices(
  "next",
  "en",
);

// The current week reads "Not started" for an item that was never begun.
export function choicesForWeek(
  week: "current" | "next",
  locale: AppLocale = "en",
): readonly ChipChoice<ItemProgressStatus>[] {
  return buildChoices(week, locale);
}
