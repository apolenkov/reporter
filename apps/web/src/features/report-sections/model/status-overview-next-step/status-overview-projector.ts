import type { CanonicalStatus, ReportSectionReadModel } from "@weeklyreport/shared";
import { trafficLightToCanonical, worstCanonicalStatus } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { activityDisplayTitle } from "../../../../shared/lib/activity/activity-display";
import { deriveEffectiveStageStatus } from "../../../../shared/lib/status/stage-status";
import { statusLabel } from "../../../../shared/lib/status/status-presentation";
import { hasCompleteRiskDetails } from "../alarms/risk-completeness";
import {
  buildStatusOverviewColumns,
  statusOverviewItemParent,
} from "../stage-ownership/status-overview-items";
import type {
  StatusOverviewProjectionSource,
  StatusOverviewSection,
  StatusOverviewStage,
  StatusOverviewUnit,
  StatusOverviewUnitKind,
} from "./status-overview";

type SectionProject = ReportSectionReadModel["projects"][number];
type SectionActivity = ReportSectionReadModel["activities"][number];

function projectStatus(
  section: StatusOverviewSection,
  project: SectionProject,
): {
  readonly status: CanonicalStatus;
  readonly stages: StatusOverviewStage[];
} {
  const stages = project.ownedStages.map((stage) => {
    const coveringRisks = section.risks.filter(
      (risk) =>
        risk.projectId === project.projectId &&
        risk.risk.trim().length > 0 &&
        hasCompleteRiskDetails(risk) &&
        risk.stageNames.includes(stage.stageName),
    );
    return {
      name: stage.stageName,
      status: deriveEffectiveStageStatus(trafficLightToCanonical(stage.status), coveringRisks),
    };
  });
  return {
    status:
      stages.length > 0
        ? worstCanonicalStatus(stages.map((stage) => stage.status))
        : trafficLightToCanonical(project.trafficLight),
    stages,
  };
}

function collectParentIds(
  sections: readonly StatusOverviewSection[],
  kind: StatusOverviewUnitKind,
): readonly string[] {
  return sections.flatMap((section) =>
    section.items.flatMap((item) => {
      const parent = statusOverviewItemParent(item);
      return parent?.kind === kind ? [parent.id] : [];
    }),
  );
}

function orderedUnitIds(
  section: StatusOverviewSection,
  kind: StatusOverviewUnitKind,
): readonly string[] {
  if (kind === "product") return section.projects.map((project) => project.projectId);
  return section.activities.map((activity) => activity.activityId);
}

export function collectOrderedStatusOverviewUnitIds(
  current: StatusOverviewSection,
  previous: StatusOverviewSection | null,
  kind: StatusOverviewUnitKind,
): readonly string[] {
  const currentIds = orderedUnitIds(current, kind);
  const previousIds = previous ? orderedUnitIds(previous, kind) : [];
  const sections = previous ? [current, previous] : [current];
  return [...new Set([...currentIds, ...previousIds, ...collectParentIds(sections, kind)])];
}

function productName(
  id: string,
  sections: readonly StatusOverviewSection[],
  t: ReturnType<typeof createTranslatorFor>,
): string {
  for (const section of sections) {
    const project = section.projects.find((entry) => entry.projectId === id);
    if (project) return project.projectName;
    const referenced = section.referencedProjects.find((entry) => entry.projectId === id);
    if (referenced) return referenced.projectName;
  }
  return t("ov.hp");
}

function buildProductPresentation(
  id: string,
  current: StatusOverviewSection,
  previous: StatusOverviewSection | null,
  t: ReturnType<typeof createTranslatorFor>,
): Pick<StatusOverviewUnit, "name" | "historical" | "status" | "stages" | "linkedProducts"> {
  const currentProject = current.projects.find((entry) => entry.projectId === id);
  const previousProject = previous?.projects.find((entry) => entry.projectId === id);
  const project = currentProject ?? previousProject;
  const source = currentProject ? current : previous;
  const projected = project && source ? projectStatus(source, project) : null;
  return {
    name: productName(id, previous ? [current, previous] : [current], t),
    historical: currentProject == null,
    status: projected?.status ?? "empty",
    stages: projected?.stages ?? [],
    linkedProducts: [],
  };
}

function buildActivityPresentation(
  id: string,
  current: StatusOverviewSection,
  previous: StatusOverviewSection | null,
  t: ReturnType<typeof createTranslatorFor>,
): Pick<
  StatusOverviewUnit,
  "name" | "historical" | "status" | "stages" | "linkedProducts" | "activityFields"
> {
  const currentActivity = current.activities.find((entry) => entry.activityId === id);
  const previousActivity = previous?.activities.find((entry) => entry.activityId === id);
  const activity: SectionActivity | undefined = currentActivity ?? previousActivity;
  return {
    name: activity ? activityDisplayTitle(activity) : t("ov.ha"),
    historical: currentActivity == null,
    status: trafficLightToCanonical(activity?.derivedStatus ?? activity?.status),
    stages: [],
    linkedProducts: [
      ...new Set(activity?.linkedProducts.map((product) => product.productName) ?? []),
    ],
    activityFields: {
      titleOverride: activity?.titleOverride ?? null,
      description: activity?.note ?? null,
      catalogueName: activity?.activityName ?? t("ov.ha"),
    },
  };
}

export function buildStatusOverviewUnit(
  kind: StatusOverviewUnitKind,
  id: string,
  input: StatusOverviewProjectionSource,
  previous: StatusOverviewSection | null,
): StatusOverviewUnit {
  const locale: AppLocale = input.locale ?? "en";
  const t = createTranslatorFor(locale, "leadOverview");
  const presentation =
    kind === "product"
      ? buildProductPresentation(id, input.currentSection, previous, t)
      : buildActivityPresentation(id, input.currentSection, previous, t);
  return {
    key: `${kind}:${id}`,
    id,
    kind,
    ...presentation,
    records: [
      ...input.currentSection.risks
        .filter((row) => (kind === "product" ? row.projectId : row.activityId) === id)
        .map((risk, index) => ({
          key: `risk:${risk.stableId ?? risk.id ?? index}`,
          stableId: risk.stableId,
          kind: "risk" as const,
          text: risk.risk,
          details: [
            [t("sh.i"), risk.impact],
            [t("sh.m"), risk.mitigation],
            [t("sh.sv"), statusLabel(risk.severity, "screen", locale)],
          ] as const,
        })),
      ...(input.currentSection.decisions ?? [])
        .filter((row) => (kind === "product" ? row.productId : row.activityId) === id)
        .map((decision, index) => ({
          key: `decision:${decision.stableId ?? decision.id ?? index}`,
          stableId: decision.stableId,
          kind: "decision" as const,
          text: decision.text,
          details: [
            [t("sh.i"), decision.impact],
            [t("sh.o"), decision.owner],
          ] as const,
        })),
    ],
    columns: buildStatusOverviewColumns(kind, id, input, previous),
  };
}
