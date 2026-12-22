import type { UnbackedMark } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";

/** The note shown beside a product status when an author's mark has no risk behind it. */
export function unbackedMarkText(mark: UnbackedMark, locale: AppLocale): string {
  const t = createTranslatorFor(locale, "common");
  return mark === "red" ? t("statuses.markedRed") : t("statuses.markedYellow");
}
