import { productStatusIn } from "../../status/product-status.js";
import { aggregateTrafficLight } from "../../status/traffic-light-aggregation.js";
import type { ReportSectionReadModel } from "../report-sections/record-omission-disclosure/section.schema.js";
import type { PortfolioProductOverview } from "./report/report.schema.js";

interface ProjectOccurrence {
  readonly section: ReportSectionReadModel;
  readonly project: ReportSectionReadModel["projects"][number];
}

function groupProjectOccurrences(
  sections: readonly ReportSectionReadModel[],
): Map<string, ProjectOccurrence[]> {
  return Map.groupBy(
    sections.flatMap((section) => section.projects.map((project) => ({ project, section }))),
    ({ project }) => project.projectId,
  );
}

function computePublishedStageCount(occurrences: readonly ProjectOccurrence[]): number {
  return occurrences.reduce((max, { project }) => Math.max(max, project.stageSet.length), 0);
}

function ownedProductOverview(
  occurrences: readonly ProjectOccurrence[],
): PortfolioProductOverview[] {
  const representative = occurrences[0];
  if (!representative) return [];

  const contributions = occurrences.map((occurrence) => ({
    leadId: occurrence.section.authorId,
    leadName: occurrence.section.authorName,
    ...productStatusIn(occurrence.section, occurrence.project),
  }));
  // An old mark without a risk gives no status, but its author still reports here.
  const valuedContributions = contributions.filter(
    ({ status, unbackedMark }) => status !== null || unbackedMark !== null,
  );
  const statuses = valuedContributions.map(({ status }) => status);
  const leadIds = valuedContributions.map(({ leadId }) => leadId);
  const leadNames = valuedContributions.map(({ leadName }) => leadName);

  return [
    {
      productId: representative.project.projectId,
      productName: representative.project.projectName,
      worstStatus: aggregateTrafficLight(statuses),
      stageCount: computePublishedStageCount(occurrences),
      leadIds: [...new Set(leadIds)],
      leadNames: [...new Set(leadNames)].sort((a, b) => a.localeCompare(b, "ru")),
    },
  ];
}

// Frozen references grant display membership only; owned occurrences remain
// the sole source of health, stage, and lead attribution.
// One pass groups the references in first-seen order; the first occurrence
// names the product.
function referencedOnlyProductOverviews(
  sections: readonly ReportSectionReadModel[],
  ownedProductIds: ReadonlySet<string>,
): PortfolioProductOverview[] {
  return [
    ...Map.groupBy(
      sections.flatMap(({ referencedProjects }) => referencedProjects),
      ({ projectId }) => projectId,
    ),
  ].flatMap(([productId, [reference]]): PortfolioProductOverview[] =>
    reference === undefined || ownedProductIds.has(productId)
      ? []
      : [
          {
            productId,
            productName: reference.projectName,
            worstStatus: null,
            stageCount: 0,
            leadIds: [],
            leadNames: [],
          },
        ],
  );
}

/** Builds the canonical product projection from the supplied section scope. */
export function buildPortfolioProductsFromSnapshotSections(
  sections: readonly ReportSectionReadModel[],
): PortfolioProductOverview[] {
  const ownedProducts = [...groupProjectOccurrences(sections).values()].flatMap(
    ownedProductOverview,
  );
  const ownedProductIds = new Set(ownedProducts.map(({ productId }) => productId));
  const referencedOnlyProducts = referencedOnlyProductOverviews(sections, ownedProductIds);

  return [...ownedProducts, ...referencedOnlyProducts].sort((a, b) =>
    a.productName.localeCompare(b.productName, "ru"),
  );
}
