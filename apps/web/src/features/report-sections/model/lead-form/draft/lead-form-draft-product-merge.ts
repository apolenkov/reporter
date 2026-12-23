import type { ReportSectionReadModel, TrafficLightStatus } from "@weeklyreport/shared";
import { deriveProductStatus } from "@weeklyreport/shared";

import { stageStatusToTraffic } from "../../status-overview-next-step/traffic-light";
import type { Product } from "../../status-overview-next-step/types";

type StageStatusValue = TrafficLightStatus | null;

function ownStageStatuses(next: readonly Product[]): Map<string, StageStatusValue> {
  return new Map<string, StageStatusValue>(
    next.flatMap((product) =>
      product.stages.flatMap((stage) =>
        stage.ownership === "mine"
          ? [[`${product.id}::${stage.stageName}`, stageStatusToTraffic(stage.status)] as const]
          : [],
      ),
    ),
  );
}

export function mergeProductDraft(
  section: ReportSectionReadModel,
  next: readonly Product[],
): ReportSectionReadModel {
  const nextStageStatusByKey = ownStageStatuses(next);
  const projects = section.projects.map((project) => {
    const ownedStages = project.ownedStages.map((stage) => {
      const key = `${project.projectId}::${stage.stageName}`;
      if (!nextStageStatusByKey.has(key)) return stage;
      const status = nextStageStatusByKey.get(key) ?? null;
      if (status === stage.status) return stage;
      return { ...stage, status };
    });
    return {
      ...project,
      ownedStages,
      trafficLight: ownedStages.some((stage, index) => stage !== project.ownedStages[index])
        ? deriveProductStatus({ ...project, ownedStages }, section.risks).status
        : project.trafficLight,
    };
  });
  return { ...section, projects };
}
