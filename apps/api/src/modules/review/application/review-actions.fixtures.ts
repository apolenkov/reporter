import type { UserSession } from "@weeklyreport/shared";
import { type Mock, vi } from "vitest";

import type {
  RecordAnchor,
  ReviewActionsRepository,
  VerdictContext,
} from "./review-actions.service";

export const GROUP_A = "a0000000-0000-4000-8000-0000000000a1";
export const GROUP_B = "b0000000-0000-4000-8000-0000000000b1";
export const SECTION = "c0000000-0000-4000-8000-0000000000c1";
export const ITEM = "d0000000-0000-4000-8000-0000000000d1";
export const REPORT = "e0000000-0000-4000-8000-0000000000e1";

function session(overrides: Partial<UserSession>): UserSession {
  return {
    userId: "f0000000-0000-4000-8000-0000000000f1",
    email: "u@test.local",
    name: "U",
    role: "viewer",
    ...overrides,
  };
}

export const adminSession = session({ role: "admin" });
export const headA = session({ role: "head", reportingGroupId: GROUP_A });
export const headB = session({ role: "head", reportingGroupId: GROUP_B });
export const reviewerA = session({ role: "viewer", viewerGroupAccess: [GROUP_A] });
export const leadSession = session({ role: "lead", reportingGroupId: GROUP_A });

interface RepoOverrides {
  anchorGroup?: string | null;
  verdictContext?: VerdictContext;
  canReview?: boolean;
  commentContext?: { reviewerId: string; groupId: string | null } | null;
}

interface RepoFixture {
  repo: ReviewActionsRepository;
  insertComment: Mock<ReviewActionsRepository["insertComment"]>;
  postVerdict: Mock<ReviewActionsRepository["postVerdict"]>;
  acknowledge: Mock<ReviewActionsRepository["acknowledge"]>;
  deleteComment: Mock<ReviewActionsRepository["deleteComment"]>;
}

type WriteFakes = Omit<RepoFixture, "repo">;

function buildWriteFakes(): WriteFakes {
  const insertComment = vi.fn((actor: { userId: string }, anchor: RecordAnchor) =>
    Promise.resolve({
      id: "aa000000-0000-4000-8000-0000000000aa",
      reviewerId: actor.userId,
      reviewerName: "R",
      text: "please fix",
      createdAt: new Date("2026-06-01T00:00:00.000Z"),
      ...anchor,
    }),
  );
  const postVerdict = vi.fn<ReviewActionsRepository["postVerdict"]>();
  const acknowledge = vi.fn((actor: { userId: string }) =>
    Promise.resolve({
      userId: actor.userId,
      reportId: REPORT,
      groupId: GROUP_A,
      seenAt: new Date("2026-06-01T00:00:00.000Z"),
    }),
  );
  const deleteComment = vi.fn<ReviewActionsRepository["deleteComment"]>(() => Promise.resolve());
  return { insertComment, postVerdict, acknowledge, deleteComment };
}

type ReadFakes = Pick<
  ReviewActionsRepository,
  "getRecordAnchorGroup" | "getViewerCanReview" | "getCommentContext" | "getVerdictContext"
>;

function buildReadFakes(overrides: RepoOverrides): ReadFakes {
  return {
    getRecordAnchorGroup: vi.fn(() =>
      Promise.resolve(
        overrides.anchorGroup === undefined
          ? { groupId: GROUP_A }
          : { groupId: overrides.anchorGroup },
      ),
    ),
    getViewerCanReview: vi.fn(() => Promise.resolve(overrides.canReview ?? false)),
    getCommentContext: vi.fn(() =>
      Promise.resolve(
        overrides.commentContext === undefined
          ? { reviewerId: "x", groupId: GROUP_A }
          : overrides.commentContext,
      ),
    ),
    getVerdictContext: vi.fn(() =>
      Promise.resolve<VerdictContext>(
        overrides.verdictContext ?? { groupId: GROUP_A, periodStatus: "open", archived: false },
      ),
    ),
  };
}

export function buildRepo(overrides: RepoOverrides = {}): RepoFixture {
  const fakes = buildWriteFakes();
  const repo: ReviewActionsRepository = {
    ...fakes,
    ...buildReadFakes(overrides),
    insertLeadItemComment: vi.fn(),
    readLeadItemDiscussion: vi.fn(),
    listAcknowledgements: vi.fn(() => Promise.resolve([])),
  };
  return { repo, ...fakes };
}
