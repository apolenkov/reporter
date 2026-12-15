import { type StatusOverviewItem } from "./status-overview";

export const CURRENT_PRODUCT = "10000000-0000-4000-8000-000000000010";

export const HISTORICAL_PRODUCT = "10000000-0000-4000-8000-000000000011";

export const CURRENT_ACTIVITY = "10000000-0000-4000-8000-000000000012";

export const HISTORICAL_ACTIVITY = "10000000-0000-4000-8000-000000000013";

export const LINKED_PRODUCT_A = "10000000-0000-4000-8000-000000000014";

export const LINKED_PRODUCT_B = "10000000-0000-4000-8000-000000000015";

export const STABLE_CONTINUED = "10000000-0000-4000-8000-000000000020";

export const STABLE_UNPLANNED = "10000000-0000-4000-8000-000000000021";

export const RESOLVED_STABLE = "10000000-0000-4000-8000-000000000024";

export const WON_T_DO_RESOLUTION = {
  kind: "wont_do" as const,
  eventId: "10000000-0000-4000-8000-000000000025",
  reason: "The dependency closed.",
  actorId: "10000000-0000-4000-8000-000000000026",
  actorName: "Lead",
  occurredAt: "2026-09-05T12:00:00.000Z",
  previousState: {
    type: "current" as const,
    workflowStatus: "in_progress" as const,
    pausedReason: null,
    nextStepText: null,
    text: "Cancelled delivery",
  },
};

interface OverviewFixtureComment {
  readonly id: string;
  readonly reviewerId: string;
  readonly reviewerName: string;
  readonly text: string;
  readonly createdAt: Date;
}

interface OverviewFixtureItemOverrides {
  readonly id: string;
  readonly stableId: string;
  readonly projectId?: string;
  readonly activityId?: string;
  readonly type: "current" | "next";
  readonly text: string;
  readonly comments?: readonly OverviewFixtureComment[];
}

interface OverviewFixtureItem {
  readonly tag: string;
  readonly workflowStatus: "planned" | "in_progress";
  readonly carriedOver: boolean;
  readonly id: string;
  readonly stableId: string;
  readonly projectId?: string;
  readonly activityId?: string;
  readonly type: "current" | "next";
  readonly text: string;
  readonly comments?: readonly OverviewFixtureComment[];
}

export function item(overrides: OverviewFixtureItemOverrides): OverviewFixtureItem {
  return {
    ...overrides,
    tag: "delivery",
    workflowStatus: overrides.type === "next" ? "planned" : "in_progress",
    carriedOver: false,
  };
}

export function overviewActionItem(overrides: Partial<StatusOverviewItem>): StatusOverviewItem {
  return {
    key: "current:stable-1",
    recordId: "record-1",
    source: "current",
    editTarget: { recordId: "record-1", source: "current" },
    stableId: "stable-1",
    text: "Tracked work",
    tag: "delivery",
    stageNames: [],
    pausedReason: null,
    outcomeHistory: [],
    comments: [],
    resolution: null,
    canResolve: true,
    canRestore: false,
    workflowStatus: "in_progress",
    continuity: null,
    ...overrides,
  };
}
