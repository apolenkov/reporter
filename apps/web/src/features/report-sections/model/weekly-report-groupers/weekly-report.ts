// Maps weeklyReport.get into aggregate and per-lead presentation slices.
import type { WeeklyReportReadModel } from "@weeklyreport/shared";
import {
  buildPortfolioProductsFromSnapshotSections,
  hasVisibleText,
  productStatusIn,
  shortNameFromName,
} from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import {
  formatPeriodRangeWithYear,
  formatWeekLabel,
} from "../../../../shared/lib/format/format-date";
import { compareByReportSeverityThenName } from "../../../../shared/lib/status/status-order";
import { statusLabel } from "../../../../shared/lib/status/status-presentation";
import { reportHasContent } from "../lead-submit-readiness/report-content";
import {
  findNeedsAttention,
  groupDecisionsByProject,
  groupPrioritiesByProject,
} from "../status-overview-next-step/weekly-report-groupers-decisions";
import {
  buildProjectNameMap,
  groupItemsByProject,
  groupRisksByProject,
  initialsFromName,
  trafficToProductStatus,
} from "./weekly-report-groupers";
import {
  buildWeeklyReportProjectionContext,
  type ProjectedWeeklyProduct,
  projectWeeklyProduct,
} from "./weekly-report-projection";
import type {
  MapWeeklyReportResult,
  WeeklyProductReport,
  WeeklyReportPeriod,
} from "./weekly-report-types";

export type * from "./weekly-report-types";

function buildWeeklyReportPeriod(
  api: WeeklyReportReadModel,
  locale: AppLocale,
): WeeklyReportPeriod {
  return {
    id: api.reportId,
    periodStart: api.periodStart,
    reportId: api.reportId,
    periodState: api.periodState,
    periodStatus: api.periodStatus,
    archived: api.archived,
    weekLabel:
      locale === "ru"
        ? formatWeekLabel(api.periodStart, locale)
        : (api.weekLabel ?? formatWeekLabel(api.periodStart, locale)),
    dateRange: formatPeriodRangeWithYear(api.periodStart, api.periodEnd, locale),
    // This projection has no actual-active identity, so it cannot claim Current.
    isCurrent: false,
  };
}

interface WeeklyReportAssembly {
  api: WeeklyReportReadModel;
  period: WeeklyReportPeriod;
  projections: readonly ProjectedWeeklyProduct[];
  locale: AppLocale;
}

function assembleWeeklyReport(assembly: WeeklyReportAssembly): MapWeeklyReportResult {
  const { api, period, projections, locale } = assembly;
  const t = createTranslatorFor(locale, "headReports");
  return {
    period,
    portfolio: projections.map(({ portfolio }) => portfolio),
    products: projections.map(({ product }) => product),
    submissionLabel: t("portfolio.submissionSummary", {
      submitted: api.submissionCount,
      total: api.totalLeads,
    }),
    periodStatus: api.periodStatus,
    submissionCount: api.submissionCount,
    totalLeads: api.totalLeads,
  };
}

// Older overviews can omit objects still present in the frozen sections.
function withSnapshotProducts(report: WeeklyReportReadModel): WeeklyReportReadModel {
  if (report.periodStatus !== "published" && !report.archived) return report;
  const products = new Map(report.portfolioOverview.map((row) => [row.productId, row]));
  for (const row of buildPortfolioProductsFromSnapshotSections(report.leadSections)) {
    if (!products.has(row.productId)) products.set(row.productId, row);
  }
  return { ...report, portfolioOverview: [...products.values()] };
}

export function mapWeeklyReport(
  report: WeeklyReportReadModel,
  locale: AppLocale = "en",
): MapWeeklyReportResult {
  const api = withSnapshotProducts(report);
  const context = buildWeeklyReportProjectionContext(api, locale);
  // Overview tiles and the section list share this one severity order.
  const projections = api.portfolioOverview
    .map((overview) => projectWeeklyProduct(overview, context))
    .toSorted((a, b) => compareByReportSeverityThenName(a.product, b.product));
  return assembleWeeklyReport({
    api,
    period: buildWeeklyReportPeriod(api, locale),
    projections,
    locale,
  });
}

type LeadSection = WeeklyReportReadModel["leadSections"][number];
type LeadProject = LeadSection["projects"][number];
type LeadProductCandidate = Pick<
  LeadProject,
  "projectId" | "projectName" | "trafficLight" | "note"
> &
  Partial<Pick<LeadProject, "ownedStages">>;

function leadProductCandidates(
  section: LeadSection,
  projectNames: ReadonlyMap<string, string>,
  unknownLabel: string,
): LeadProductCandidate[] {
  const candidates = new Map<string, LeadProductCandidate>(
    section.projects.map((project) => [project.projectId, project]),
  );
  const addReferenced = (projectId: string, projectName?: string) => {
    if (candidates.has(projectId)) return;
    candidates.set(projectId, {
      projectId,
      projectName: projectNames.get(projectId) ?? projectName ?? unknownLabel,
      trafficLight: null,
    });
  };

  section.referencedProjects.forEach((project) => {
    addReferenced(project.projectId, project.projectName);
  });
  // Referenced projects first, then items, risks and decisions: card order follows it.
  for (const projectId of [
    ...section.items.map((item) => item.projectId),
    ...section.risks.map((risk) => risk.projectId),
    ...section.decisions.map((decision) => decision.productId),
  ]) {
    if (projectId) addReferenced(projectId);
  }
  return [...candidates.values()];
}

// Records the lead filed for one of their products, already sliced by project.
interface LeadProductRecords {
  readonly items: {
    readonly current: WeeklyProductReport["currentWeek"];
    readonly next: WeeklyProductReport["nextWeek"];
  };
  readonly risks: WeeklyProductReport["risks"];
  readonly decisions: WeeklyProductReport["decisions"];
  readonly priorities: WeeklyProductReport["priorities"];
}

// The sliced records flattened into the report's section fields, same order.
function recordFields(records: LeadProductRecords) {
  return {
    currentWeek: records.items.current,
    nextWeek: records.items.next,
    risks: records.risks,
    decisions: records.decisions,
    priorities: records.priorities,
  };
}

const visibleNote = (note: unknown): string | undefined =>
  typeof note === "string" && hasVisibleText(note) ? note.trim() : undefined;

interface LeadProductReportInput {
  readonly section: LeadSection;
  readonly proj: LeadProductCandidate;
  readonly records: LeadProductRecords;
  readonly escalations: WeeklyReportReadModel["escalations"];
  readonly locale: AppLocale;
}

function buildLeadProductReport({
  section,
  proj,
  records,
  escalations,
  locale,
}: LeadProductReportInput): WeeklyProductReport {
  const own = productStatusIn(section, proj);
  const status = trafficToProductStatus(own.status);
  const note = visibleNote(proj.note);

  return {
    ...(own.unbackedMark === null ? {} : { unbackedMark: own.unbackedMark }),
    ...(note ? { weeklyNote: note } : {}),
    id: proj.projectId,
    authorIds: [section.authorId],
    initials: initialsFromName(proj.projectName),
    name: proj.projectName,
    status,
    statusLabel: statusLabel(status, "screen", locale),
    leads: shortNameFromName(section.authorName),
    ...findNeedsAttention({ escalations }, proj.projectId, section.authorId),
    ...recordFields(records),
  } satisfies WeeklyProductReport;
}

// Shared inputs every lead group of one mapping run needs.
interface LeadGroupContext {
  readonly projectNames: ReadonlyMap<string, string>;
  readonly unknownLabel: string;
  readonly escalations: WeeklyReportReadModel["escalations"];
  readonly locale: AppLocale;
}

// The lead's own products, content-filtered and severity-sorted, sliced per project.
function leadProductsForSection(
  section: LeadSection,
  context: LeadGroupContext,
): WeeklyProductReport[] {
  const { projectNames, unknownLabel, escalations, locale } = context;
  const single = [section];
  const itemsByProject = groupItemsByProject(single, locale);
  const risksByProject = groupRisksByProject(single, projectNames, locale);
  const decisionsByProject = groupDecisionsByProject(single, projectNames, locale);
  const prioritiesByProject = groupPrioritiesByProject(single);

  return leadProductCandidates(section, projectNames, unknownLabel)
    .map((proj) =>
      buildLeadProductReport({
        section,
        proj,
        records: {
          items: itemsByProject.get(proj.projectId) ?? { current: [], next: [] },
          risks: risksByProject.get(proj.projectId) ?? [],
          decisions: decisionsByProject.get(proj.projectId) ?? [],
          priorities: prioritiesByProject.get(proj.projectId) ?? [],
        },
        escalations,
        locale,
      }),
    )
    .filter(reportHasContent)
    .toSorted(compareByReportSeverityThenName);
}

// Per-lead groups use each leadSection alone so dual-authored products are not
// repeated under every lead; by-product scope uses mapWeeklyReport aggregates.
export function mapWeeklyReportLeadGroups(
  api: WeeklyReportReadModel,
  locale: AppLocale = "en",
): { id: string; name: string; products: WeeklyProductReport[] }[] {
  const context: LeadGroupContext = {
    projectNames: buildProjectNameMap(api.leadSections, api.portfolioOverview),
    unknownLabel: createTranslatorFor(locale, "headReports")("portfolio.unknown"),
    escalations: api.escalations,
    locale,
  };

  return api.leadSections
    .map((section) => ({
      id: section.authorId,
      name: section.authorName,
      products: leadProductsForSection(section, context),
    }))
    .filter((group) => group.products.length > 0);
}
