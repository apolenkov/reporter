import {
  buildEscalationsFromReadSections,
  buildPortfolioProductsFromSnapshotSections,
  type ReportSectionReadModel,
  type ReportSectionStatus,
  trafficLightToCanonical,
  type WeeklyReportReadModel,
} from "@weeklyreport/shared";

import type { AppLocale } from "../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../i18n/translate";
import { getClientErrorDetails } from "../../../../../shared/lib/errors/client-error-reporting";
import { statusLabel } from "../../../../../shared/lib/status/status-presentation";
import {
  mapWeeklyReport,
  mapWeeklyReportLeadGroups,
  reportHasContent,
  type WeeklyPortfolioProduct,
  type WeeklyProductReport,
} from "../../../../report-sections";

export type TerminalNotice = "not-found" | "no-period";

// Terminal display after loading: invalid-link (400/404) or no active period.
// A transient failure (5xx/network) is not terminal: the page offers a retry.
export function resolveTerminalNotice(query: {
  readonly isError: boolean;
  readonly error: unknown;
  readonly data: { readonly status: string } | undefined;
}): TerminalNotice | null {
  if (query.isError && getClientErrorDetails(query.error).isInvalidLink) return "not-found";
  return query.data?.status === "no-period" ? "no-period" : null;
}

export interface LeadGroup {
  id: string;
  name: string;
  products: WeeklyProductReport[];
}

export interface AccordionModel {
  readonly products: WeeklyProductReport[];
  readonly leadGroups: LeadGroup[];
  // Any section (submitted OR draft) carries content — "truly empty period" gate.
  readonly hasAnyContent: boolean;
  // Draft sections that DO carry content (empty drafts hide nothing → excluded).
  readonly draftCount: number;
}

// Touched activity = alarm (yellow/red), note, or owned records. GREEN alone
// does not count: seed defaults every attached activity to green on create.
// Without the fold an activity-only period would render as empty.
function sectionHasActivityContent(
  section: Pick<ReportSectionReadModel, "items" | "risks" | "decisions" | "activities">,
): boolean {
  const activities = section.activities;
  if (
    [...section.items, ...section.risks, ...section.decisions].some(
      (record) => record.activityId != null,
    )
  )
    return true;
  const ownsRecord = (activityId: string): boolean =>
    section.items.some((i) => i.activityId === activityId) ||
    section.risks.some((r) => r.activityId === activityId) ||
    section.decisions.some((d) => d.activityId === activityId);
  return activities.some((a) => {
    const alarm = a.derivedStatus ?? a.status;
    if (alarm === "yellow" || alarm === "red") return true;
    if (a.note != null && a.note.trim() !== "") return true;
    return ownsRecord(a.activityId);
  });
}

// Shared submitted-only predicate for every surface that narrows with the filter.
export const isSubmittedSection = (section: { readonly status: ReportSectionStatus }): boolean =>
  section.status === "submitted";

// The overview counts drafts in, the submitted-only Sections view does not. A
// tile where that changes the status says what submitted sections alone give.
export function withDraftNotes(
  portfolio: readonly WeeklyPortfolioProduct[],
  reportData: WeeklyReportReadModel,
  locale: AppLocale,
): WeeklyPortfolioProduct[] {
  const t = createTranslatorFor(locale, "headReports");
  const submittedStatuses = new Map(
    buildPortfolioProductsFromSnapshotSections(
      reportData.leadSections.filter(isSubmittedSection),
    ).map(({ productId, worstStatus }) => [productId, trafficLightToCanonical(worstStatus)]),
  );
  return portfolio.map((product) => {
    const status = submittedStatuses.get(product.id);
    if (!product.hasContent || status === product.status) return product;
    const draftNote =
      status === undefined
        ? t("portfolio.draftsOnly")
        : t("portfolio.submittedStatus", {
            status: statusLabel(status, "screen", locale).toLocaleLowerCase(locale),
          });
    return { ...product, draftNote };
  });
}

// The lead named by the address (a quick jump, a review link) keeps a section
// without updates too, so the jump has a place to land.
function withActivityLeadGroups(
  sections: readonly ReportSectionReadModel[],
  groups: LeadGroup[],
  focusedAuthorId: string | null,
): LeadGroup[] {
  return sections.flatMap((section) => {
    const existing = groups.find((group) => group.id === section.authorId);
    if (existing) return [existing];
    return section.authorId === focusedAuthorId ||
      sectionHasActivityContent(section) ||
      (isSubmittedSection(section) && section.canReview)
      ? [{ id: section.authorId, name: section.authorName, products: [] }]
      : [];
  });
}

// Same per-lead grouping as mapWeeklyReportLeadGroups, scoped to one section.
function sectionHasProductContent(
  section: ReportSectionReadModel,
  reportData: WeeklyReportReadModel,
  locale: AppLocale,
): boolean {
  return mapWeeklyReportLeadGroups({ ...reportData, leadSections: [section] }, locale).length > 0;
}

// Shape the accordion BODY for submitted/all. fullProducts/fullLeadGroups stay
// the truth source (header, portfolio, period nav). Filtering is render-layer
// only — never the server query, read gate, or group scope.
export function buildAccordionModel(params: {
  readonly reportData: WeeklyReportReadModel;
  readonly scope: "product" | "lead";
  readonly submittedOnly: boolean;
  readonly fullProducts: WeeklyProductReport[];
  readonly fullLeadGroups: LeadGroup[];
  readonly focusedAuthorId?: string | null | undefined;
  readonly locale?: AppLocale | undefined;
}): AccordionModel {
  const { reportData, scope, submittedOnly, fullProducts, fullLeadGroups, locale = "en" } = params;
  const focusedAuthorId = params.focusedAuthorId ?? null;
  const submittedSections = reportData.leadSections.filter(isSubmittedSection);
  const shownSections = submittedOnly ? submittedSections : reportData.leadSections;
  // Product content OR a touched activity (an all-activity period is real content).
  const hasAnyContent =
    fullProducts.some(reportHasContent) ||
    reportData.leadSections.some(sectionHasActivityContent) ||
    reportData.leadSections.some(
      (section) => isSubmittedSection(section) && section.canReview === true,
    ) ||
    // A draft the submitted-only view leaves out is no content: the page says it is empty.
    (scope === "lead" && shownSections.some((section) => section.authorId === focusedAuthorId));
  if (!submittedOnly) {
    return {
      products: fullProducts,
      leadGroups:
        scope === "lead"
          ? withActivityLeadGroups(reportData.leadSections, fullLeadGroups, focusedAuthorId)
          : fullLeadGroups,
      hasAnyContent,
      draftCount: 0,
    };
  }
  const submittedData: WeeklyReportReadModel = {
    ...reportData,
    leadSections: submittedSections,
    escalations: buildEscalationsFromReadSections(submittedSections),
    portfolioOverview: buildPortfolioProductsFromSnapshotSections(submittedSections),
  };
  const draftSections = reportData.leadSections.filter((section) => !isSubmittedSection(section));
  const products = mapWeeklyReport(submittedData, locale).products.filter(reportHasContent);
  const leadGroups =
    scope === "lead"
      ? withActivityLeadGroups(
          submittedSections,
          mapWeeklyReportLeadGroups(submittedData, locale),
          focusedAuthorId,
        )
      : [];
  // Count product OR activity content so activity-only drafts stay visible.
  const draftCount = draftSections.filter(
    (section) =>
      sectionHasProductContent(section, reportData, locale) || sectionHasActivityContent(section),
  ).length;
  return {
    products,
    leadGroups,
    hasAnyContent,
    draftCount,
  };
}
