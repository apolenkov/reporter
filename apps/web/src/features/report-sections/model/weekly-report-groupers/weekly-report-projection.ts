import type { PortfolioProductOverview, WeeklyReportReadModel } from "@weeklyreport/shared";
import { shortNameFromName } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { weeklyProjectNote } from "../../../../shared/lib/activity/activity-display";
import { statusLabel } from "../../../../shared/lib/status/status-presentation";
import { reportHasContent } from "../lead-submit-readiness/report-content";
import {
  buildProductToAuthorMap,
  findNeedsAttention,
  findUnbackedMark,
  groupDecisionsByProject,
  groupPrioritiesByProject,
} from "../status-overview-next-step/weekly-report-groupers-decisions";
import {
  buildProjectNameMap,
  groupItemsByProject,
  groupRisksByProject,
  initialsFromName,
  statusLabelFor,
  trafficToProductStatus,
} from "./weekly-report-groupers";
import type {
  WeeklyPortfolioProduct,
  WeeklyProductReport,
  WeeklyReportDecision,
  WeeklyReportItem,
  WeeklyReportPriority,
  WeeklyReportRisk,
} from "./weekly-report-types";

interface WeeklyItemSlices {
  readonly current: WeeklyReportItem[];
  readonly next: WeeklyReportItem[];
}

export interface WeeklyReportProjectionContext {
  readonly report: WeeklyReportReadModel;
  readonly locale: AppLocale;
  readonly itemsByProject: ReadonlyMap<string, WeeklyItemSlices>;
  readonly risksByProject: ReadonlyMap<string, WeeklyReportRisk[]>;
  readonly decisionsByProject: ReadonlyMap<string, WeeklyReportDecision[]>;
  readonly prioritiesByProject: ReadonlyMap<string, WeeklyReportPriority[]>;
  readonly authorsByProject: ReadonlyMap<string, string[]>;
  readonly otherGroupProductIds: ReadonlySet<string>;
}

export interface ProjectedWeeklyProduct {
  readonly portfolio: WeeklyPortfolioProduct;
  readonly product: WeeklyProductReport;
}

export function buildWeeklyReportProjectionContext(
  report: WeeklyReportReadModel,
  locale: AppLocale = "en",
): WeeklyReportProjectionContext {
  const projectNames = buildProjectNameMap(report.leadSections, report.portfolioOverview);
  return {
    report,
    locale,
    itemsByProject: groupItemsByProject(report.leadSections, locale),
    risksByProject: groupRisksByProject(report.leadSections, projectNames, locale),
    decisionsByProject: groupDecisionsByProject(report.leadSections, projectNames, locale),
    prioritiesByProject: groupPrioritiesByProject(report.leadSections),
    authorsByProject: buildProductToAuthorMap(report.leadSections),
    otherGroupProductIds: findOtherGroupProducts(report.leadSections),
  };
}

// Products whose owner is a group other than the group of every section that
// reports on them. A product or section without a known group is not labeled.
function findOtherGroupProducts(
  sections: WeeklyReportReadModel["leadSections"],
): ReadonlySet<string> {
  const occurrences = sections.flatMap(({ groupId, projects }) =>
    projects.map(({ projectId, ownerGroupId }) => ({
      projectId,
      isOtherGroup: ownerGroupId !== null && groupId != null && ownerGroupId !== groupId,
    })),
  );
  return new Set(
    [...Map.groupBy(occurrences, ({ projectId }) => projectId)].flatMap(([projectId, group]) =>
      group.every(({ isOtherGroup }) => isOtherGroup) ? [projectId] : [],
    ),
  );
}

type ProductIdentity = ReturnType<typeof findUnbackedMark> & {
  readonly id: string;
  readonly initials: string;
  readonly name: string;
  readonly status: ReturnType<typeof trafficToProductStatus>;
  readonly leads: string;
};

interface ProductRecords {
  readonly items: WeeklyItemSlices;
  readonly risks: WeeklyReportRisk[];
  readonly decisions: WeeklyReportDecision[];
  readonly priorities: WeeklyReportPriority[];
}

/** The identity line shared by the portfolio card and the product report. */
function projectProductIdentity(
  overview: PortfolioProductOverview,
  status: ReturnType<typeof trafficToProductStatus>,
  context: WeeklyReportProjectionContext,
): ProductIdentity {
  const t = createTranslatorFor(context.locale, "headReports");
  const leads =
    overview.leadNames.length > 0
      ? overview.leadNames.map(shortNameFromName).join(" · ")
      : t("portfolio.unassigned");
  return {
    id: overview.productId,
    initials: initialsFromName(overview.productName),
    name: overview.productName,
    status,
    ...findUnbackedMark(context.report, overview.productId),
    leads,
  };
}

/** The four grouped record collections of one product. */
function collectProductRecords(
  overview: PortfolioProductOverview,
  context: WeeklyReportProjectionContext,
): ProductRecords {
  return {
    items: context.itemsByProject.get(overview.productId) ?? { current: [], next: [] },
    risks: context.risksByProject.get(overview.productId) ?? [],
    decisions: context.decisionsByProject.get(overview.productId) ?? [],
    priorities: context.prioritiesByProject.get(overview.productId) ?? [],
  };
}

/** The product tab: identity, authors, the record groups and the attention pair. */
function projectProductReport(
  records: ProductRecords,
  identity: ProductIdentity,
  context: WeeklyReportProjectionContext,
): WeeklyProductReport {
  const attention = findNeedsAttention(context.report, identity.id);
  const weeklyNote = weeklyProjectNote(context.report.leadSections, identity.id);
  const productBase = {
    ...(weeklyNote && { weeklyNote }),
    ...identity,
    authorIds: context.authorsByProject.get(identity.id) ?? [],
    statusLabel: statusLabel(identity.status, "screen", context.locale),
    currentWeek: records.items.current,
    nextWeek: records.items.next,
    risks: records.risks,
    decisions: records.decisions,
    priorities: records.priorities,
  };
  // Spread of a union-typed pair loses the discrimination, so the attention
  // fields are appended branch-by-branch to keep the pair atomic.
  return attention.needsAttention === undefined
    ? { ...productBase }
    : {
        ...productBase,
        needsAttention: attention.needsAttention,
        needsAttentionSeverity: attention.needsAttentionSeverity,
      };
}

export function projectWeeklyProduct(
  overview: PortfolioProductOverview,
  context: WeeklyReportProjectionContext,
): ProjectedWeeklyProduct {
  const status = trafficToProductStatus(overview.worstStatus);
  const identity = projectProductIdentity(overview, status, context);
  const records = collectProductRecords(overview, context);
  const product = projectProductReport(records, identity, context);
  const t = createTranslatorFor(context.locale, "headReports");
  const isOtherGroup = context.otherGroupProductIds.has(overview.productId);
  const portfolioLabel = statusLabelFor(status, overview.leadNames, context.locale);
  return {
    portfolio: {
      ...identity,
      hasContent: reportHasContent(product),
      ...(isOtherGroup ? { ownerNote: t("reportSummary.otherGroupProduct") } : {}),
      statusLabel: isOtherGroup
        ? t("portfolio.otherGroupStatus", { status: portfolioLabel })
        : portfolioLabel,
      currentWeekCount: records.items.current.length,
      nextWeekCount: records.items.next.length,
      riskCount: records.risks.length,
    },
    product,
  };
}
