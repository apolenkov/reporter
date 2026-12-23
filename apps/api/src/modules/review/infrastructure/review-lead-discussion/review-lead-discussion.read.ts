import { Prisma } from "@prisma/client";
import type {
  LeadItemDiscussionInput,
  LeadItemDiscussionView,
  RecordCommentView,
} from "@weeklyreport/shared";

import type { PrismaService } from "../../../../infrastructure/prisma/prisma.service.js";
import { editableReportLifecycleWhere } from "../../../../lib/logger/report-lifecycle.js";
import type { ReviewWriteActor } from "../../application/review-actions.service.js";

const UNAVAILABLE = { status: "unavailable" } as const;

export const commentSelect = {
  id: true,
  reviewerId: true,
  text: true,
  createdAt: true,
  reviewer: { select: { name: true } },
} as const;

interface CommentRow {
  readonly id: string;
  readonly reviewerId: string;
  readonly text: string;
  readonly createdAt: Date;
  readonly reviewer: { readonly name: string };
}

export function toCommentView(row: CommentRow): RecordCommentView {
  return {
    id: row.id,
    reviewerId: row.reviewerId,
    reviewerName: row.reviewer.name,
    text: row.text,
    createdAt: row.createdAt,
  };
}

export async function isActiveLead(tx: Prisma.TransactionClient, userId: string): Promise<boolean> {
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: { isActive: true, role: true },
  });
  if (!user?.isActive) return false;
  return user.role === "lead";
}

function findOwnEditableSection(
  tx: Prisma.TransactionClient,
  authorId: string,
  reportSectionId: string,
) {
  return tx.reportSection.findFirst({
    where: {
      id: reportSectionId,
      authorId,
      report: editableReportLifecycleWhere(),
    },
    select: { id: true },
  });
}

function findItemWithComments(
  tx: Prisma.TransactionClient,
  reportSectionId: string,
  stableId: string,
) {
  return tx.item.findUnique({
    where: {
      reportSectionId_stableId: { reportSectionId, stableId },
    },
    select: {
      recordComments: {
        select: commentSelect,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
    },
  });
}

async function readDiscussionSnapshot(
  tx: Prisma.TransactionClient,
  actor: ReviewWriteActor,
  input: LeadItemDiscussionInput,
): Promise<LeadItemDiscussionView> {
  if (!(await isActiveLead(tx, actor.userId))) return UNAVAILABLE;
  const section = await findOwnEditableSection(tx, actor.userId, input.reportSectionId);
  if (!section) return UNAVAILABLE;
  const item = await findItemWithComments(tx, section.id, input.stableId);
  if (!item) return UNAVAILABLE;
  return {
    status: "available",
    comments: item.recordComments.map(toCommentView),
  };
}

/**
 * Reads one own-Lead item discussion in a single repeatable-read snapshot:
 * active Lead, own section, editable report lifecycle, the lineage's current
 * item and its comments ordered by time and id. Read-only: it takes no write
 * fence, creates nothing and returns no whole section. Every logical denial is
 * the same "unavailable" answer; storage failures propagate as errors.
 */
export function readLeadItemDiscussion(
  prisma: PrismaService,
  actor: ReviewWriteActor,
  input: LeadItemDiscussionInput,
): Promise<LeadItemDiscussionView> {
  return prisma.$transaction((tx) => readDiscussionSnapshot(tx, actor, input), {
    isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
  });
}
