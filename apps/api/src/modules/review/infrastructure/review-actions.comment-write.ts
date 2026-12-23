import type { Prisma } from "@prisma/client";
import { isCompleteDecision, isCompleteRisk, type RecordCommentView } from "@weeklyreport/shared";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import { isForeignKeyViolation } from "../../../lib/logger/prisma-foreign-key-violation.js";
import { lockCurrentEditableReport } from "../../../lib/logger/report-lifecycle.js";
import { ReviewNotFoundError } from "../application/review.service.js";
import type { RecordAnchor, ReviewWriteActor } from "../application/review-actions.service.js";
import {
  commentSelect,
  isActiveLead,
  toCommentView,
} from "./review-lead-discussion/review-lead-discussion.read.js";
import {
  assertReviewEntitlement,
  lockEditableReport,
  lockReviewUsers,
} from "./review-lead-discussion/review-write-gate.js";

type RecordKind = "item" | "risk" | "decision";

// Every anchor-resolution failure reports the same not-found shape.
function throwAnchorNotFound(): never {
  throw new ReviewNotFoundError("Record not found.");
}

interface AnchorLineageRow {
  readonly stableId: string;
  readonly reportSectionId: string;
  readonly reportSection: { reportId: string; authorId: string };
}

interface AnchorLineage {
  readonly kind: RecordKind;
  readonly stableId: string;
  readonly reportSectionId: string;
  readonly reportId: string;
  readonly authorId: string;
}

const anchorLineageSelect = {
  stableId: true,
  reportSectionId: true,
  reportSection: { select: { reportId: true, authorId: true } },
} as const;

function toLineage(kind: RecordKind, row: AnchorLineageRow | null): AnchorLineage {
  if (row === null) throwAnchorNotFound();
  return {
    kind,
    stableId: row.stableId,
    reportSectionId: row.reportSectionId,
    reportId: row.reportSection.reportId,
    authorId: row.reportSection.authorId,
  };
}

async function loadAnchorLineage(
  tx: Prisma.TransactionClient,
  anchor: RecordAnchor,
): Promise<AnchorLineage> {
  if (anchor.itemId !== undefined) {
    const row = await tx.item.findUnique({
      where: { id: anchor.itemId },
      select: anchorLineageSelect,
    });
    return toLineage("item", row);
  }
  if (anchor.riskId !== undefined) {
    const row = await tx.risk.findUnique({
      where: { id: anchor.riskId },
      select: anchorLineageSelect,
    });
    return toLineage("risk", row);
  }
  if (anchor.decisionId !== undefined) {
    const row = await tx.decision.findUnique({
      where: { id: anchor.decisionId },
      select: anchorLineageSelect,
    });
    return toLineage("decision", row);
  }
  throwAnchorNotFound();
}

interface CurrentAnchor {
  readonly id: string;
  /** False only for a risk or decision whose required details are missing. */
  readonly complete: boolean;
}

interface LineageKey {
  readonly reportSectionId_stableId: { reportSectionId: string; stableId: string };
}

async function loadCurrentItem(
  tx: Prisma.TransactionClient,
  where: LineageKey,
): Promise<CurrentAnchor> {
  const row = await tx.item.findUnique({ where, select: { id: true } });
  if (row === null) throwAnchorNotFound();
  return { id: row.id, complete: true };
}

async function loadCurrentRisk(
  tx: Prisma.TransactionClient,
  where: LineageKey,
): Promise<CurrentAnchor> {
  const row = await tx.risk.findUnique({
    where,
    select: { id: true, impact: true, mitigation: true },
  });
  if (row === null) throwAnchorNotFound();
  return { id: row.id, complete: isCompleteRisk(row) };
}

async function loadCurrentDecision(
  tx: Prisma.TransactionClient,
  where: LineageKey,
): Promise<CurrentAnchor> {
  const row = await tx.decision.findUnique({
    where,
    select: { id: true, impact: true },
  });
  if (row === null) throwAnchorNotFound();
  return { id: row.id, complete: isCompleteDecision(row) };
}

// Re-read under the locks: the row that now carries the lineage, and whether
// a risk or decision is finished. Items have no unfinished state.
async function loadCurrentAnchor(
  tx: Prisma.TransactionClient,
  lineage: AnchorLineage,
): Promise<CurrentAnchor> {
  const where = {
    reportSectionId_stableId: {
      reportSectionId: lineage.reportSectionId,
      stableId: lineage.stableId,
    },
  };
  if (lineage.kind === "item") return loadCurrentItem(tx, where);
  if (lineage.kind === "risk") return loadCurrentRisk(tx, where);
  return loadCurrentDecision(tx, where);
}

// The anchor FK a P2003 can trip — only a violation on THIS constraint means
// the record vanished between the lineage re-read and the insert. A P2003 on
// the reviewer FK (reviewer deleted mid-transaction) is a different integrity
// failure and must NOT be reported as a missing record.
const ANCHOR_FK_CONSTRAINT: Record<RecordKind, string> = {
  item: "RecordComment_itemId_fkey",
  risk: "RecordComment_riskId_fkey",
  decision: "RecordComment_decisionId_fkey",
};

interface NewComment {
  readonly anchorId: string;
  readonly reviewerId: string;
  readonly text: string;
}

function anchorForeignKeys(kind: RecordKind, anchorId: string) {
  return {
    itemId: kind === "item" ? anchorId : null,
    riskId: kind === "risk" ? anchorId : null,
    decisionId: kind === "decision" ? anchorId : null,
  };
}

async function createComment(
  tx: Prisma.TransactionClient,
  lineage: AnchorLineage,
  { anchorId, reviewerId, text }: NewComment,
): Promise<RecordCommentView> {
  try {
    const created = await tx.recordComment.create({
      data: { reviewerId, text, ...anchorForeignKeys(lineage.kind, anchorId) },
      select: commentSelect,
    });
    return toCommentView(created);
  } catch (error) {
    if (
      isForeignKeyViolation(error, {
        index: ANCHOR_FK_CONSTRAINT[lineage.kind],
      })
    ) {
      throwAnchorNotFound();
    }
    throw error;
  }
}

// The section must still belong to the author seen before the locks.
async function assertSectionReviewable(
  tx: Prisma.TransactionClient,
  actor: ReviewWriteActor,
  lineage: AnchorLineage,
): Promise<void> {
  const section = await tx.reportSection.findFirst({
    where: { id: lineage.reportSectionId, reportId: lineage.reportId },
    select: {
      authorId: true,
      author: { select: { reportingGroupId: true } },
    },
  });
  if (!section) throwAnchorNotFound();
  if (section.authorId !== lineage.authorId) throwAnchorNotFound();
  const groupId = section.author.reportingGroupId;
  if (!groupId) throw new ReviewNotFoundError("Review group not found.");
  await assertReviewEntitlement(tx, actor, groupId);
}

interface AnchoredComment {
  readonly anchor: RecordAnchor;
  readonly text: string;
}

// Takes the same Report-row lock ordering as the section delete-recreate
// transaction, then anchors the comment by durable lineage.
export function insertCoordinatedComment(
  prisma: PrismaService,
  actor: ReviewWriteActor,
  { anchor, text }: AnchoredComment,
): Promise<RecordCommentView> {
  return prisma.$transaction(async (tx) => {
    const lineage = await loadAnchorLineage(tx, anchor);
    await lockReviewUsers(tx, [actor.userId, lineage.authorId]);
    await lockEditableReport(tx, lineage.reportId);
    await assertSectionReviewable(tx, actor, lineage);
    const current = await loadCurrentAnchor(tx, lineage);
    // An unfinished risk or decision is its author's private draft (openspec:
    // record-comment-save-coordination): to anyone else it is not found, with
    // the same answer as a record that does not exist.
    if (!current.complete && actor.userId !== lineage.authorId) {
      throwAnchorNotFound();
    }
    return createComment(tx, lineage, {
      anchorId: current.id,
      reviewerId: actor.userId,
      text,
    });
  });
}

// A participant missing at lock time reads like a missing record to the Lead.
async function lockReplyUsers(
  tx: Prisma.TransactionClient,
  userIds: readonly string[],
): Promise<void> {
  try {
    await lockReviewUsers(tx, userIds);
  } catch (error) {
    if (error instanceof ReviewNotFoundError) throwAnchorNotFound();
    throw error;
  }
}

async function lockOwnEditableSection(
  tx: Prisma.TransactionClient,
  actorUserId: string,
  lineage: AnchorLineage,
): Promise<void> {
  // Lifecycle-only eligibility; do not imply globally latest-period selection.
  const gate = await lockCurrentEditableReport(tx, {
    reportId: lineage.reportId,
  });
  if (gate.kind !== "editable") throwAnchorNotFound();
  const section = await tx.reportSection.findFirst({
    where: { id: lineage.reportSectionId, reportId: lineage.reportId },
    select: { authorId: true },
  });
  if (section?.authorId !== lineage.authorId || section.authorId !== actorUserId) {
    throwAnchorNotFound();
  }
}

interface LeadReply {
  readonly itemId: string;
  readonly text: string;
}

/** Lead replies share lineage/insert mechanics, never reviewer entitlement. */
export function insertCoordinatedLeadItemComment(
  prisma: PrismaService,
  actor: ReviewWriteActor,
  { itemId, text }: LeadReply,
): Promise<RecordCommentView> {
  return prisma.$transaction(async (tx) => {
    const lineage = await loadAnchorLineage(tx, { itemId });
    await lockReplyUsers(tx, [actor.userId, lineage.authorId]);
    await lockOwnEditableSection(tx, actor.userId, lineage);
    const activeLead = await isActiveLead(tx, actor.userId);
    if (!activeLead || actor.role !== "lead") throwAnchorNotFound();
    const { id: anchorId } = await loadCurrentAnchor(tx, lineage);
    return createComment(tx, lineage, { anchorId, reviewerId: actor.userId, text });
  });
}
