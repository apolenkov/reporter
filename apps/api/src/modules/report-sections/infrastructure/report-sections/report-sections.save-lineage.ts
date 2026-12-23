import type { Prisma } from "@prisma/client";

// Captured by durable stableId+kind (not volatile PK) so comments re-attach
// after saveSection delete-recreates anchor rows.
type RecordKind = "item" | "risk" | "decision";
export interface CapturedComment {
  readonly id: string;
  readonly stableId: string;
  readonly kind: RecordKind;
  readonly reviewerId: string;
  readonly text: string;
  readonly createdAt: Date;
}

const lineageKey = (kind: RecordKind, stableId: string): string => `${kind}::${stableId}`;
interface AnchorRelations {
  item: { stableId: string } | null;
  risk: { stableId: string } | null;
  decision: { stableId: string } | null;
}

function commentAnchor(comment: AnchorRelations): { kind: RecordKind; stableId: string } | null {
  if (comment.item) return { kind: "item", stableId: comment.item.stableId };
  if (comment.risk) return { kind: "risk", stableId: comment.risk.stableId };
  if (comment.decision) return { kind: "decision", stableId: comment.decision.stableId };
  return null;
}

function findSectionComments(tx: Prisma.TransactionClient, sectionId: string) {
  return tx.recordComment.findMany({
    where: {
      OR: [
        { item: { reportSectionId: sectionId } },
        { risk: { reportSectionId: sectionId } },
        { decision: { reportSectionId: sectionId } },
      ],
    },
    select: {
      id: true,
      reviewerId: true,
      text: true,
      createdAt: true,
      item: { select: { stableId: true } },
      risk: { select: { stableId: true } },
      decision: { select: { stableId: true } },
    },
  });
}

interface StoredComment extends AnchorRelations {
  readonly id: string;
  readonly reviewerId: string;
  readonly text: string;
  readonly createdAt: Date;
}

// A comment with no anchor relation has nothing to re-attach to.
function toCapturedComments(comment: StoredComment): CapturedComment[] {
  const anchor = commentAnchor(comment);
  if (!anchor) return [];
  return [
    {
      id: comment.id,
      stableId: anchor.stableId,
      kind: anchor.kind,
      reviewerId: comment.reviewerId,
      text: comment.text,
      createdAt: comment.createdAt,
    },
  ];
}

// Must run BEFORE saveSection deletes the child rows: the delete cascades the
// comments away. Exactly one anchor relation is set per comment.
export async function captureRecordComments(
  tx: Prisma.TransactionClient,
  sectionId: string,
): Promise<CapturedComment[]> {
  const comments = await findSectionComments(tx, sectionId);
  return comments.flatMap(toCapturedComments);
}

interface LineageRow {
  id: string;
  stableId: string;
}

const lineageEntries = (kind: RecordKind, rows: readonly LineageRow[]): [string, string][] =>
  rows.map((row) => [lineageKey(kind, row.stableId), row.id]);

async function loadIdByLineage(
  tx: Prisma.TransactionClient,
  sectionId: string,
): Promise<Map<string, string>> {
  const items = await tx.item.findMany({
    where: { reportSectionId: sectionId },
    select: { id: true, stableId: true },
  });
  const risks = await tx.risk.findMany({
    where: { reportSectionId: sectionId },
    select: { id: true, stableId: true },
  });
  const decisions = await tx.decision.findMany({
    where: { reportSectionId: sectionId },
    select: { id: true, stableId: true },
  });

  return new Map<string, string>([
    ...lineageEntries("item", items),
    ...lineageEntries("risk", risks),
    ...lineageEntries("decision", decisions),
  ]);
}

// A comment whose lineage is gone (its record was dropped from this save's
// payload) is NOT re-inserted, so it dies exactly when the record it flagged
// is genuinely removed. Runs inside saveSection's transaction.
export async function reinsertRecordComments(
  tx: Prisma.TransactionClient,
  sectionId: string,
  captured: readonly CapturedComment[],
): Promise<void> {
  if (captured.length === 0) return;

  const idByLineage = await loadIdByLineage(tx, sectionId);

  const data = captured.flatMap((comment) => {
    const newRecordId = idByLineage.get(lineageKey(comment.kind, comment.stableId));
    if (newRecordId === undefined) return [];
    return [
      {
        id: comment.id,
        reviewerId: comment.reviewerId,
        text: comment.text,
        // Preserve the original authoring timestamp across the recreate.
        createdAt: comment.createdAt,
        itemId: comment.kind === "item" ? newRecordId : null,
        riskId: comment.kind === "risk" ? newRecordId : null,
        decisionId: comment.kind === "decision" ? newRecordId : null,
      },
    ];
  });

  if (data.length > 0) await tx.recordComment.createMany({ data });
}
