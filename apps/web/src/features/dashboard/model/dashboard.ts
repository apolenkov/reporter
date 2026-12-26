// Deadline comes only from weeklyReport.deadline — never infer from
// periodEnd (period can stay open after the reporting deadline).

import type {
  ActivityLiveResponse,
  ReportProgress,
  SubmissionDashboardRow,
  WeeklyReportReadModel,
} from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import {
  type BlockedAtRiskItem,
  escalationToBlockedItem,
  riskTargets,
} from "./dashboard-escalations";
import { buildKpiData, includesDraftSections, type KpiData } from "./dashboard-kpi";
import type { LeadInfo } from "./dashboard-lead-presentation";
import { buildLeadInfos } from "./dashboard-leads";

export type { BlockedAtRiskItem } from "./dashboard-escalations";
export type { KpiData } from "./dashboard-kpi";
export type { LeadInfo, LeadSignal } from "./dashboard-lead-presentation";

// ---- Composer ----

export interface MapWeeklyDashboardArgs {
  readonly weeklyReport: WeeklyReportReadModel;
  // Override `now` for deterministic deadline tests.
  readonly now?: Date;
  readonly locale?: AppLocale | undefined;
}

export interface MapReviewDashboardArgs {
  readonly review?: readonly SubmissionDashboardRow[];
  readonly weeklyReport: WeeklyReportReadModel;
  readonly activity?: ActivityLiveResponse;
  // Override `now` for deterministic queue freshness and ordering tests.
  readonly now?: Date;
  readonly currentUserId?: string;
  readonly locale?: AppLocale | undefined;
  readonly pendingReopenLeadIds?: ReadonlySet<string> | undefined;
}

interface MappedDashboard {
  readonly kpi: KpiData;
  readonly leads: readonly LeadInfo[];
  readonly blockedAtRisk: readonly BlockedAtRiskItem[];
  readonly pendingLeads: readonly string[];
}

export type MappedWeeklyDashboard = Pick<MappedDashboard, "kpi" | "blockedAtRisk">;

export type MappedReviewDashboard = Pick<MappedDashboard, "leads" | "pendingLeads"> & {
  readonly groupProgress: ReportProgress | null;
};

// The list holds recorded risks only. A mark without a risk is a note on the
// product's card here and a separate number in the KPI card.
function mapBlockedAtRisk(
  weeklyReport: WeeklyReportReadModel,
  locale: AppLocale,
): readonly BlockedAtRiskItem[] {
  const nextRiskId = riskTargets(weeklyReport.leadSections);
  const marks = new Map(
    weeklyReport.escalations.flatMap((e) =>
      e.type === "unbacked_mark" ? [[e.productId, e.mark] as const] : [],
    ),
  );
  const includesDrafts = includesDraftSections(weeklyReport);
  return weeklyReport.escalations.flatMap((e) => {
    if (e.type === "unbacked_mark") return [];
    const unbackedMark = marks.get(e.productId);
    const item = {
      ...escalationToBlockedItem(e, locale),
      includesDrafts,
      reportId: weeklyReport.reportId,
      riskId: nextRiskId(e),
    };
    return [unbackedMark ? { ...item, unbackedMark } : item];
  });
}

export function mapWeeklyDashboardData({
  weeklyReport,
  now = new Date(),
  locale = "en",
}: MapWeeklyDashboardArgs): MappedWeeklyDashboard {
  const blockedAtRisk = mapBlockedAtRisk(weeklyReport, locale);
  return {
    kpi: buildKpiData(weeklyReport, { now, blockedAtRisk, locale }),
    blockedAtRisk,
  };
}

export function mapReviewDashboardData({
  review,
  weeklyReport,
  activity,
  now = new Date(),
  currentUserId,
  locale = "en",
  pendingReopenLeadIds,
}: MapReviewDashboardArgs): MappedReviewDashboard {
  const leads = buildLeadInfos({
    review,
    weeklyReport,
    now,
    locale,
    ...(activity ? { activity } : {}),
    ...(currentUserId ? { currentUserId } : {}),
    ...(pendingReopenLeadIds ? { pendingReopenLeadIds } : {}),
  });
  return {
    leads,
    pendingLeads: leads.filter((lead) => lead.status === "pending").map((lead) => lead.name),
    groupProgress:
      review === undefined || activity === undefined
        ? null
        : {
            submitted: leads.filter((lead) => lead.status === "submitted").length,
            total: leads.length,
          },
  };
}
