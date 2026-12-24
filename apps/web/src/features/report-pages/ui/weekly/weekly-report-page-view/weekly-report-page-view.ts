import type { PeriodStatus, WeeklyReportReadModel } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../../i18n/config";
import { isHeadLike, isLead } from "../../../../../shared/lib/auth/role-predicates";
import { joinPeriodLabel } from "../../../../../shared/lib/format/format-date";
import {
  type LeadOverviewRow,
  mapWeeklyReport,
  mapWeeklyReportLeadGroups,
  mapWeeklyReportLeadOverview,
  reportHasContent,
  type ReportPeriod,
  type WeeklyPortfolioProduct,
  type WeeklyProductReport,
} from "../../../../report-sections";
import {
  buildReviewModel,
  type CurrentRole,
  isReviewEnabled,
  isSubmittedReviewableSection,
  type ReviewModel,
} from "../../../../review";
import {
  type AccordionModel,
  buildAccordionModel,
  type LeadGroup,
  withDraftNotes,
} from "../weekly-report-content/weekly-report-page-helpers";

export interface WeeklyReportPageView {
  readonly currentRole: CurrentRole;
  readonly canMutatePeriod: boolean;
  readonly canExportPdf: boolean;
  readonly periodId: string;
  readonly reportId: string;
  readonly periodStatus: PeriodStatus;
  readonly archived: boolean;
  readonly periodLabel: string;
  readonly periods: ReportPeriod[];
  readonly submitted: number;
  readonly total: number;
  readonly pendingCount: number;
  readonly portfolio: WeeklyPortfolioProduct[];
  /** Every product with drafts counted in, whatever the section filter shows. */
  readonly allProducts: WeeklyProductReport[];
  readonly leadOverviewRows: LeadOverviewRow[];
  readonly reviewModel: ReviewModel;
  readonly accordion: AccordionModel;
  readonly reviewEnabled: boolean;
  readonly canReviewAny: boolean;
  readonly submittedOnly: boolean;
  readonly activitySections: WeeklyReportReadModel["leadSections"];
  readonly focusedProductId: string | undefined;
  readonly scrollTargetProductId: string | undefined;
  readonly hasAnyContent: boolean;
  readonly canPublishReport: boolean;
  readonly showPublishHint: boolean;
  /** What publishing leaves out across every group; absent when the reader cannot publish. */
  readonly publicationOmissions: WeeklyReportReadModel["publicationOmissions"];
  /** Approvals and pending return requests across every group, under the same condition. */
  readonly publicationReadiness: WeeklyReportReadModel["publicationReadiness"];
  /** Unfinished risks and decisions left out of the sections on screen. */
  readonly shownRecordOmissions: WeeklyReportReadModel["recordOmissions"];
}

// A section cannot be submitted while it holds an unfinished record and is
// read-only afterwards, so the submitted-only view leaves nothing out.
const NOTHING_OMITTED = { risks: 0, decisions: 0, unknown: false } as const;

type MappedWeeklyReport = ReturnType<typeof mapWeeklyReport>;

interface ReviewSurfaceParams {
  readonly scope: "product" | "lead";
  readonly currentRole: CurrentRole;
  readonly currentUserId: string | null;
  readonly focusedAuthorId: string | null;
  readonly submissionFilter: "submitted" | "all";
  readonly onReviewMutated: () => void;
  readonly locale: AppLocale;
}

// Reviewer surface + accordion. The submission filter is effective only when
// review is enabled; the accordion may narrow to submitted-only while
// header/portfolio/period nav stay on full truth.
function deriveReviewSurface(
  reportData: WeeklyReportReadModel,
  view: MappedWeeklyReport,
  params: ReviewSurfaceParams,
) {
  const { scope } = params;
  const currentRole = view.period.archived ? null : params.currentRole;
  // Reviewer surface only for access-holders on a live (non-published) period.
  const reviewModel = buildReviewModel(reportData, {
    currentRole,
    periodStatus: view.period.periodStatus,
    currentUserId: params.currentUserId,
    onMutated: params.onReviewMutated,
  });
  // By-lead groups only in "lead" scope; overview rows always from FULL groups
  // so the band shows every section while the filter narrows the accordion.
  const fullLeadGroups: LeadGroup[] =
    scope === "lead" ? mapWeeklyReportLeadGroups(reportData, params.locale) : [];
  const reviewEnabled = isReviewEnabled(currentRole, view.period.periodStatus);
  const submittedOnly = reviewEnabled && params.submissionFilter === "submitted";

  return {
    reviewModel,
    leadOverviewRows: mapWeeklyReportLeadOverview(fullLeadGroups),
    reviewEnabled,
    submittedOnly,
    // Read|Review offered only when the caller can act on ≥1 section (server-stamped).
    canReviewAny: reviewModel.sections.some(isSubmittedReviewableSection),
    accordion: buildAccordionModel({
      reportData,
      scope,
      submittedOnly,
      fullProducts: view.products,
      fullLeadGroups,
      focusedAuthorId: params.focusedAuthorId,
      locale: params.locale,
    }),
  };
}

// The focused author's first product WITH content — the same content filter the
// scroll target uses, so an empty product never steals focus.
function resolveFocusedProductId(
  products: MappedWeeklyReport["products"],
  focusedAuthorId: string | null,
): string | undefined {
  if (!focusedAuthorId) return undefined;
  return products.find(
    (report) => report.authorIds.includes(focusedAuthorId) && reportHasContent(report),
  )?.id;
}

// Standalone fallback nav (no shell toolbar): single inert active period.
// Shell-composed head toolbar supplies the multi-period combobox via slot.
function buildFallbackPeriodNav(period: MappedWeeklyReport["period"]): ReportPeriod[] {
  return [
    {
      id: period.id,
      periodStart: period.periodStart,
      weekLabel: period.weekLabel,
      dateRange: period.dateRange,
      isCurrent: period.isCurrent,
      periodState: period.periodState,
    },
  ];
}

function derivePeriodFacet(period: MappedWeeklyReport["period"], locale: AppLocale) {
  return {
    periodId: period.id,
    reportId: period.reportId,
    periodStatus: period.periodStatus,
    archived: period.archived,
    periodLabel: joinPeriodLabel(period.weekLabel, period.dateRange, locale),
    periods: buildFallbackPeriodNav(period),
  };
}

function deriveProgressFacet(view: MappedWeeklyReport) {
  const submitted = view.submissionCount;
  const total = view.totalLeads;
  return { submitted, total, pendingCount: Math.max(0, total - submitted) };
}

function deriveRoleFacet(
  currentRole: CurrentRole,
  periodStatus: PeriodStatus,
  canPublishReport: boolean,
) {
  const canMutatePeriod = isHeadLike(currentRole);
  return {
    currentRole,
    canMutatePeriod,
    // Export is available to every report-viewing role except lead.
    canExportPdf: currentRole !== null && !isLead(currentRole),
    canPublishReport,
    // Publish hint for head-like roles while unpublished and not yet publishable.
    showPublishHint: canMutatePeriod && !canPublishReport && periodStatus !== "published",
  };
}

// Pure view-model from a loaded active report (scope, review gating, filter, focus).
export function buildWeeklyReportPageView(
  reportData: WeeklyReportReadModel,
  params: {
    readonly scope: "product" | "lead";
    readonly currentRole: CurrentRole;
    readonly currentUserId: string | null;
    readonly focusedAuthorId: string | null;
    readonly submissionFilter: "submitted" | "all";
    readonly onReviewMutated: () => void;
    readonly locale?: AppLocale | undefined;
  },
): WeeklyReportPageView {
  const locale = params.locale ?? "en";
  const view = mapWeeklyReport(reportData, locale);
  const reviewSurface = deriveReviewSurface(reportData, view, { ...params, locale });
  const progress = deriveProgressFacet(view);
  // Empty-state uses full content; submission alone is the publish precondition.
  const hasAnyContent = reviewSurface.accordion.hasAnyContent;
  const visibleProducts =
    params.scope === "product"
      ? reviewSurface.accordion.products
      : (reviewSurface.accordion.leadGroups.find((group) => group.id === params.focusedAuthorId)
          ?.products ?? []);
  const focusedProductId = resolveFocusedProductId(visibleProducts, params.focusedAuthorId);

  return {
    ...deriveRoleFacet(params.currentRole, view.period.periodStatus, progress.submitted > 0),
    ...derivePeriodFacet(view.period, locale),
    ...progress,
    ...reviewSurface,
    allProducts: view.products,
    portfolio: reviewSurface.reviewEnabled
      ? withDraftNotes(view.portfolio, reportData, locale)
      : view.portfolio,
    activitySections: reportData.leadSections,
    publicationOmissions: reportData.publicationOmissions,
    publicationReadiness: reportData.publicationReadiness,
    shownRecordOmissions: reviewSurface.submittedOnly
      ? NOTHING_OMITTED
      : reportData.recordOmissions,
    focusedProductId,
    // Same content filter as focusedProductId (reportHasContent).
    scrollTargetProductId: focusedProductId,
    hasAnyContent,
  };
}
