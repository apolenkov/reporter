import type { PeriodState } from "@weeklyreport/shared";

import type { StageStatus } from "./traffic-light";

export type { StageStatus } from "./traffic-light";

// Progress values plus the risk-derived display-only alarms.
import type { ItemStatus } from "../item-status/item-status";

export type { ItemProgressStatus, ItemStatus } from "../item-status/item-status";

// A stage is the lead's own ("mine") or another lead's ("locked", read-only).
// Stages with no assignment are excluded from the grid (see buildStageGrid).
type StageOwnership = "mine" | "locked";

export interface StageAssignment {
  readonly stageName: string;
  readonly status: StageStatus;
  readonly ownership: StageOwnership;
  readonly assignee: string | null;
  readonly tooltip?: string | undefined;
  // True when the lead's own non-empty risk explicitly names this stage
  // (empty stageNames does NOT set it). Additive to raw
  // status for completeness; foreign risks never set it.
  readonly coveredByOwnRisk?: boolean | undefined;
}

export interface Product {
  /** No stages configured on this object, not just none assigned to this author. */
  readonly unstaged?: boolean;
  readonly id: string;
  readonly name: string;
  readonly overallStatus: StageStatus;
  readonly stages: readonly StageAssignment[];
  readonly riskSummary?: string | undefined;
  readonly riskCount?: number | undefined;
}

export type ProductsUpdater = readonly Product[] | ((previous: readonly Product[]) => Product[]);

interface KanbanItemFields {
  readonly id: string;
  readonly stableId?: string | undefined;
  readonly tag?: string | undefined;
  readonly stageNames: readonly string[];
  readonly status: ItemStatus;
  readonly text: string;
  readonly author: string;
  readonly foreign?: boolean | undefined;
  readonly authorId?: string | undefined;
  readonly priorityRank?: number | null | undefined;
  // Required in UI when pausing.
  readonly pausedReason?: string | null | undefined;
  readonly nextStepText?: string | null | undefined;
}

export type ProductKanbanItem = KanbanItemFields & {
  readonly parent: { readonly kind: "product"; readonly id: string };
  readonly productId: string;
  readonly productName: string;
  readonly activityId: null;
  readonly activityName?: undefined;
};

export type ActivityKanbanItem = KanbanItemFields & {
  readonly parent: { readonly kind: "activity"; readonly id: string };
  readonly productId: null;
  readonly productName: string;
  readonly activityId: string;
  readonly activityName: string;
};

type UnresolvedKanbanItem = KanbanItemFields & {
  readonly parent: { readonly kind: "unresolved" };
  readonly productId: null;
  readonly productName: string;
  readonly activityId: null;
  readonly activityName?: undefined;
};

export type KanbanItem = ProductKanbanItem | ActivityKanbanItem | UnresolvedKanbanItem;

export type DraftRecordSaveState = "local" | "pending" | "error" | "uncertain" | "saved";

export interface RiskEntry {
  readonly draftSaveState?: DraftRecordSaveState | undefined;
  readonly id: string;
  readonly stableId?: string | undefined;
  readonly productId: string;
  readonly productName: string;
  readonly activityId?: string | null | undefined;
  readonly activityName?: string | undefined;
  readonly stageNames: readonly string[];
  readonly severity: "at-risk" | "blocked";
  readonly text: string;
  readonly impact: string;
  readonly mitigation: string;
  readonly foreign?: boolean | undefined;
  readonly authorId?: string | undefined;
  readonly authorName?: string | undefined;
}

export interface DecisionEntry {
  readonly draftSaveState?: DraftRecordSaveState | undefined;
  readonly id: string;
  readonly stableId?: string | undefined;
  readonly productId: string;
  readonly productName: string;
  readonly activityId?: string | null | undefined;
  readonly activityName?: string | undefined;
  readonly text: string;
  readonly owner: string;
  readonly impact: string;
  readonly deadline: string | null;
  readonly stageNames: readonly string[];
  readonly foreign?: boolean | undefined;
  readonly authorId?: string | undefined;
}

export interface PriorityEntry {
  readonly rank: number;
  readonly text: string;
  readonly stageNames: readonly string[];
  readonly productId?: string | undefined;
  readonly productName?: string | undefined;
  readonly foreign?: boolean | undefined;
  readonly authorId?: string | undefined;
  readonly authorName?: string | undefined;
}

export interface ReportPeriod {
  readonly id: string;
  // Machine-readable period start for chronology — presentation labels must
  // never be reverse-parsed for ordering.
  readonly periodStart: Date;
  // Section id for fillFrom; matches LeadReportPeriod.sourceSectionId
  // structurally. Absent on navigation-only periods (no section to fill).
  readonly sourceSectionId?: string | undefined;
  readonly weekLabel: string;
  readonly dateRange: string;
  // Short day range without the year, for narrow period selectors.
  readonly shortDateRange?: string | undefined;
  readonly isCurrent: boolean;
  // Present when the source read carries canonical lifecycle state.
  readonly periodState?: PeriodState | undefined;
  // Per-lead submission marker; absent on head/viewer navigation periods,
  // where the navigator's leadSubmittedAt is the only submission source.
  readonly isSubmitted?: boolean | undefined;
  readonly archived?: boolean | undefined;
  readonly itemCount?: number | undefined;
  readonly riskCount?: number | undefined;
  readonly productCount?: number | undefined;
  // Unfinished risks and decisions the own source section still keeps.
  // Fill From never copies them; the count only says so.
  readonly retainedDraftCount?: number | undefined;
}
