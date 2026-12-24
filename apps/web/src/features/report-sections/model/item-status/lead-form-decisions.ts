import type { ReportSectionReadModel } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { toIsoDateString } from "../../../../shared/lib/format/format-date";
import type { DecisionEntry, PriorityEntry } from "../status-overview-next-step/types";
import { buildActivityIndex, buildProjectIndex } from "./lead-form-shared";

export type LeadDecisionEntry = DecisionEntry;
export type LeadPriorityEntry = PriorityEntry;

type SectionItem = ReportSectionReadModel["items"][number];
type SectionDecision = ReportSectionReadModel["decisions"][number];

function requireDecisionId(decision: SectionDecision): string {
  if (typeof decision.id === "string" && decision.id.length > 0) {
    return decision.id;
  }
  throw new Error("Decision is missing id");
}

interface DecisionFallbacks {
  readonly group: string;
  readonly unknown: string;
}

interface DecisionLabels {
  readonly projectIndex: ReturnType<typeof buildProjectIndex>;
  readonly activityNameById: ReturnType<typeof buildActivityIndex>;
  readonly fallbacks: DecisionFallbacks;
}

function resolveDecisionProductName(
  decision: SectionDecision,
  { projectIndex, activityNameById, fallbacks }: DecisionLabels,
): string {
  if (decision.productId) {
    return projectIndex.get(decision.productId)?.name ?? fallbacks.group;
  }
  if (decision.activityId) {
    return activityNameById.get(decision.activityId) ?? fallbacks.unknown;
  }
  return fallbacks.unknown;
}

function resolveDecisionActivity(
  decision: SectionDecision,
  activityNameById: ReturnType<typeof buildActivityIndex>,
  unknownLabel: string,
) {
  if (!decision.activityId) return {};
  return {
    activityId: decision.activityId,
    activityName: activityNameById.get(decision.activityId) ?? unknownLabel,
  };
}

function mapDecision(decision: SectionDecision, labels: DecisionLabels): LeadDecisionEntry {
  const { activityNameById, fallbacks } = labels;
  return {
    id: requireDecisionId(decision),
    ...(decision.stableId === undefined ? {} : { stableId: decision.stableId }),
    productId: decision.productId ?? "",
    productName: resolveDecisionProductName(decision, labels),
    ...resolveDecisionActivity(decision, activityNameById, fallbacks.unknown),
    text: decision.text,
    owner: decision.owner,
    impact: decision.impact,
    deadline: decision.deadline ? toIsoDateString(new Date(decision.deadline)) : null,
    stageNames: decision.stageNames,
  };
}

export function mapLeadDecisions(
  section: ReportSectionReadModel,
  locale: AppLocale = "en",
): readonly LeadDecisionEntry[] {
  const t = createTranslatorFor(locale, "common");
  const fallbacks: DecisionFallbacks = {
    group: t("fallbacks.group"),
    unknown: t("fallbacks.unknown"),
  };
  const projectIndex = buildProjectIndex(section);
  const activityNameById = buildActivityIndex(section);
  // Product-parented and activity-parented decisions render in the Decisions
  // section; parentless records use the invalid-input label.
  return section.decisions.map((decision) =>
    mapDecision(decision, { projectIndex, activityNameById, fallbacks }),
  );
}

export function mapLeadPriorities(section: ReportSectionReadModel): readonly LeadPriorityEntry[] {
  const projectIndex = buildProjectIndex(section);
  // Priorities are product-side; activity items are never product priorities.
  return section.items
    .filter(
      (i): i is SectionItem & { projectId: string; priorityRank: number } =>
        i.priorityRank != null &&
        Number.isInteger(i.priorityRank) &&
        i.priorityRank > 0 &&
        i.projectId != null,
    )
    .sort((a, b) => {
      return a.priorityRank - b.priorityRank;
    })
    .map((i) => ({
      rank: i.priorityRank,
      text: i.text,
      stageNames: i.stageNames,
      productId: i.projectId,
      productName: projectIndex.get(i.projectId)?.name ?? undefined,
    }));
}
