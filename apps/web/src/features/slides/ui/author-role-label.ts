import { type Role, ROLE_LABEL } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";

function isRole(role: string): role is Role {
  return Object.hasOwn(ROLE_LABEL, role);
}

/** Visible name of an author's stored role; unknown values pass through. */
export function authorRoleLabel(role: string, locale: AppLocale = "en"): string {
  return isRole(role) ? createTranslatorFor(locale, "common")(`roles.${role}`) : role;
}
