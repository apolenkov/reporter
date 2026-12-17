import type { ReportSectionReadModel } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import type { KanbanItem } from "../status-overview-next-step/types";
import { deriveItemStatus } from "./item-status";
import { buildActivityIndex, buildProjectIndex } from "./lead-form-shared";

export type LeadKanbanItem = KanbanItem & {
  priorityRank: number | null;
  pausedReason: string | null;
};

type SectionItem = ReportSectionReadModel["items"][number];

function buildLeadItemCommon(item: SectionItem, section: ReportSectionReadModel) {
  return {
    id: requireItemId(item),
    stableId: item.stableId,
    tag: item.tag,
    status: deriveItemStatus({
      workflowStatus: item.workflowStatus,
      type: item.type,
    }),
    text: item.text,
    author: section.authorName,
    stageNames: item.stageNames,
    priorityRank: item.priorityRank ?? null,
    pausedReason: item.pausedReason ?? null,
    nextStepText: item.nextStepText ?? null,
  };
}

function requireItemId(item: SectionItem): string {
  if (typeof item.id === "string" && item.id.length > 0) return item.id;
  throw new Error("Item is missing id");
}

interface LeadItemLookups {
  readonly projectIndex: ReturnType<typeof buildProjectIndex>;
  readonly activityNameById: ReturnType<typeof buildActivityIndex>;
  readonly unknownLabel: string;
}

function mapLeadItem(
  item: SectionItem,
  section: ReportSectionReadModel,
  lookups: LeadItemLookups,
): LeadKanbanItem[] {
  const common = buildLeadItemCommon(item, section);
  if (item.activityId != null) {
    const activityName = lookups.activityNameById.get(item.activityId) ?? lookups.unknownLabel;
    return [
      {
        ...common,
        parent: { kind: "activity" as const, id: item.activityId },
        productId: null,
        productName: activityName,
        activityId: item.activityId,
        activityName,
      },
    ];
  }
  if (item.projectId == null) return [];
  return [
    {
      ...common,
      parent: { kind: "product" as const, id: item.projectId },
      productId: item.projectId,
      productName: lookups.projectIndex.get(item.projectId)?.name ?? lookups.unknownLabel,
      activityId: null,
    },
  ];
}

export function mapLeadItems(
  section: ReportSectionReadModel,
  itemType: "current" | "next",
  locale: AppLocale = "en",
): LeadKanbanItem[] {
  const lookups: LeadItemLookups = {
    projectIndex: buildProjectIndex(section),
    activityNameById: buildActivityIndex(section),
    unknownLabel: createTranslatorFor(locale, "common")("fallbacks.unknown"),
  };
  // Rows with EITHER parent render in the week sections — product rows under
  // their product column, activity rows under their activity lane
  // (splitItemBoard). A row with neither parent is malformed and stays
  // excluded.
  return section.items
    .filter((item) => item.type === itemType && (item.projectId != null || item.activityId != null))
    .flatMap((item) => mapLeadItem(item, section, lookups));
}
