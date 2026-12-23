import { Prisma } from "@prisma/client";
import {
  type CarryOverExecution,
  carryOverExecutionSchema,
  type CarryOverRecord,
  type ReportSectionReadModel,
} from "@weeklyreport/shared";

import { lockCurrentEditableReport } from "../../../lib/logger/report-lifecycle.js";
import { mapPrismaToReportSection, reportSectionFullInclude } from "../../report-sections/index.js";
import {
  mergePlannedCarriedRows,
  persistCarriedRowsForSection,
  requirePrimaryTargetSection,
} from "../carry-over-row-writes";
import { resolveExistingExecution } from "./carry-over.replay";
import { CarryOverConflictError, type CarryOverResult } from "./carry-over.service";

// Persist carried rows for EVERY target section on the create path — the
// inserts are idempotent (skipDuplicates + upstream lineage filtering).
async function persistCarriedRowsForAllSections(
  tx: Prisma.TransactionClient,
  sections: readonly ReportSectionReadModel[],
): Promise<void> {
  for (const targetSection of sections) {
    const { insertedItems, insertedDecisions } = await persistCarriedRowsForSection(
      tx,
      targetSection,
    );
    if (insertedItems + insertedDecisions > 0) {
      await tx.reportSection.update({
        where: { id: targetSection.reportSectionId },
        data: { version: { increment: 1 } },
      });
    }
  }
}

async function assertTargetStillEditable(
  tx: Prisma.TransactionClient,
  targetReportId: string,
): Promise<void> {
  const targetGate = await lockCurrentEditableReport(tx, { reportId: targetReportId });
  if (targetGate.kind !== "editable") {
    throw new CarryOverConflictError(
      "Carry-over target period is no longer editable.",
      targetGate.kind === "not-editable" ? "target-not-editable" : "other",
    );
  }
}

async function lockWritableTargetSections(
  tx: Prisma.TransactionClient,
  targetReportId: string,
  plannedTargetSections: readonly ReportSectionReadModel[],
): Promise<ReportSectionReadModel[]> {
  const currentTargetSections = await lockAndReadTargetSections(
    tx,
    targetReportId,
    plannedTargetSections.map((section) => section.reportSectionId),
  );
  requirePrimaryTargetSection(currentTargetSections);

  if (currentTargetSections.some((section) => section.status === "submitted")) {
    throw new CarryOverConflictError("Carry-over cannot overwrite a submitted target section.");
  }
  return currentTargetSections;
}

interface PlannedCarryOverRows {
  readonly records: CarryOverRecord[];
  readonly targetSections: ReportSectionReadModel[];
}

// Re-check editability inside the txn; concurrent winner → resolve, don't insert phantom.
export async function writeCarryOver(
  tx: Prisma.TransactionClient,
  execution: CarryOverExecution,
  planned: PlannedCarryOverRows,
): Promise<CarryOverResult> {
  await assertTargetStillEditable(tx, execution.targetReportId);
  const currentTargetSections = await lockWritableTargetSections(
    tx,
    execution.targetReportId,
    planned.targetSections,
  );

  const existing = await tx.carryOverExecution.findFirst({
    where: {
      sourceReportId: execution.sourceReportId,
      targetReportId: execution.targetReportId,
    },
  });

  // A committed winner already persisted its rows; replaying it must stay a
  // read-only resolution, never re-execute the carried-row writes.
  if (existing) {
    return resolveExistingExecution(tx, existing, {
      requestedExecution: execution,
      currentTargetSections,
    });
  }

  return writeNewExecution(tx, execution, { planned, currentTargetSections });
}

interface NewExecutionRows {
  readonly planned: PlannedCarryOverRows;
  readonly currentTargetSections: readonly ReportSectionReadModel[];
}

async function persistAndReadBackSections(
  tx: Prisma.TransactionClient,
  targetReportId: string,
  { planned, currentTargetSections }: NewExecutionRows,
): Promise<ReportSectionReadModel[]> {
  const writableTargetSections = currentTargetSections.map((current) =>
    mergePlannedCarriedRows(
      current,
      planned.targetSections.find((section) => section.reportSectionId === current.reportSectionId),
      planned.records,
    ),
  );

  await persistCarriedRowsForAllSections(tx, writableTargetSections);

  return readTargetSections(
    tx,
    targetReportId,
    currentTargetSections.map((section) => section.reportSectionId),
  );
}

function withPersistedCounts(
  execution: CarryOverExecution,
  persistedRecords: readonly CarryOverRecord[],
): CarryOverExecution {
  return carryOverExecutionSchema.parse({
    ...execution,
    carriedItemCount: persistedRecords.filter((record) => record.targetItemId !== null).length,
    carriedDecisionCount: persistedRecords.filter((record) => record.targetDecisionId !== null)
      .length,
  });
}

async function writeNewExecution(
  tx: Prisma.TransactionClient,
  execution: CarryOverExecution,
  rows: NewExecutionRows,
): Promise<CarryOverResult> {
  const persistedTargetSections = await persistAndReadBackSections(
    tx,
    execution.targetReportId,
    rows,
  );
  const persistedRecords = recordsForNewPersistedRows(
    rows.planned.records,
    rows.currentTargetSections,
    persistedTargetSections,
  );
  const persistedExecution = withPersistedCounts(execution, persistedRecords);
  // Execution metadata follows the verified row readback. It remains atomic:
  // any metadata failure rolls back the earlier row and version writes.
  await createNewExecution(tx, persistedExecution, persistedRecords);
  return {
    execution: persistedExecution,
    records: persistedRecords,
    targetSection: requirePrimaryTargetSection(persistedTargetSections),
  };
}

function sectionItemIds(sections: readonly ReportSectionReadModel[]): ReadonlySet<string> {
  return new Set(
    sections.flatMap((section) =>
      section.items.flatMap((item) => (item.id === undefined ? [] : [item.id])),
    ),
  );
}

function sectionDecisionIds(sections: readonly ReportSectionReadModel[]): ReadonlySet<string> {
  return new Set(
    sections.flatMap((section) =>
      section.decisions.flatMap((decision) => (decision.id === undefined ? [] : [decision.id])),
    ),
  );
}

function recordsForNewPersistedRows(
  records: readonly CarryOverRecord[],
  before: readonly ReportSectionReadModel[],
  after: readonly ReportSectionReadModel[],
): CarryOverRecord[] {
  const previousItemIds = sectionItemIds(before);
  const previousDecisionIds = sectionDecisionIds(before);
  const newItemIds = new Set([...sectionItemIds(after)].filter((id) => !previousItemIds.has(id)));
  const newDecisionIds = new Set(
    [...sectionDecisionIds(after)].filter((id) => !previousDecisionIds.has(id)),
  );

  return records.filter((record) =>
    record.targetItemId !== null
      ? newItemIds.has(record.targetItemId)
      : record.targetDecisionId !== null && newDecisionIds.has(record.targetDecisionId),
  );
}

async function lockAndReadTargetSections(
  tx: Prisma.TransactionClient,
  targetReportId: string,
  targetSectionIds: readonly string[],
): Promise<ReportSectionReadModel[]> {
  if (targetSectionIds.length === 0) return [];
  const lockedRows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id"
    FROM "ReportSection"
    WHERE "reportId" = ${targetReportId}
      AND "id" IN (${Prisma.join(targetSectionIds)})
    ORDER BY "id"
    FOR UPDATE`;
  if (lockedRows.length === 0) return [];

  return readTargetSections(
    tx,
    targetReportId,
    lockedRows.map((row) => row.id),
  );
}

async function readTargetSections(
  tx: Prisma.TransactionClient,
  targetReportId: string,
  targetSectionIds: readonly string[],
): Promise<ReportSectionReadModel[]> {
  if (targetSectionIds.length === 0) return [];
  const rows = await tx.reportSection.findMany({
    where: {
      reportId: targetReportId,
      id: { in: [...targetSectionIds] },
    },
    include: reportSectionFullInclude,
    relationLoadStrategy: "join",
  });
  const byId = new Map(rows.map((row) => [row.id, mapPrismaToReportSection(row)]));
  return targetSectionIds.flatMap((sectionId) => {
    const section = byId.get(sectionId);
    return section === undefined ? [] : [section];
  });
}

async function createNewExecution(
  tx: Prisma.TransactionClient,
  execution: CarryOverExecution,
  records: CarryOverRecord[],
): Promise<void> {
  await tx.carryOverExecution.create({
    data: {
      id: execution.id,
      sourceReportId: execution.sourceReportId,
      targetReportId: execution.targetReportId,
      dedupeKey: execution.dedupeKey,
      status: execution.status,
    },
  });

  if (records.length > 0) {
    await tx.carryOverRecord.createMany({
      data: records.map((r) => ({
        id: r.id,
        executionId: execution.id,
        sourceItemId: r.sourceItemId,
        sourceDecisionId: r.sourceDecisionId,
        targetItemId: r.targetItemId,
        targetDecisionId: r.targetDecisionId,
        recordType: r.targetItemId ? "item" : "decision",
      })),
    });
  }
}
