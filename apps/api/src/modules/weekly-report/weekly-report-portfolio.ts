import {
  aggregateTrafficLight,
  type PortfolioProductOverview,
  productStatusIn,
  type ReportSectionReadModel,
  type TrafficLightStatus,
} from "@weeklyreport/shared";

import { groupScopeFilter } from "../../lib/dev-auth-fence/group-scope.js";
import type { WeeklyReportScopeSession } from "./weekly-report/weekly-report.service.js";

// Raw statuses at this boundary are untrusted; only the three domain values
// are admitted into the worst-of fold — anything else is missing data, treated
// exactly like a null light (skipped), never cast through.
function parseTrafficLight(raw: string): TrafficLightStatus | null {
  return raw === "red" || raw === "yellow" || raw === "green" ? raw : null;
}

interface PortfolioProject {
  readonly id: string;
  readonly name: string;
  readonly stageAssignments: readonly { readonly id: string }[];
}

interface PortfolioSection extends Pick<
  ReportSectionReadModel,
  "authorId" | "authorName" | "risks" | "statusesFrozen"
> {
  readonly projects: readonly {
    readonly projectId: string;
    readonly trafficLight: string | null;
    readonly ownedStages?: ReportSectionReadModel["projects"][number]["ownedStages"];
  }[];
}

interface ProductLight {
  readonly trafficLight: TrafficLightStatus | null;
  readonly authorId: string;
  readonly authorName: string;
}

function collectProductLights(
  productId: string,
  sections: readonly PortfolioSection[],
): ProductLight[] {
  // No status and no mark = the lead has not filled this product yet; skip it.
  // An old mark without a risk gives no status, but its author still reports here.
  return sections.flatMap((section) =>
    section.projects.flatMap((sectionProject) => {
      if (sectionProject.projectId !== productId) return [];
      const { status, unbackedMark } = productStatusIn(section, {
        ...sectionProject,
        trafficLight:
          sectionProject.trafficLight === null
            ? null
            : parseTrafficLight(sectionProject.trafficLight),
      });
      return status === null && unbackedMark === null
        ? []
        : [{ trafficLight: status, authorId: section.authorId, authorName: section.authorName }];
    }),
  );
}

function toProductOverview(
  project: PortfolioProject,
  sections: readonly PortfolioSection[],
): PortfolioProductOverview {
  const lights = collectProductLights(project.id, sections);
  const leadIdSet = new Set(lights.map((light) => light.authorId));
  const leadNameSet = new Set(lights.map((light) => light.authorName));

  return {
    productId: project.id,
    productName: project.name,
    worstStatus: aggregateTrafficLight(lights.map((light) => light.trafficLight)),
    stageCount: project.stageAssignments.length,
    leadIds: [...leadIdSet].sort((a, b) => a.localeCompare(b)),
    leadNames: [...leadNameSet].sort((a, b) => a.localeCompare(b, "ru")),
  };
}

export function buildPortfolioOverview(
  projects: readonly PortfolioProject[],
  // Floored read-model sections (mapped via mapPrismaToReportSection): each
  // project's `trafficLight` already folds the author's own covering risks,
  // so the card status agrees with leadSections/escalations in the same payload.
  sections: readonly PortfolioSection[],
): PortfolioProductOverview[] {
  return projects.map((project) => toProductOverview(project, sections));
}

// undefined when no filter applies (admin or no-session).
export function scopeWhere(
  session: WeeklyReportScopeSession,
  target: "user" | "reportSection" | "project",
): Record<string, unknown> | undefined {
  const scope = groupScopeFilter(session, target);
  if (Object.keys(scope).length === 0) return undefined;
  return scope;
}

// Lead: own authorId only. Other roles: group-scope (unlike scopeWhere).
export function historySectionScope(session: WeeklyReportScopeSession): Record<string, unknown> {
  return session.role === "lead"
    ? { authorId: session.userId }
    : groupScopeFilter(session, "reportSection");
}
