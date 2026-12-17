import { INVISIBLE_TEXT_MESSAGE, safeText } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";

export function getRequiredProseError(
  value: string,
  label: string,
  maximumLength: number,
  locale: AppLocale = "en",
): string | undefined {
  const t = createTranslatorFor(locale, "leadErrors");
  const result = safeText({ max: maximumLength }).safeParse(value);
  if (result.success) return undefined;
  if (value.trim().length === 0) return t("validation.required", { label });
  if (value.length > maximumLength) {
    return t("validation.tooLong", { label, max: maximumLength });
  }
  if (result.error.issues.some((issue) => issue.message === INVISIBLE_TEXT_MESSAGE)) {
    return t("validation.visible", { label });
  }
  return t("validation.unsupported", { label });
}
