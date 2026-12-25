import type {
  ActivityLiveResponse,
  ActivityLiveRow,
  ReportSectionReadModel,
  SubmissionDashboardRow,
  WeeklyReportReadModel,
} from "@weeklyreport/shared";
import { MS_PER_DAY, productStatusIn, shortNameFromName } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { toIsoDateString } from "../../../shared/lib/format/format-date";
import { initialsFromName } from "../../../shared/lib/format/user-initials";
import { countActivityRecords, countProductRecords, productColumnCounts } from "./dashboard-counts";
import {
  attentionLabel,
  type LeadInfo,
  leadSignal,
  type MarkedProduct,
} from "./dashboard-lead-presentation";
import { compareLeadPriority, queuePriority } from "./dashboard-lead-priority";
import { buildDashboardLeadRows } from "./dashboard-lead-rows";
import {
  deriveLeadQueueState,
  type LeadBuildContext,
  type LeadQueueState,
} from "./dashboard-lead-state";

interface BuildLeadInfosArgs {
  readonly review?: readonly SubmissionDashboardRow[] | undefined;
  readonly weeklyReport: WeeklyReportReadModel;
  readonly activity?: ActivityLiveResponse | undefined;
  readonly now: Date;
  readonly currentUserId?: string | undefined;
  readonly locale?: AppLocale | undefined;
  readonly pendingReopenLeadIds?: ReadonlySet<string> | undefined;
}

// No status counts these products, so the row names them itself.
function markedProductsOf(section: ReportSectionReadModel | undefined): readonly MarkedProduct[] {
  if (section === undefined) return [];
  return section.projects.flatMap((product) => {
    const { unbackedMark } = productStatusIn(section, product);
    return unbackedMark === null
      ? []
      : [{ id: product.projectId, name: product.projectName, mark: unbackedMark }];
  });
}

function sectionIdentity(
  section: ReportSectionReadModel | undefined,
  activity: ActivityLiveRow | undefined,
): Partial<Pick<LeadInfo, "reportSectionId" | "version">> {
  const reportSectionId = section?.reportSectionId ?? activity?.reportSectionId;
  return {
    ...(reportSectionId ? { reportSectionId } : {}),
    ...(section ? { version: section.version } : {}),
  };
}

function leadActions(state: LeadQueueState): LeadInfo["actions"] {
  return {
    canOpen: state.contentCount > 0,
    canRemind: state.editable && state.status !== "submitted" && state.remindersEnabled,
    canReview: state.canReview,
    canRequestChanges: state.editable && state.status === "submitted" && state.reviewer,
    canRevoke: state.editable && state.status === "submitted" && state.section !== undefined,
  };
}

function deadlinePassedFor(state: LeadQueueState, deadline: Date | null, now: Date): boolean {
  if (!state.editable || state.status === "submitted" || deadline === null) return false;
  return deadline.getTime() <= now.getTime();
}

type Lateness = Pick<LeadInfo, "missedDays" | "lateDays">;

const NO_LATENESS: Lateness = { missedDays: null, lateDays: null };

// A reopened period and a returned section have lost the first submission time
// on the server, so an on-time reporter cannot be told from a late one there.
// A published period carries no deadline note at all.
// Days also wait for a live row that agrees with the section: a missing or stale
// row cannot rule out that the section was sent back.
function latenessKnown(state: LeadQueueState, context: LeadBuildContext): boolean {
  const { activity, section } = state;
  return (
    context.weeklyReport.periodStatus === "open" &&
    activity?.status === (section?.status ?? "draft") &&
    activity.returned !== true
  );
}

// One rule for both notes: a started day counts as a whole one.
function startedDays(deadline: Date, moment: Date): number {
  return Math.max(1, Math.ceil((moment.getTime() - deadline.getTime()) / MS_PER_DAY));
}

function missedDaysFor(state: LeadQueueState, deadline: Date, now: Date): number | null {
  return deadlinePassedFor(state, deadline, now) ? startedDays(deadline, now) : null;
}

function lateDaysFor(deadline: Date, submittedAt: Date | null): number | null {
  if (submittedAt === null || submittedAt.getTime() <= deadline.getTime()) return null;
  return startedDays(deadline, submittedAt);
}

// A submitted section can only be late, an unsubmitted one can only be missing.
function deadlineLateness(
  state: LeadQueueState,
  context: LeadBuildContext,
  submittedAt: Date | null,
): Lateness {
  const { deadline } = context.weeklyReport;
  if (deadline === null || !latenessKnown(state, context)) return NO_LATENESS;
  return state.status === "submitted"
    ? { missedDays: null, lateDays: lateDaysFor(deadline, submittedAt) }
    : { missedDays: missedDaysFor(state, deadline, context.now), lateDays: null };
}

type SectionContent = Pick<LeadInfo, "reportContentCount" | "activityCount" | "submittedAtLabel"> &
  ReturnType<typeof productColumnCounts>;

function sectionContent(section: ReportSectionReadModel | undefined): SectionContent {
  const submittedAt = section?.submittedAt;
  return {
    reportContentCount: section ? countProductRecords(section) : 0,
    ...productColumnCounts(section),
    activityCount: section ? countActivityRecords(section) : 0,
    submittedAtLabel: submittedAt ? toIsoDateString(submittedAt) : null,
  };
}

type LeadPerson = Pick<
  LeadInfo,
  "id" | "initials" | "name" | "role" | "requestsReopen" | "isCurrentUser" | "productCount"
>;

function leadPerson(row: SubmissionDashboardRow, context: LeadBuildContext): LeadPerson {
  return {
    id: row.leadId,
    initials: initialsFromName(row.leadName),
    name: shortNameFromName(row.leadName),
    role: row.role,
    requestsReopen: context.pendingReopenLeadIds?.has(row.leadId) ?? false,
    isCurrentUser: context.currentUserId === row.leadId,
    productCount: row.projectNames.length,
  };
}

function buildLeadInfo(row: SubmissionDashboardRow, context: LeadBuildContext): LeadInfo {
  const state = deriveLeadQueueState(row, context);
  const markedProducts = markedProductsOf(state.section);
  const submittedAt = state.activity?.submittedAt ?? state.section?.submittedAt ?? row.submittedAt;
  return {
    ...leadPerson(row, context),
    status: state.status,
    trafficLights: [...state.trafficLights],
    signal: leadSignal(state.trafficLights),
    deadlinePassed: deadlinePassedFor(state, context.weeklyReport.deadline, context.now),
    ...deadlineLateness(state, context, submittedAt ?? null),
    lastEditAt: state.lastEditAt,
    submittedAt,
    isStale: state.isStale,
    ...sectionContent(state.section),
    ...sectionIdentity(state.section, state.activity),
    reviews: state.reviews,
    ...state.review,
    attentionLabel: attentionLabel(state.trafficLights, context.locale, markedProducts.length),
    markedProducts,
    reminderRuleId: context.weeklyReport.activeDeadlineReminderRuleId,
    actions: leadActions(state),
    priority: queuePriority({
      reviewState: state.review.reviewState,
      canReview: state.canReview,
      isStale: state.isStale,
      status: state.status,
    }),
  };
}

export function buildLeadInfos({
  review,
  weeklyReport,
  activity,
  now,
  currentUserId,
  locale = "en",
  pendingReopenLeadIds,
}: BuildLeadInfosArgs): readonly LeadInfo[] {
  const context: LeadBuildContext = {
    weeklyReport,
    sectionByAuthor: new Map(
      weeklyReport.leadSections.map((section) => [section.authorId, section]),
    ),
    activityByLead: new Map((activity?.rows ?? []).map((row) => [row.leadId, row])),
    now,
    ...(currentUserId ? { currentUserId } : {}),
    ...(pendingReopenLeadIds ? { pendingReopenLeadIds } : {}),
    locale,
  };
  const leads = buildDashboardLeadRows({
    review,
    weeklyReport,
    activity,
  }).map((row) => buildLeadInfo(row, context));
  return leads.toSorted(compareLeadPriority);
}

export type PrimaryAction = "open" | "remind" | "review" | "none";

export function primaryAction(lead: LeadInfo): PrimaryAction {
  if (lead.actions.canReview) return "review";
  if (lead.actions.canOpen) return "open";
  if (lead.actions.canRemind) return "remind";
  return "none";
}
