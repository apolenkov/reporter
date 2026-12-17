import { NULL_BYTES_MESSAGE, SAFE_TEXT_MAX_LENGTH, safeText } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";

/** Required pause reason copy shared by every pause prompt. */
export const PAUSE_REASON_REQUIRED_MESSAGE = createTranslatorFor(
  "en",
  "leadErrors",
)("validation.pauseRequired");

// Mirrors the server's `pausedReason: safeText()` write rule (section-record
// schema) on the trimmed value the client persists, so a prompt never hands the
// autosave a reason the server would reject and drop the whole draft row.
export function getPauseReasonError(value: string, locale: AppLocale = "en"): string | undefined {
  const t = createTranslatorFor(locale, "leadErrors");
  const trimmed = value.trim();
  if (trimmed.length === 0) return t("validation.pauseRequired");
  const result = safeText().safeParse(trimmed);
  if (result.success) return undefined;
  if (result.error.issues.some((issue) => issue.code === "too_big")) {
    return t("validation.pauseTooLong", { max: SAFE_TEXT_MAX_LENGTH });
  }
  if (result.error.issues.some((issue) => issue.message === NULL_BYTES_MESSAGE)) {
    return t("validation.nullBytes");
  }
  return t("validation.invisible");
}
