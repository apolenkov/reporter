import type { Escalation } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";

/** Text of an escalation: its record's own text, or the red roll-up sentence. */
export function escalationText(escalation: Escalation, locale: AppLocale): string {
  return escalation.type === "at_risk"
    ? createTranslatorFor(locale, "common")("statuses.redWithoutBlocker")
    : escalation.description;
}
