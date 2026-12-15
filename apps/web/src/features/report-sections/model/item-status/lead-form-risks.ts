import type { ReportSectionReadModel } from "@weeklyreport/shared";

import type { RiskEntry } from "../status-overview-next-step/types";
import { buildActivityIndex, buildProjectIndex } from "./lead-form-shared";

export type LeadRiskEntry = RiskEntry;

type SectionRisk = ReportSectionReadModel["risks"][number];

function requireRiskId(risk: SectionRisk): string {
  const id: unknown = risk.id;
  if (typeof id === "string" && id.length > 0) return id;
  throw new Error(`Risk is missing id (project ${risk.projectId ?? "none"})`);
}

function mapRisk(
  risk: SectionRisk,
  projectIndex: ReturnType<typeof buildProjectIndex>,
  activityNameById: ReturnType<typeof buildActivityIndex>,
): LeadRiskEntry {
  const activityName = risk.activityId
    ? (activityNameById.get(risk.activityId) ?? "Unknown")
    : undefined;
  const productName = risk.projectId ? projectIndex.get(risk.projectId)?.name : undefined;
  return {
    id: requireRiskId(risk),
    ...(risk.stableId === undefined ? {} : { stableId: risk.stableId }),
    productId: risk.projectId ?? "",
    productName: productName ?? activityName ?? "Unknown",
    ...(risk.activityId ? { activityId: risk.activityId, activityName } : {}),
    stageNames: risk.stageNames,
    severity: risk.severity,
    text: risk.risk,
    impact: risk.impact,
    mitigation: risk.mitigation,
  };
}

// The mapper copies risk, impact, and mitigation independently; write
// validation enforces the required non-empty fields.
export function mapLeadRisks(section: ReportSectionReadModel): LeadRiskEntry[] {
  const projectIndex = buildProjectIndex(section);
  const activityNameById = buildActivityIndex(section);
  // Activity-parented risks render in the Risks section labeled with the
  // activity name, beside product risks.
  return section.risks
    .filter((r) => r.projectId != null || r.activityId != null)
    .map((risk) => mapRisk(risk, projectIndex, activityNameById));
}
