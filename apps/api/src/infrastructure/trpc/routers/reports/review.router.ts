import { TRPCError } from "@trpc/server";
import {
  leadItemCommentInputSchema,
  leadItemDiscussionInputSchema,
  reviewAcknowledgeInputSchema,
  reviewCommentInputSchema,
  reviewDeleteCommentInputSchema,
  reviewListAcknowledgementsInputSchema,
  reviewVerdictInputSchema,
  type SubmissionDashboardRow,
} from "@weeklyreport/shared";
import type { z } from "zod";

import type { PublicationService } from "../../../../modules/publication/index.js";
import type { ReviewService } from "../../../../modules/review/index.js";
import type { ReviewActionsService } from "../../../../modules/review/index.js";
import type { WeeklyReportService } from "../../../../modules/weekly-report/index.js";
import { withDomainErrorMapping } from "../../trpc/trpc.error-mapper.js";
import {
  captureMutationAuditInputMiddleware,
  headProcedure,
  leadershipProcedure,
  leadProcedure,
  router,
  type TrpcMutationProcedure,
  type TrpcQueryProcedure,
  type TrpcRouterOf,
} from "../../trpc/trpc.middleware.js";

interface ReviewRouterDeps {
  weeklyReportService: WeeklyReportService;
  reviewService: ReviewService;
  publicationService: PublicationService;
  // Required: missing wiring must fail loud, never surface empty success.
  // Per-group scope + reviewer designation are enforced inside the service.
  reviewActionsService: ReviewActionsService;
}

interface ReviewRouterRecordFields {
  leadItemDiscussion: TrpcQueryProcedure<
    z.input<typeof leadItemDiscussionInputSchema>,
    Awaited<ReturnType<ReviewActionsService["readOwnItemDiscussion"]>>
  >;
  leadItemComment: TrpcMutationProcedure<
    z.input<typeof leadItemCommentInputSchema>,
    Awaited<ReturnType<ReviewActionsService["commentOwnItem"]>>
  >;
  dashboard: TrpcQueryProcedure<void, SubmissionDashboardRow[]>;
  assembledReport: TrpcQueryProcedure<
    void,
    Awaited<ReturnType<PublicationService["getAssembledPreview"]>>
  >;
  acknowledge: TrpcMutationProcedure<
    z.input<typeof reviewAcknowledgeInputSchema>,
    Awaited<ReturnType<ReviewActionsService["acknowledge"]>>
  >;
  acknowledgements: TrpcQueryProcedure<
    z.input<typeof reviewListAcknowledgementsInputSchema>,
    Awaited<ReturnType<ReviewActionsService["listAcknowledgements"]>>
  >;
  comment: TrpcMutationProcedure<
    z.input<typeof reviewCommentInputSchema>,
    Awaited<ReturnType<ReviewActionsService["comment"]>>
  >;
  deleteComment: TrpcMutationProcedure<
    z.input<typeof reviewDeleteCommentInputSchema>,
    Awaited<ReturnType<ReviewActionsService["deleteComment"]>>
  >;
  verdict: TrpcMutationProcedure<
    z.input<typeof reviewVerdictInputSchema>,
    Awaited<ReturnType<ReviewActionsService["verdict"]>>
  >;
}

export type ReviewRouterRecord = {
  [TKey in keyof ReviewRouterRecordFields]: ReviewRouterRecordFields[TKey];
};

type ReviewRouter = TrpcRouterOf<ReviewRouterRecord>;

function createAcknowledgementProcedures(deps: ReviewRouterDeps) {
  return {
    // Group-level "seen" receipt — any access-holder (scope check only).
    acknowledge: leadershipProcedure
      .input(reviewAcknowledgeInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input, ctx }) =>
        withDomainErrorMapping(() => deps.reviewActionsService.acknowledge(ctx.session, input)),
      ),

    // Who has acknowledged the group's report this period (head surface).
    acknowledgements: leadershipProcedure
      .input(reviewListAcknowledgementsInputSchema)
      .query(({ input, ctx }) =>
        withDomainErrorMapping(() =>
          deps.reviewActionsService.listAcknowledgements(ctx.session, input),
        ),
      ),
  };
}

// Reviewer actions retain their leadership chain and per-group entitlement.
function createReviewActionProcedures(deps: ReviewRouterDeps) {
  return {
    ...createAcknowledgementProcedures(deps),

    // Per-record comment — designated reviewer for the record's group.
    comment: leadershipProcedure
      .input(reviewCommentInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input, ctx }) =>
        withDomainErrorMapping(() => deps.reviewActionsService.comment(ctx.session, input)),
      ),

    deleteComment: leadershipProcedure
      .input(reviewDeleteCommentInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input, ctx }) =>
        withDomainErrorMapping(() => deps.reviewActionsService.deleteComment(ctx.session, input)),
      ),

    // Per-section verdict; `changes_requested` auto-un-submits, race-safe.
    verdict: leadershipProcedure
      .input(reviewVerdictInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input, ctx }) =>
        withDomainErrorMapping(() => deps.reviewActionsService.verdict(ctx.session, input)),
      ),
  };
}

function createLeadDiscussionProcedures(deps: ReviewRouterDeps) {
  return {
    // Private live read: the ingress marks it no-store.
    leadItemDiscussion: leadProcedure
      .input(leadItemDiscussionInputSchema)
      .query(({ input, ctx }) =>
        withDomainErrorMapping(() =>
          deps.reviewActionsService.readOwnItemDiscussion(ctx.session, input),
        ),
      ),

    leadItemComment: leadProcedure
      .input(leadItemCommentInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input, ctx }) =>
        withDomainErrorMapping(() => deps.reviewActionsService.commentOwnItem(ctx.session, input)),
      ),
  };
}

// review.dashboard is headProcedure — defense-in-depth: only heads (and
// admins, aliased) see the submission dashboard.
function dashboardProcedure(deps: ReviewRouterDeps) {
  return headProcedure.query(({ ctx }) =>
    withDomainErrorMapping(async () => {
      // Resolve from the DB, not ctx.session.activeReportId (baked into the
      // JWT at login, can be stale). assembledReport uses this same current
      // editable-period resolver.
      const reportId = await deps.weeklyReportService.getCurrentEditableId(ctx.session);

      if (!reportId) {
        return [];
      }

      return deps.reviewService.getSubmissionDashboard(reportId, ctx.session);
    }),
  );
}

function assembledReportProcedure(deps: ReviewRouterDeps) {
  return headProcedure.query(({ ctx }) =>
    withDomainErrorMapping(async () => {
      const reportId = await deps.weeklyReportService.getCurrentEditableId(ctx.session);

      if (!reportId) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "No active period.",
        });
      }

      return deps.publicationService.getAssembledPreview(reportId, ctx.session);
    }),
  );
}

export function createReviewRouter(deps: ReviewRouterDeps): ReviewRouter {
  return router({
    ...createLeadDiscussionProcedures(deps),
    dashboard: dashboardProcedure(deps),
    assembledReport: assembledReportProcedure(deps),
    ...createReviewActionProcedures(deps),
  });
}
