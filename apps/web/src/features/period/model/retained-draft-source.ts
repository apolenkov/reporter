import type { RetainedReadOnlyReason } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";

const REASON_KEY: Record<
  RetainedReadOnlyReason,
  | "retainedDrafts.reasonPublished"
  | "retainedDrafts.reasonArchived"
  | "retainedDrafts.reasonNotCurrent"
  | "retainedDrafts.reasonReopened"
> = {
  published: "retainedDrafts.reasonPublished",
  archived: "retainedDrafts.reasonArchived",
  "not-current": "retainedDrafts.reasonNotCurrent",
  reopened: "retainedDrafts.reasonReopened",
};

export function retainedDraftSourceReason(
  reason: RetainedReadOnlyReason,
  locale: AppLocale = "en",
): string {
  return createTranslatorFor(locale, "leadPeriod")(REASON_KEY[reason]);
}
