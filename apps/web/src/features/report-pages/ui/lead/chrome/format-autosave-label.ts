import type { AppLocale } from "../../../../../i18n/config";
import { createFormatterFor, createTranslatorFor } from "../../../../../i18n/translate";
import type { AutosaveSnapshot } from "../../../../report-sections/client";

export function formatAutosaveLabel(autosave: AutosaveSnapshot, locale: AppLocale = "en"): string {
  const t = createTranslatorFor(locale, "leadHeader");
  if (autosave.state === "saving") return t("autosave.formatSaving");
  if (autosave.state === "pending") return t("autosave.formatPending");
  if (autosave.state === "error") return t("autosave.formatError");
  if (autosave.state === "saved" && autosave.lastSavedAt) {
    const time = createFormatterFor(locale).dateTime(autosave.lastSavedAt, {
      hour: "2-digit",
      minute: "2-digit",
    });
    return t("autosave.formatSaved", { time });
  }
  return t("autosave.formatAutosaved");
}
