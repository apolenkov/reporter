import type { ItemWorkflowStatus, ReportSectionReadModel } from "@weeklyreport/shared";
import { safeText } from "@weeklyreport/shared";

import { coveringRisksForItem } from "../alarms/item-alarm";
import { workflowToItemStatus } from "../item-status/item-status";
import type { DraftPatch } from "../lead-form/draft/lead-form-draft-patch";
import { markCompletePatch } from "./lead-item-actions";

export interface ItemStatusInput {
  readonly pausedReason?: string;
  readonly nextStepAction?: "clear";
}

export function itemStatusRiskText(
  section: Pick<ReportSectionReadModel, "risks">,
  item: ReportSectionReadModel["items"][number],
): string | null {
  if (item.projectId == null) return null;
  const risks = coveringRisksForItem(
    {
      productId: item.projectId,
      stageNames: item.stageNames,
      status: workflowToItemStatus(item.workflowStatus),
    },
    section.risks.map((risk) => ({
      productId: risk.projectId ?? "",
      stageNames: risk.stageNames,
      severity: risk.severity,
      text: risk.risk,
      impact: risk.impact,
      mitigation: risk.mitigation,
    })),
  );
  return risks.length > 0 ? risks.map((risk) => risk.text).join("; ") : null;
}

// A pause needs a reason; completing needs the saved next step explicitly cleared.
function lacksRequiredChoice(
  item: ReportSectionReadModel["items"][number],
  status: ItemWorkflowStatus,
  { reason, nextStepAction }: { reason: string | null; nextStepAction: "clear" | undefined },
): boolean {
  if (status === "paused") return reason === null;
  return status === "done" && Boolean(item.nextStepText?.trim()) && nextStepAction !== "clear";
}

function statusChange(
  item: ReportSectionReadModel["items"][number],
  status: ItemWorkflowStatus,
  reason: string | null,
) {
  return {
    ...(status === "done" ? markCompletePatch() : { workflowStatus: status }),
    pausedReason: status === "paused" ? reason : null,
    ...(item.type === "current" ? { carriedOver: false } : {}),
  };
}

interface BuildSetItemStatusPatchOptions {
  readonly status: ItemWorkflowStatus;
  readonly input?: ItemStatusInput | undefined;
}

// Inline input supplements the same guarded draft write. Completing a result
// requires an explicit choice to clear its next step; moving stays separate.
export function buildSetItemStatusPatch(
  section: ReportSectionReadModel,
  itemId: string,
  { status, input = {} }: BuildSetItemStatusPatchOptions,
): DraftPatch | null {
  if (section.status !== "draft") return null;
  const item = section.items.find((candidate) => candidate.id === itemId);
  if (!item || item.resolution != null || itemStatusRiskText(section, item)) return null;
  const parsed = safeText().safeParse(input.pausedReason);
  const reason = parsed.success ? parsed.data : null;
  const { nextStepAction } = input;
  if (lacksRequiredChoice(item, status, { reason, nextStepAction })) return null;
  return { kind: "item-patch", itemId, patch: statusChange(item, status, reason) };
}
