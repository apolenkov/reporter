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

interface DeadlineLabelInput {
  readonly isEditablePeriod: boolean;
  readonly deadline: Date | null;
  readonly now: Date;
}

function deadlineLabelFor(
  { isEditablePeriod, deadline, now }: DeadlineLabelInput,
  locale: AppLocale,
): string {
  const t = createTranslatorFor(locale, "headDashboard");
  if (!isEditablePeriod) return t("kpi.deadlineClosed");
  if (deadline === null) return t("kpi.deadlineNone");
  return formatRelativeDeadline(deadline, now, locale);
}

function deadlineFields(
  weeklyReport: WeeklyReportReadModel,
  now: Date,
  locale: AppLocale,
): Pick<KpiData, "deadlineLabel" | "deadlineTime"> {
  const isEditablePeriod =
    weeklyReport.periodStatus === "open" || weeklyReport.periodStatus === "reopened";
  // A cleared deadline is an explicit state, not a countdown of zero.
  const deadlineLabel = deadlineLabelFor(
    { isEditablePeriod, deadline: weeklyReport.deadline, now },
    locale,
  );
  const deadlineTime =
    weeklyReport.deadline === null
      ? "—"
      : formatOrganizationMoment(
          weeklyReport.deadline,
          weeklyReport.organizationTimeZone ?? "UTC",
          locale,
        );
  return { deadlineLabel, deadlineTime };
}

type SubmissionFigures = Pick<
  KpiData,
  "submitted" | "total" | "pendingCount" | "groupSubmitted" | "groupTotal" | "groupPendingCount"
>;

function submissionFigures(weeklyReport: WeeklyReportReadModel): SubmissionFigures {
  const submitted = weeklyReport.submissionCount;
  const total = weeklyReport.totalLeads;
  // Same scope as submitted/total, so the card always adds up.
  const pendingCount = Math.max(0, total - submitted);
  const groupSections = weeklyReport.leadSections;
  const groupSubmitted = groupSections.filter((section) => section.status === "submitted").length;
  const groupTotal = groupSections.length;
  const groupPendingCount = Math.max(0, groupTotal - groupSubmitted);

  return { submitted, total, pendingCount, groupSubmitted, groupTotal, groupPendingCount };
}

type IssueFigures = Pick<
  KpiData,
  "blockedCount" | "atRiskCount" | "issueProductCount" | "markedProductCount"
>;

function issueFigures(
  weeklyReport: WeeklyReportReadModel,
  blockedAtRisk: readonly BlockedAtRiskItem[],
): IssueFigures {
  // Counted from the rows the Blocked & At Risk list renders, so the card and
  // the list never disagree (R77).
  const blockedCount = blockedAtRisk.filter((item) => item.severity === "blocked").length;
  const atRiskCount = blockedAtRisk.length - blockedCount;
  return {
    blockedCount,
    atRiskCount,
    issueProductCount: new Set(blockedAtRisk.map(({ productId }) => productId)).size,
    markedProductCount: weeklyReport.escalations.filter(({ type }) => type === "unbacked_mark")
      .length,
  };
}

function productDecisionCount(weeklyReport: WeeklyReportReadModel): number {
  // The portfolio KPI stays product-only — count
  // product-parented decisions so activity decisions never inflate the KPI.
  return weeklyReport.leadSections.reduce(
    (sum, section) => sum + section.decisions.filter((d) => d.productId != null).length,
    0,
  );
}

interface KpiContext {
  readonly now: Date;
  readonly blockedAtRisk: readonly BlockedAtRiskItem[];
  readonly locale?: AppLocale | undefined;
}

export function buildKpiData(
  weeklyReport: WeeklyReportReadModel,
  { now, blockedAtRisk, locale = "en" }: KpiContext,
): KpiData {
  return {
    ...submissionFigures(weeklyReport),
    groupScopeVisible: true,
    ...deadlineFields(weeklyReport, now, locale),
    ...issueFigures(weeklyReport, blockedAtRisk),
    includesDrafts: includesDraftSections(weeklyReport),
    decisionCount: productDecisionCount(weeklyReport),
  };
}
