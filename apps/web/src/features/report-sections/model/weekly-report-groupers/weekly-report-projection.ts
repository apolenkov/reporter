import type { PortfolioProductOverview, WeeklyReportReadModel } from "@weeklyreport/shared";
import { shortNameFromName } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { statusLabel } from "../../../../shared/lib/status/status-presentation";
import { reportHasContent } from "../lead-submit-readiness/report-content";
import {
  buildProductToAuthorMap,
  findNeedsAttention,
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
  ProductAttention,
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

function attentionProperties(report: WeeklyReportReadModel, productId: string): ProductAttention {
  const attention = findNeedsAttention(report, productId);
  const needsAttention = attention.needsAttention;
  const needsAttentionSeverity = attention.needsAttentionSeverity;
  // The pair travels together: text without a severity would be an invented
  // callout, so an incomplete find resolves to the absent branch instead.
  return needsAttention === undefined || needsAttentionSeverity === undefined
    ? {}
    : { needsAttention, needsAttentionSeverity };
}

export function projectWeeklyProduct(
  overview: PortfolioProductOverview,
  context: WeeklyReportProjectionContext,
): ProjectedWeeklyProduct {
  const status = trafficToProductStatus(overview.worstStatus);
  const items = context.itemsByProject.get(overview.productId) ?? {
    current: [],
    next: [],
  };
  const risks = context.risksByProject.get(overview.productId) ?? [];
  const decisions = context.decisionsByProject.get(overview.productId) ?? [];
  const priorities = context.prioritiesByProject.get(overview.productId) ?? [];
  const t = createTranslatorFor(context.locale, "headReports");
  const leads =
    overview.leadNames.length > 0
      ? overview.leadNames.map(shortNameFromName).join(" · ")
      : t("portfolio.unassigned");
  const identity = {
    id: overview.productId,
    initials: initialsFromName(overview.productName),
    name: overview.productName,
    status,
    leads,
  } as const;
  const attention = attentionProperties(context.report, overview.productId);
  const productBase = {
    ...identity,
    authorIds: context.authorsByProject.get(overview.productId) ?? [],
    statusLabel: statusLabel(status, "screen", context.locale),
    currentWeek: items.current,
    nextWeek: items.next,
    risks,
    decisions,
    priorities,
  };
  // Spread of a union-typed pair loses the discrimination, so the attention
  // fields are appended branch-by-branch to keep the pair atomic.
  const product: WeeklyProductReport =
    attention.needsAttention === undefined
      ? { ...productBase }
      : {
          ...productBase,
          needsAttention: attention.needsAttention,
          needsAttentionSeverity: attention.needsAttentionSeverity,
        };
  const portfolioLabel = statusLabelFor(status, overview.leadNames, context.locale);
  return {
    portfolio: {
      ...identity,
      hasContent: reportHasContent(product),
      statusLabel: context.otherGroupProductIds.has(overview.productId)
        ? t("portfolio.otherGroupStatus", { status: portfolioLabel })
        : portfolioLabel,
      currentWeekCount: items.current.length,
      nextWeekCount: items.next.length,
      riskCount: risks.length,
    },
    product,
  };
}
