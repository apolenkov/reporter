import {
  type ItemOutcomeEvent,
  itemOutcomeEventSchema,
  type ItemResolution,
  itemResolutionSchema,
} from "@weeklyreport/shared";

import type {
  PrismaReportSectionWithRelations as SectionRow,
  RecordCommentRow,
  SectionReviewRow,
} from "../report-sections.include.js";

interface CommentView {
  id: string;
  reviewerId: string;
  reviewerName: string;
  text: string;
  createdAt: Date;
}

interface ReviewView {
  isCurrent: boolean;
  isReturnPending: boolean;
  createdAt: Date;
  comment?: string;
  reviewerId: string;
  reviewerName: string;
  verdict: string;
  judgedVersion: number;
}

const toCommentViews = (comments: readonly RecordCommentRow[]): CommentView[] =>
  comments.map((comment) => ({
    id: comment.id,
    reviewerId: comment.reviewerId,
    reviewerName: comment.reviewer.name,
    text: comment.text,
    createdAt: comment.createdAt,
  }));

// A changes request and its revocation share a transaction, but the two
// timestamps come from separate writes. Allow ten seconds for that gap.
const RETURN_WRITE_TOLERANCE_MS = 10_000;

export const toReviewViews = (
  reviews: readonly SectionReviewRow[],
  { version, status, revokedAt }: Pick<SectionRow, "version" | "status" | "revokedAt">,
): ReviewView[] => {
  const latest = reviews.reduce((max, review) => Math.max(max, review.judgedVersion), 0);
  return reviews.map((review) => ({
    reviewerId: review.reviewerId,
    reviewerName: review.reviewer.name,
    verdict: review.verdict === "approved" ? "approved" : "changes_requested",
    judgedVersion: review.judgedVersion,
    ...(review.comment ? { comment: review.comment } : {}),
    isCurrent: review.judgedVersion === version,
    isReturnPending:
      status === "draft" &&
      review.verdict === "changes_requested" &&
      review.judgedVersion === latest &&
      (!revokedAt || review.updatedAt.getTime() >= revokedAt.getTime() - RETURN_WRITE_TOLERANCE_MS),
    createdAt: review.createdAt,
  }));
};

interface ItemView {
  id: string;
  stableId: string;
  projectId: string | null;
  activityId: string | null;
  type: SectionRow["items"][number]["type"];
  text: string;
  tag: string;
  workflowStatus: SectionRow["items"][number]["workflowStatus"];
  carriedOver: boolean;
  priorityRank: number | null;
  pausedReason: string | null;
  nextStepText: string | null;
  resolution: ItemResolution | null;
  outcomeHistory: readonly ItemOutcomeEvent[];
  stageNames: string[];
  comments: CommentView[];
}

const groupOutcomeHistory = (
  events: SectionRow["itemOutcomeEvents"],
): ReadonlyMap<string, readonly ItemOutcomeEvent[]> => {
  const history = new Map<string, ItemOutcomeEvent[]>();
  for (const event of events) {
    const entry = itemOutcomeEventSchema.parse({
      id: event.id,
      stableId: event.stableId,
      outcome: event.outcome,
      reason: event.reason,
      actorId: event.actorId,
      actorName: event.actorName,
      occurredAt: event.occurredAt.toISOString(),
      beforeState: event.beforeState,
      afterState: event.afterState,
      reversesEventId: event.reversesEventId,
    });
    const entries = history.get(event.stableId) ?? [];
    entries.push(entry);
    history.set(event.stableId, entries);
  }
  return history;
};

export const toItemViews = (
  items: SectionRow["items"],
  events: SectionRow["itemOutcomeEvents"],
): ItemView[] => {
  const history = groupOutcomeHistory(events);
  return items.map((item) => ({
    id: item.id,
    stableId: item.stableId,
    projectId: item.projectId,
    activityId: item.activityId,
    type: item.type,
    text: item.text,
    tag: item.tag,
    workflowStatus: item.workflowStatus,
    carriedOver: item.carriedOver,
    priorityRank: item.priorityRank ?? null,
    pausedReason: item.pausedReason ?? null,
    nextStepText: item.nextStepText ?? null,
    resolution: item.resolution == null ? null : itemResolutionSchema.parse(item.resolution),
    outcomeHistory: history.get(item.stableId) ?? [],
    stageNames: item.stageNames,
    comments: toCommentViews(item.recordComments),
  }));
};

interface RiskView {
  id: string;
  stableId: string;
  projectId: string | null;
  activityId: string | null;
  risk: string;
  impact: string | null;
  mitigation: string | null;
  severity: string;
  stageNames: string[];
  comments: CommentView[];
}

export const toRiskViews = (risks: SectionRow["risks"]): RiskView[] =>
  risks.map((risk) => ({
    id: risk.id,
    stableId: risk.stableId,
    projectId: risk.projectId,
    activityId: risk.activityId,
    risk: risk.risk,
    impact: risk.impact,
    mitigation: risk.mitigation,
    severity: risk.severity,
    stageNames: risk.stageNames,
    comments: toCommentViews(risk.recordComments),
  }));

interface DecisionView {
  id: string;
  stableId: string;
  text: string;
  owner: string;
  deadline: Date | null;
  impact: string | null;
  resolvedAt: Date | null;
  stageNames: string[];
  productId: string | undefined;
  activityId: string | undefined;
  comments: CommentView[];
}

export const toDecisionViews = (decisions: SectionRow["decisions"]): DecisionView[] =>
  decisions.map((decision) => ({
    id: decision.id,
    stableId: decision.stableId,
    text: decision.text,
    owner: decision.owner,
    deadline: decision.deadline,
    impact: decision.impact,
    resolvedAt: decision.resolvedAt,
    stageNames: decision.stageNames,
    productId: decision.productId ?? undefined,
    activityId: decision.activityId ?? undefined,
    comments: toCommentViews(decision.recordComments),
  }));
