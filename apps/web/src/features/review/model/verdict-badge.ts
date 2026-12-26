import type { ReviewVerdict, SectionReviewView } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import type { AppTranslator } from "../../../i18n/provider";
import { createTranslatorFor } from "../../../i18n/translate";

export type VerdictBadge =
  | { kind: "changes"; label: string }
  | { kind: "approved"; label: string }
  | { kind: "awaiting"; label: string }
  | { kind: "none"; label: string };

// Only a submitted section can be a correction. A current verdict wins over its history.
export function resolveBadge(
  reviews: readonly SectionReviewView[],
  locale: AppLocale = "en",
  status?: "submitted" | "draft",
): VerdictBadge {
  const t = createTranslatorFor(locale, "leadRecords");
  const current = reviews.filter((review) => review.isCurrent);
  if (current.some((review) => review.verdict === "changes_requested")) {
    return { kind: "changes", label: t("review.verdict.changes") };
  }
  if (current.some((review) => review.verdict === "approved")) {
    return { kind: "approved", label: t("review.verdict.approved") };
  }
  if (status === "submitted" && reviews.some((review) => review.verdict === "changes_requested")) {
    return { kind: "awaiting", label: t("review.verdict.corrected") };
  }
  if (reviews.length > 0) {
    return { kind: "awaiting", label: t("review.verdict.awaiting") };
  }
  return { kind: "none", label: t("review.verdict.none") };
}

// A changes-requested verdict that unsubmitted the section outranks the plain
// verdict copy — the lead getting the section back is the newsworthy part.
export function verdictToastMessage(
  result: { unsubmitted: boolean; verdict: ReviewVerdict },
  t: AppTranslator<"leadRecords">,
): string {
  if (result.unsubmitted) {
    return t("review.verdict.toastUnsubmitted");
  }
  return result.verdict === "approved"
    ? t("review.verdict.toastApproved")
    : t("review.verdict.toastChanges");
}
