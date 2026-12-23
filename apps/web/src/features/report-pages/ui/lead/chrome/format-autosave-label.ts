import { formatOrganizationClock } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../i18n/translate";
import type { AutosaveSnapshot } from "../../../../report-sections/client";

export function formatAutosaveLabel(
  autosave: AutosaveSnapshot,
  locale: AppLocale,
  timeZone: string,
): string {
  const t = createTranslatorFor(locale, "leadHeader");
  if (autosave.state === "saving") return t("autosave.formatSaving");
  if (autosave.state === "pending") return t("autosave.formatPending");
  if (autosave.state === "error") return t("autosave.formatError");
  if (autosave.state === "saved" && autosave.lastSavedAt) {
    const time = formatOrganizationClock(autosave.lastSavedAt, timeZone, locale);
    return t("autosave.formatSaved", { time });
  }
  return t("autosave.formatAutosaved");
}
