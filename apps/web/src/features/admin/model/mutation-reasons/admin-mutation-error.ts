import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { formatClientErrorMessage } from "../../../../shared/lib/errors/client-error-reporting";

// Server rule refusals are fixed, curated English messages on BAD_REQUEST;
// map them to the screen language instead of the generic invalid-link text.
const RULE_REASON_KEYS = {
  "You cannot deactivate, delete, or remove the admin role from your own account. Ask another administrator.":
    "mutationReasons.selfLockout",
  "Only users with the lead role can be attached to an activity.": "mutationReasons.leadRoleOnly",
  "Cannot attach a lead to an archived activity.": "mutationReasons.archivedActivity",
  "The lead belongs to another reporting group than this activity.":
    "mutationReasons.otherGroupLead",
} as const;

type RuleReasonMessage = keyof typeof RULE_REASON_KEYS;

export function formatAdminMutationError(
  prefix: string,
  error: unknown,
  locale: AppLocale = "en",
): string {
  const message = error instanceof Error ? error.message : "";
  if (Object.hasOwn(RULE_REASON_KEYS, message)) {
    const t = createTranslatorFor(locale, "adminCore");
    return `${prefix}: ${t(RULE_REASON_KEYS[message as RuleReasonMessage])}`;
  }
  return formatClientErrorMessage(prefix, error, locale);
}
