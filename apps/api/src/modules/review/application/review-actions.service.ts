import {
  type LeadItemCommentInput,
  type LeadItemDiscussionInput,
  type LeadItemDiscussionView,
  leadItemDiscussionViewSchema,
  type PeriodStatus,
  type RecordCommentView,
  recordCommentViewSchema,
  type ReviewAcknowledgementView,
  reviewAcknowledgementViewSchema,
  type ReviewCommentInput,
  type ReviewVerdict,
  type ReviewVerdictResult,
  reviewVerdictResultSchema,
} from "@weeklyreport/shared";

import {
  isDesignatedReviewer,
  isEditablePeriod,
  type ReviewSession,
  scopeCoversGroup,
} from "../domain/review-authz.js";
import { ReviewAccessError, ReviewConstraintError, ReviewNotFoundError } from "./review.service.js";

interface ReturnedSectionEmailLogger {
  error(message: string, context?: Record<string, unknown>): void;
}

export interface ReturnedSectionEmailNotifier {
  requestReturnedSectionEmail(input: {
    readonly reportSectionId: string;
    readonly reviewerId: string;
    readonly sectionVersion: number;
    readonly reason: string;
  }): Promise<void>;
}

// A comment's single record anchor (exactly one set; the shared Zod input
// enforces that before this layer).
export interface RecordAnchor {
  readonly itemId?: string;
  readonly riskId?: string;
  readonly decisionId?: string;
}

export type ReviewWriteActor = Pick<ReviewSession, "userId" | "role" | "reportingGroupId">;

// Section facts a verdict reads — owning group and period lifecycle.
export interface VerdictContext {
  readonly groupId: string | null;
  readonly periodStatus: PeriodStatus;
  readonly archived: boolean;
}

export interface PostVerdictParams {
  readonly sectionId: string;
  readonly reviewerId: string;
  readonly verdict: ReviewVerdict;
  // Reviewer reason; present exactly for changes_requested (input schema).
  readonly comment?: string | undefined;
  // The client-loaded version drives both the optimistic lock and the version
  // stamped on the verdict, so a stale judgement can never be persisted.
  readonly expectedVersion: number;
}

export interface ReviewActionsRepository {
  readLeadItemDiscussion(
    actor: ReviewWriteActor,
    input: LeadItemDiscussionInput,
  ): Promise<LeadItemDiscussionView>;
  insertLeadItemComment(
    actor: ReviewWriteActor,
    itemId: string,
    text: string,
  ): Promise<RecordCommentView>;
  acknowledge(
    actor: ReviewWriteActor,
    reportId: string,
    groupId: string,
  ): Promise<ReviewAcknowledgementView>;
  listAcknowledgements(reportId: string, groupId: string): Promise<ReviewAcknowledgementView[]>;
  getRecordAnchorGroup(
    anchor: RecordAnchor,
    actorUserId: string,
  ): Promise<{ groupId: string | null } | null>;
  getViewerCanReview(userId: string, groupId: string): Promise<boolean>;
  insertComment(
    actor: ReviewWriteActor,
    anchor: RecordAnchor,
    text: string,
  ): Promise<RecordCommentView>;
  getCommentContext(
    commentId: string,
    actorUserId: string,
  ): Promise<{ reviewerId: string; groupId: string | null } | null>;
  deleteComment(commentId: string, actor: ReviewWriteActor): Promise<void>;
  getVerdictContext(sectionId: string): Promise<VerdictContext | null>;
  postVerdict(params: PostVerdictParams): Promise<{ unsubmitted: boolean }>;
}

// DI token binding the ReviewActionsRepository port to its adapter at the
// module boundary — the service depends on the port, not the prisma class.
export const REVIEW_ACTIONS_REPOSITORY = Symbol("ReviewActionsRepository");

function toAnchor(input: ReviewCommentInput): RecordAnchor {
  return {
    ...(input.itemId === undefined ? {} : { itemId: input.itemId }),
    ...(input.riskId === undefined ? {} : { riskId: input.riskId }),
    ...(input.decisionId === undefined ? {} : { decisionId: input.decisionId }),
  };
}

interface VerdictRequest {
  reportSectionId: string;
  verdict: ReviewVerdict;
  version: number;
  comment?: string | undefined;
}

// Router owns leadership-chain authz; this service enforces per-group scope
// and reviewer designation on the write surface.
export class ReviewActionsService {
  constructor(
    private readonly repository: ReviewActionsRepository,
    private readonly returnedSectionNotifier?: ReturnedSectionEmailNotifier,
    private readonly logger?: ReturnedSectionEmailLogger,
  ) {}

  async readOwnItemDiscussion(
    session: ReviewSession,
    input: LeadItemDiscussionInput,
  ): Promise<LeadItemDiscussionView> {
    if (session.role !== "lead") return { status: "unavailable" };
    return leadItemDiscussionViewSchema.parse(
      await this.repository.readLeadItemDiscussion(session, input),
    );
  }

  async commentOwnItem(
    session: ReviewSession,
    input: LeadItemCommentInput,
  ): Promise<RecordCommentView> {
    if (session.role !== "lead") {
      throw new ReviewNotFoundError("Record not found.");
    }
    const comment = await this.repository.insertLeadItemComment(session, input.itemId, input.text);
    return recordCommentViewSchema.parse(comment);
  }

  async acknowledge(
    session: ReviewSession,
    input: { reportId: string; groupId: string },
  ): Promise<ReviewAcknowledgementView> {
    this.assertScope(session, input.groupId);
    const ack = await this.repository.acknowledge(session, input.reportId, input.groupId);
    return reviewAcknowledgementViewSchema.parse(ack);
  }

  async listAcknowledgements(
    session: ReviewSession,
    input: { reportId: string; groupId: string },
  ): Promise<ReviewAcknowledgementView[]> {
    this.assertScope(session, input.groupId);
    const acks = await this.repository.listAcknowledgements(input.reportId, input.groupId);
    const parsed = reviewAcknowledgementViewSchema.array().parse(acks);
    // Head/Admin keep the scoped named roster; every other
    // admitted role reads only the caller's own receipt. The head/admin allowlist
    // fails closed if the leadership chain ever admits another role.
    if (session.role === "head" || session.role === "admin") return parsed;
    return parsed
      .filter((ack) => ack.userId === session.userId)
      .map(({ userId, reportId, groupId, seenAt }) => ({
        userId,
        reportId,
        groupId,
        seenAt,
      }));
  }

  async comment(session: ReviewSession, input: ReviewCommentInput): Promise<RecordCommentView> {
    const anchor = toAnchor(input);
    const context = await this.repository.getRecordAnchorGroup(anchor, session.userId);
    if (!context) {
      throw new ReviewNotFoundError("Record not found.");
    }
    await this.assertReviewer(session, context.groupId);
    const comment = await this.repository.insertComment(session, anchor, input.text);
    return recordCommentViewSchema.parse(comment);
  }

  async deleteComment(
    session: ReviewSession,
    input: { commentId: string },
  ): Promise<{ success: true }> {
    const context = await this.repository.getCommentContext(input.commentId, session.userId);
    if (!context) {
      throw new ReviewNotFoundError("Comment not found.");
    }
    // Author may delete their own comment; admin deletes anywhere; the head of
    // the comment's group deletes any comment in their group. A plain
    // designated reviewer must not delete another reviewer's comment.
    const isAuthor = session.userId === context.reviewerId;
    const isGroupHead =
      session.role === "head" &&
      context.groupId !== null &&
      session.reportingGroupId === context.groupId;
    if (session.role !== "admin" && !isAuthor && !isGroupHead) {
      throw new ReviewAccessError("You can only delete your own review comment.");
    }
    await this.repository.deleteComment(input.commentId, session);
    return { success: true };
  }

  async verdict(session: ReviewSession, input: VerdictRequest): Promise<ReviewVerdictResult> {
    await this.assertVerdictAllowed(session, input.reportSectionId);
    const { unsubmitted } = await this.repository.postVerdict({
      sectionId: input.reportSectionId,
      reviewerId: session.userId,
      verdict: input.verdict,
      ...(input.comment === undefined ? {} : { comment: input.comment }),
      expectedVersion: input.version,
    });
    if (input.verdict === "changes_requested" && input.comment !== undefined) {
      // Awaited so the outbox row exists before the reviewer is answered: the
      // notifier does not wait for the queue, and the method logs its failures.
      await this.notifyReturnedSection({
        reportSectionId: input.reportSectionId,
        reviewerId: session.userId,
        sectionVersion: input.version,
        reason: input.comment,
      });
    }
    return reviewVerdictResultSchema.parse({
      verdict: input.verdict,
      judgedVersion: input.version,
      unsubmitted,
    });
  }

  private async assertVerdictAllowed(
    session: ReviewSession,
    reportSectionId: string,
  ): Promise<void> {
    const context = await this.repository.getVerdictContext(reportSectionId);
    if (!context) {
      throw new ReviewNotFoundError("Section not found.");
    }
    await this.assertReviewer(session, context.groupId);
    if (!isEditablePeriod(context)) {
      throw new ReviewConstraintError("This period is not editable; a verdict cannot be recorded.");
    }
  }

  private async notifyReturnedSection(input: {
    readonly reportSectionId: string;
    readonly reviewerId: string;
    readonly sectionVersion: number;
    readonly reason: string;
  }): Promise<void> {
    if (!this.returnedSectionNotifier) return;
    try {
      await this.returnedSectionNotifier.requestReturnedSectionEmail(input);
    } catch (error: unknown) {
      this.logger?.error("returned section email notification failed", {
        reportSectionId: input.reportSectionId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private assertScope(session: ReviewSession, groupId: string): void {
    if (!scopeCoversGroup(session, groupId)) {
      throw new ReviewAccessError("You do not have access to this group's report.");
    }
  }

  private async assertReviewer(session: ReviewSession, groupId: string | null): Promise<void> {
    // Admin is a reviewer everywhere (even a group-less section). Otherwise a
    // group is required: head of THAT group is implicit; a viewer's designation
    // lives on the ViewerGroupAccess row for THAT group (`canReview`).
    if (session.role === "admin") return;
    const canReviewFlag =
      groupId !== null && session.role === "viewer"
        ? await this.repository.getViewerCanReview(session.userId, groupId)
        : false;
    if (groupId === null || !isDesignatedReviewer(session, groupId, canReviewFlag)) {
      throw new ReviewAccessError("You are not a designated reviewer for this group.");
    }
  }
}
