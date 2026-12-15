import type { StatusOverviewModel } from "../../model/status-overview-next-step/status-overview";

export function overviewItem(index: number): {
  key: string;
  recordId: string;
  source: "current";
  editTarget: { recordId: string; source: "current" };
  stableId: string;
  text: string;
  tag: string;
  stageNames: never[];
  pausedReason: null;
  resolution: null;
  outcomeHistory: never[];
  comments: never[];
  canResolve: boolean;
  canRestore: boolean;
  workflowStatus: "in_progress";
  needsConfirmation: boolean;
  continuity: "unplanned" | "continued";
} {
  return {
    key: `current:item-${String(index)}`,
    recordId: `item-${String(index)}`,
    source: "current" as const,
    editTarget: {
      recordId: `item-${String(index)}`,
      source: "current" as const,
    },
    stableId: `item-${String(index)}`,
    text: `Work item ${String(index)}`,
    tag: "delivery",
    stageNames: [],
    pausedReason: null,
    resolution: null,
    outcomeHistory: [],
    comments: [],
    canResolve: true,
    canRestore: false,
    workflowStatus: "in_progress" as const,
    needsConfirmation: false,
    continuity: index === 1 ? ("unplanned" as const) : ("continued" as const),
  };
}

export const addTo = (
  w: string,
): "Add what happened — Incident duty, This week" | "Plan something — Incident duty, Next week" =>
  w === "Current"
    ? "Add what happened — Incident duty, This week"
    : "Plan something — Incident duty, Next week";

export const model: StatusOverviewModel = {
  periods: {
    previouslyPlanned: "24–30 Aug 2026",
    currentWeek: "31 Aug–6 Sep 2026",
    nextWeek: "7–13 Sep 2026",
  },
  previousPlanSource: "published",
  sourceCounts: { previouslyPlanned: 0, currentWeek: 5, nextWeek: 0 },
  units: [
    {
      key: "activity:activity-1",
      id: "activity-1",
      kind: "activity",
      name: "Incident duty",
      historical: false,
      status: "blocked",
      stages: [],
      linkedProducts: ["Payments", "Mobile"],
      columns: {
        lastWeek: { availability: "available", items: [] },
        priorCommitments: { availability: "available", items: [] },
        currentWeek: {
          availability: "available",
          items: [1, 2, 3, 4, 5].map(overviewItem),
        },
        nextWeek: { availability: "available", items: [] },
      },
    },
  ],
};
