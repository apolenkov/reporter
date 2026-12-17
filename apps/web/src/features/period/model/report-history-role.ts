import type { Role } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";
import {
  isHead,
  isHeadLike,
  isLead as isLeadRole,
  isViewer,
} from "../../../shared/lib/auth/role-predicates";
import type { SearchScope } from "../../../shared/ui/search/search-input-utils";

// Search reach per role: a lead sees only their own sections, head-like roles
// see everything, and a viewer is confined to published, group-scoped content.
// A role with no history surface gets null and no search box at all.
export function historySearchScope(role: Role | null): SearchScope | null {
  if (isLeadRole(role)) return "mine";
  if (isHeadLike(role)) return "all";
  if (isViewer(role)) return "published";
  return null;
}

export function historySearchPlaceholder(role: Role | null, locale: AppLocale = "en"): string {
  const t = createTranslatorFor(locale, "adminPeriod");
  if (isLeadRole(role)) return t("history.searchMine");
  if (isViewer(role)) return t("history.searchPublished");
  return t("history.searchAll");
}

export function historySubtitle(role: Role | null, locale: AppLocale = "en"): string {
  const t = createTranslatorFor(locale, "adminPeriod");
  if (isLeadRole(role)) return t("history.subtitleLead");
  if (isHead(role)) return t("history.subtitleHead");
  if (isViewer(role)) return t("history.subtitleViewer");
  return t("history.subtitleDefault");
}
