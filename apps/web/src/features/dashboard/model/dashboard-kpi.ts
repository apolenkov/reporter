import type { WeeklyReportReadModel } from "@weeklyreport/shared";
import { formatOrganizationMoment, HOURS_PER_DAY, MS_PER_HOUR } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";
import type { BlockedAtRiskItem } from "./dashboard-escalations";

export interface KpiData {
  readonly submitted: number;
  readonly total: number;
  readonly pendingCount: number;
  readonly groupSubmitted: number;
  readonly groupTotal: number;
  readonly groupPendingCount: number;
  // Hidden while group progress has not loaded or the user has no group.
  readonly groupScopeVisible?: boolean | undefined;
  readonly deadlineLabel: string;
  readonly deadlineTime: string;
  readonly blockedCount: number;
  readonly atRiskCount: number;
  readonly issueProductCount: number;
  // Products marked red or yellow without a risk; part of no other count.
  readonly markedProductCount: number;
  // The counts cover draft sections as well as submitted ones.
  readonly includesDrafts: boolean;
  readonly decisionCount: number;
}

// Whether a figure built from these sections counts unfinished ones too.
export function includesDraftSections(weeklyReport: WeeklyReportReadModel): boolean {
  return weeklyReport.leadSections.some(({ status }) => status === "draft");
}

function formatRelativeDeadline(deadline: Date, now: Date, locale: AppLocale): string {
  const t = createTranslatorFor(locale, "headDashboard");
  const diffMs = deadline.getTime() - now.getTime();
  if (diffMs <= 0) return t("kpi.deadlinePast");
  const totalHours = Math.floor(diffMs / MS_PER_HOUR);
  const days = Math.floor(totalHours / HOURS_PER_DAY);
  const hours = totalHours - days * HOURS_PER_DAY;
  if (days > 0) return t("kpi.deadlineDaysHours", { days, hours });
  return t("kpi.deadlineHours", { hours });
}

function deadlineLabelFor(
  isEditablePeriod: boolean,
  deadline: Date | null,
  now: Date,
  locale: AppLocale,
): string {
  const t = createTranslatorFor(locale, "headDashboard");
  if (!isEditablePeriod) return t("kpi.deadlineClosed");
  if (deadline === null) return t("kpi.deadlineNone");
  return formatRelativeDeadline(deadline, now, locale);
}

export function buildKpiData(
  weeklyReport: WeeklyReportReadModel,
  now: Date,
  blockedAtRisk: readonly BlockedAtRiskItem[],
  locale: AppLocale = "en",
): KpiData {
  const submitted = weeklyReport.submissionCount;
  const total = weeklyReport.totalLeads;
  // Same scope as submitted/total, so the card always adds up.
  const pendingCount = Math.max(0, total - submitted);
  const groupSections = weeklyReport.leadSections;
  const groupSubmitted = groupSections.filter((section) => section.status === "submitted").length;
  const groupTotal = groupSections.length;
  const groupPendingCount = Math.max(0, groupTotal - groupSubmitted);

  // Counted from the rows the Blocked & At Risk list renders, so the card and
  // the list never disagree (R77).
  const blockedCount = blockedAtRisk.filter((item) => item.severity === "blocked").length;
  const atRiskCount = blockedAtRisk.length - blockedCount;
  // The portfolio KPI stays product-only — count
  // product-parented decisions so activity decisions never inflate the KPI.
  const decisionCount = weeklyReport.leadSections.reduce(
    (sum, section) => sum + section.decisions.filter((d) => d.productId != null).length,
    0,
  );

  const isEditablePeriod =
    weeklyReport.periodStatus === "open" || weeklyReport.periodStatus === "reopened";
  // A cleared deadline is an explicit state, not a countdown of zero.
  const deadlineLabel = deadlineLabelFor(isEditablePeriod, weeklyReport.deadline, now, locale);
  const deadlineTime =
    weeklyReport.deadline === null
      ? "—"
      : formatOrganizationMoment(
          weeklyReport.deadline,
          weeklyReport.organizationTimeZone ?? "UTC",
          locale,
        );

  return {
    submitted,
    total,
    pendingCount,
    groupSubmitted,
    groupTotal,
    groupPendingCount,
    groupScopeVisible: true,
    deadlineLabel,
    deadlineTime,
    blockedCount,
    atRiskCount,
    issueProductCount: new Set(blockedAtRisk.map(({ productId }) => productId)).size,
    markedProductCount: weeklyReport.escalations.filter(({ type }) => type === "unbacked_mark")
      .length,
    includesDrafts: includesDraftSections(weeklyReport),
    decisionCount,
  };
}
