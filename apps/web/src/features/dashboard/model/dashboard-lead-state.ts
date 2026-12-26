import type {
  ActivityLiveRow,
  ReportSectionReadModel,
  SectionReviewView,
  SubmissionDashboardRow,
  WeeklyReportReadModel,
} from "@weeklyreport/shared";
import { MS_PER_DAY, productStatusIn } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import type { LeadStatus } from "../../report-sections";
import { deriveLeadStatus, trafficToStageStatus } from "../../report-sections";
import { countActivityLiveContent, countSectionContent } from "./dashboard-counts";
import {
  type LeadInfo,
  type ProductStatus,
  reviewPresentation,
  type TrafficLight,
} from "./dashboard-lead-presentation";

const TRAFFIC_ICON: Record<ProductStatus, string> = {
  "on-track": "✓",
  blocked: "✕",
  "at-risk": "!",
};

export interface LeadBuildContext {
  readonly weeklyReport: WeeklyReportReadModel;
  readonly sectionByAuthor: ReadonlyMap<string, ReportSectionReadModel>;
  readonly activityByLead: ReadonlyMap<string, ActivityLiveRow>;
  readonly now: Date;
  readonly currentUserId?: string | undefined;
  readonly locale?: AppLocale | undefined;
  readonly pendingReopenLeadIds?: ReadonlySet<string> | undefined;
}

export interface LeadQueueState {
  readonly section: ReportSectionReadModel | undefined;
  readonly activity: ActivityLiveRow | undefined;
  readonly contentCount: number;
  readonly status: LeadStatus;
  readonly reviews: readonly SectionReviewView[];
  readonly review: Pick<LeadInfo, "reviewState" | "reviewLabel">;
  readonly editable: boolean;
  readonly remindersEnabled: boolean;
  readonly lastEditAt: Date | null;
  readonly isStale: boolean;
  readonly reviewer: boolean;
  readonly canReview: boolean;
  readonly trafficLights: readonly TrafficLight[];
}

// The lead's own section only: the portfolio status of a shared product also
// carries what a co-author reported.
function trafficLightsForLead(
  section: ReportSectionReadModel | undefined,
): readonly TrafficLight[] {
  if (section === undefined) return [];
  return section.projects
    .map((product) => productStatusIn(section, product).status)
    .filter((status): status is NonNullable<typeof status> => status !== null)
    .map((status) => {
      const presentation = trafficToStageStatus(status);
      const normalized: ProductStatus =
        presentation === "blocked" || presentation === "at-risk" ? presentation : "on-track";
      return { status: normalized, icon: TRAFFIC_ICON[normalized] };
    });
}

function leadContentCount(
  section: ReportSectionReadModel | undefined,
  activity: ActivityLiveRow | undefined,
): number {
  return Math.max(section ? countSectionContent(section) : 0, countActivityLiveContent(activity));
}

interface LeadSources {
  readonly section: ReportSectionReadModel | undefined;
  readonly activity: ActivityLiveRow | undefined;
  readonly contentCount: number;
}

function leadStatus(
  row: SubmissionDashboardRow,
  { section, activity, contentCount }: LeadSources,
): LeadStatus {
  return deriveLeadStatus({
    sectionStatus: section?.status ?? activity?.status ?? row.status,
    contentCount,
  });
}

interface LeadProgress {
  readonly editable: boolean;
  readonly status: LeadStatus;
}

function leadIsStale(
  { editable, status }: LeadProgress,
  lastEditAt: Date | null,
  now: Date,
): boolean {
  if (!editable || status === "submitted") return false;
  return lastEditAt === null || now.getTime() - lastEditAt.getTime() > MS_PER_DAY;
}

function leadCanReview(
  { editable, status }: LeadProgress,
  reviewer: boolean,
  reviewState: LeadInfo["reviewState"],
): boolean {
  return editable && status === "submitted" && reviewer && reviewState !== "approved";
}

export function deriveLeadQueueState(
  row: SubmissionDashboardRow,
  context: LeadBuildContext,
): LeadQueueState {
  const section = context.sectionByAuthor.get(row.leadId);
  const activity = context.activityByLead.get(row.leadId);
  const contentCount = leadContentCount(section, activity);
  const status = leadStatus(row, { section, activity, contentCount });
  const reviews = section?.reviews ?? [];
  const review = reviewPresentation(reviews, context.locale, status);
  const editable = ["open", "reopened"].includes(context.weeklyReport.periodStatus);
  const lastEditAt = activity?.lastEditAt ?? null;
  const reviewer = Boolean(section?.canReview);

  return {
    section,
    activity,
    contentCount,
    status,
    reviews,
    review,
    editable,
    remindersEnabled: context.weeklyReport.activeDeadlineReminderRuleId !== null,
    lastEditAt,
    isStale: leadIsStale({ editable, status }, lastEditAt, context.now),
    reviewer,
    canReview: leadCanReview({ editable, status }, reviewer, review.reviewState),
    trafficLights: trafficLightsForLead(section),
  };
}
