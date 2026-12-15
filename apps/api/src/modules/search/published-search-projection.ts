import type { Prisma } from "@prisma/client";
import { type AssembledReport, buildPublishedProjections } from "@weeklyreport/shared";

import {
  buildAssembledReportFromPrismaRow,
  reportFullIncludeForSnapshot,
  requirePublishedSnapshot,
  toPublishedSnapshotJson,
  toSectionRecordOmissions,
} from "../report-sections/index.js";

interface ReplacePublishedProjectionInput {
  readonly reportId: string;
  readonly snapshot: unknown;
}

/** Atomically replaces both frozen projections for one report. */
export async function replacePublishedProjections(
  tx: Prisma.TransactionClient,
  input: ReplacePublishedProjectionInput,
): Promise<void> {
  const snapshot =
    input.snapshot === null ? null : requirePublishedSnapshot(input.snapshot, input.reportId);
  const projections = snapshot === null ? null : buildPublishedProjections(snapshot);

  await tx.publishedSearchDocument.deleteMany({
    where: { reportId: input.reportId },
  });
  await tx.publishedSectionScope.deleteMany({
    where: { reportId: input.reportId },
  });
  if (projections === null) return;
  if (projections.sectionScopes.length > 0) {
    await tx.publishedSectionScope.createMany({
      data: [...projections.sectionScopes],
    });
  }
  if (projections.searchDocuments.length > 0) {
    await tx.publishedSearchDocument.createMany({
      data: [...projections.searchDocuments],
    });
  }
}

/** Rebuilds exact frozen projections for every period in a recovery snapshot. */
export async function replaceRestoredPublishedProjections(
  tx: Prisma.TransactionClient,
  periods: readonly ReplacePublishedProjectionInput[],
): Promise<void> {
  for (const period of periods) {
    await replacePublishedProjections(tx, period);
  }
}

/**
 * Re-reads the report inside the caller's transaction, replaces its provisional
 * published snapshot with the full graph, and rebuilds both projections.
 */
export async function freezePublishedSnapshot(
  tx: Prisma.TransactionClient,
  reportId: string,
): Promise<AssembledReport> {
  const row = await tx.report.findUniqueOrThrow({
    where: { id: reportId },
    include: reportFullIncludeForSnapshot,
  });
  const snapshot = buildAssembledReportFromPrismaRow(row);
  // The projections are derived from the stored payload itself, so the frozen
  // omission totals always match the snapshot they were published with.
  const publishedSnapshot = toPublishedSnapshotJson(snapshot, toSectionRecordOmissions(row));
  await tx.report.update({
    where: { id: reportId },
    data: { publishedSnapshot },
  });
  await replacePublishedProjections(tx, {
    reportId,
    snapshot: publishedSnapshot,
  });
  return snapshot;
}
