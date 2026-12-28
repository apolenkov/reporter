import { Check, ChevronsRight, Circle, CircleDot, CirclePause } from "lucide-react";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import type { ChipChoice } from "../../../../shared/ui/forms/choice-chip-row";
import type { ItemProgressStatus } from "../../model/status-overview-next-step/types";

export const IN_PROGRESS_STATUS = "in-progress";

// The border marks the selected option, just as it does for the stage and week.
const SELECTED = {
  bg: "var(--color-muted)",
  color: "var(--color-primary)",
  border: "var(--color-primary)",
} as const;

// Week placement does not restrict progress; alarms derive from covering risks.
export function choicesForWeek(
  week: "current" | "next",
  locale: AppLocale = "en",
): readonly ChipChoice<ItemProgressStatus>[] {
  const tc = createTranslatorFor(locale, "common");
  const tl = createTranslatorFor(locale, "leadOverview");
  return [
    {
      value: "planned",
      label: week === "current" ? tl("sh.ns2") : tc("progress.planned"),
      icon: Circle,
      ...SELECTED,
    },
    { value: IN_PROGRESS_STATUS, label: tc("progress.inProgress"), icon: CircleDot, ...SELECTED },
    { value: "paused", label: tc("progress.paused"), icon: CirclePause, ...SELECTED },
    { value: "postponed", label: tc("progress.postponed"), icon: ChevronsRight, ...SELECTED },
    { value: "completed", label: tc("progress.done"), icon: Check, ...SELECTED },
  ];
}
