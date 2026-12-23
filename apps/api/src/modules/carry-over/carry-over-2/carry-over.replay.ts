import type { CarryOverExecution as PrismaCarryOverExecutionRow, Prisma } from "@prisma/client";
import {
  type CarryOverExecution,
  carryOverExecutionSchema,
  type CarryOverRecord,
  carryOverRecordSchema,
  type ReportSectionReadModel,
} from "@weeklyreport/shared";

import { mapPrismaToReportSection, reportSectionFullInclude } from "../../report-sections/index.js";
import { requirePrimaryTargetSection } from "../carry-over-row-writes";
import { CarryOverConflictError, type CarryOverResult } from "./carry-over.service";
import {
  areCarryOverRecordsCoveredBySections,
  type RecordedTargetRows,
  recordedTargetRows,
} from "./carry-over-participants";

interface PrismaExecutionRecordRow {
  id: string;
  executionId: string;
  sourceItemId: string | null;
  sourceDecisionId: string | null;
  targetItemId: string | null;
  targetDecisionId: string | null;
  recordType: string;
  createdAt: Date;
}

interface PrismaExecutionRow {
  id: string;
  sourceReportId: string;
  targetReportId: string;
  dedupeKey: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  records: PrismaExecutionRecordRow[];
}

function mapExecutionRow(row: PrismaExecutionRow): CarryOverExecution {
  return carryOverExecutionSchema.parse({
    id: row.id,
    sourceReportId: row.sourceReportId,
    targetReportId: row.targetReportId,
    dedupeKey: row.dedupeKey,
    status: row.status,
    startedAt: row.createdAt,
    completedAt: row.updatedAt,
    carriedItemCount: row.records.filter((r) => r.recordType === "item").length,
    carriedDecisionCount: row.records.filter((r) => r.recordType === "decision").length,
  });
}

function mapRecordRows(row: PrismaExecutionRow): CarryOverRecord[] {
  return row.records.map((r) =>
    carryOverRecordSchema.parse({
      id: r.id,
      sourceReportId: row.sourceReportId,
      targetReportId: row.targetReportId,
      sourceItemId: r.sourceItemId,
      targetItemId: r.targetItemId,
      sourceDecisionId: r.sourceDecisionId,
      targetDecisionId: r.targetDecisionId,
      status: "completed",
      carriedAt: r.createdAt,
    }),
  );
}

export function mapPrismaToExecution(row: PrismaExecutionRow): {
  execution: CarryOverExecution;
  records: CarryOverRecord[];
} {
  return { execution: mapExecutionRow(row), records: mapRecordRows(row) };
}

interface WinnerReplayRows {
  readonly records: readonly CarryOverRecord[];
  readonly rows: RecordedTargetRows;
  readonly currentTargetSections: readonly ReportSectionReadModel[];
}

async function readVerifiedWinnerSections(
  tx: Prisma.TransactionClient,
  targetReportId: string,
  { records, rows, currentTargetSections }: WinnerReplayRows,
): Promise<ReportSectionReadModel[]> {
  // Only read additional owners of rows persisted by the winner. A submitted
  // bystander in the same report is not a participant in this replay.
  const others = await tx.reportSection.findMany({
    where: {
      reportId: targetReportId,
      id: { notIn: currentTargetSections.map((section) => section.reportSectionId) },
      OR: rows.filter,
    },
    include: reportSectionFullInclude,
    relationLoadStrategy: "join",
  });
  const sections = [...currentTargetSections, ...others.map(mapPrismaToReportSection)];
  if (
    sections.some((section) => section.status === "submitted" && rows.belongsTo(section)) ||
    (!areCarryOverRecordsCoveredBySections(records, sections) &&
      (await tx.reportSection.count({
        where: { reportId: targetReportId, status: "submitted" },
      })) > 0)
  ) {
    throw new CarryOverConflictError(
      "Cannot verify the editable sections of the winning carry-over.",
    );
  }
  return sections;
}

interface ReplayRequest {
  readonly requestedExecution: CarryOverExecution;
  readonly currentTargetSections: readonly ReportSectionReadModel[];
}

// Concurrent loser: return the winner's recorded rows, not the caller's phantom ids.
export async function resolveExistingExecution(
  tx: Prisma.TransactionClient,
  existing: PrismaCarryOverExecutionRow,
  { requestedExecution, currentTargetSections }: ReplayRequest,
): Promise<CarryOverResult> {
  const records = await tx.carryOverRecord.findMany({
    where: { executionId: existing.id },
  });
  const mapped = mapPrismaToExecution({ ...existing, records });
  const rows = recordedTargetRows(mapped.records);
  const needsOtherOwners =
    existing.id !== requestedExecution.id &&
    !areCarryOverRecordsCoveredBySections(mapped.records, currentTargetSections);
  const sections = needsOtherOwners
    ? await readVerifiedWinnerSections(tx, existing.targetReportId, {
        records: mapped.records,
        rows,
        currentTargetSections,
      })
    : currentTargetSections;
  return {
    ...mapped,
    // A recorded ID may have been deleted since the winning execution.
    // In a draft-only report the locked draft remains a valid replay anchor.
    targetSection:
      sections.find(rows.belongsTo) ?? requirePrimaryTargetSection(currentTargetSections),
  };
}
