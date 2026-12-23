import { productStatusIn } from "../../status/product-status.js";
import type { ReportSectionReadModel } from "../report-sections/record-omission-disclosure/section.schema.js";
import type { Escalation } from "./report/report.schema.js";

const UNKNOWN_PRODUCT_NAME = "Unknown";
const STAGE_NAME_SEPARATOR = ", ";

function resolveStageName(stageNames: readonly string[]): string {
  if (stageNames.length === 0) {
    throw new Error("Escalation source must carry at least one stage name");
  }
  return stageNames.join(STAGE_NAME_SEPARATOR);
}

function productNamesFor(section: ReportSectionReadModel): ReadonlyMap<string, string> {
  return new Map(
    [...section.referencedProjects, ...section.projects].map(
      (project) => [project.projectId, project.projectName] as const,
    ),
  );
}

interface RiskEscalationKind {
  readonly type: "blocked" | "unresolved_risk";
  readonly matches: (severity: ReportSectionReadModel["risks"][number]["severity"]) => boolean;
}

function riskEscalations(
  section: ReportSectionReadModel,
  productNames: ReadonlyMap<string, string>,
  { type, matches }: RiskEscalationKind,
): Escalation[] {
  return section.risks.flatMap((risk) => {
    if (!matches(risk.severity) || !risk.projectId) return [];
    return [
      {
        type,
        productId: risk.projectId,
        productName: productNames.get(risk.projectId) ?? UNKNOWN_PRODUCT_NAME,
        stageName: resolveStageName(risk.stageNames),
        authorId: section.authorId,
        leadName: section.authorName,
        description: risk.risk,
      },
    ];
  });
}

// A mark concerns the product, not one record or one lead: co-owners who mark
// the same product give one signal with the worst color. It names the first
// lead whose section carries that color.
function unbackedMarks(sections: readonly ReportSectionReadModel[]): Escalation[] {
  const marks = sections.flatMap((section) =>
    section.projects.flatMap((project) => {
      const { unbackedMark } = productStatusIn(section, project);
      return unbackedMark === null ? [] : [{ section, project, mark: unbackedMark }];
    }),
  );
  return [...Map.groupBy(marks, ({ project }) => project.projectId).values()].flatMap((group) => {
    const worst = group.find(({ mark }) => mark === "red") ?? group[0];
    if (!worst) return [];
    const { section, project, mark } = worst;
    return [
      {
        type: "unbacked_mark",
        productId: project.projectId,
        productName: project.projectName,
        authorId: section.authorId,
        leadName: section.authorName,
        mark,
      },
    ];
  });
}

/**
 * Builds the canonical escalation projection for report sections in input
 * order: one entry per product risk, then one signal per product that an
 * author marked red or yellow without a risk.
 */
export function buildEscalationsFromReadSections(
  sections: readonly ReportSectionReadModel[],
): Escalation[] {
  const recorded = sections.flatMap((section) => {
    const productNames = productNamesFor(section);
    return [
      ...riskEscalations(section, productNames, {
        type: "blocked",
        matches: (severity) => severity === "blocked",
      }),
      ...riskEscalations(section, productNames, {
        type: "unresolved_risk",
        matches: (severity) => severity !== "blocked",
      }),
    ];
  });
  return [...recorded, ...unbackedMarks(sections)];
}
