import type { Prisma } from "@prisma/client";
import {
  mapPrismaToAuthorReportSection,
  reportSectionFullInclude,
} from "@weeklyreport/report-persistence";
import {
  type AuthorReportSectionReadModel,
  type IncompleteRecordDeletion,
  recordIdSequence,
} from "@weeklyreport/shared";

import { lockCurrentEditableReport } from "../../../../lib/logger/report-lifecycle.js";
import { lockStatusGraph } from "../../../../lib/saml-env-keys/status-graph-lock.js";
import { PeriodLifecycleIntegrityError } from "../../../period/index.js";
import {
  ReportSectionAccessError,
  ReportSectionDomainError,
  ReportSectionNotFoundError,
  SectionVersionConflictError,
} from "../../application/report-sections/report-sections.service";
import { findPublishedRecordViolation } from "../../domain/published-record-guard.js";
import { evaluateSubmissionDeadline } from "../../domain/report-section-merge/submission-deadline.js";
import { assertIncompleteRecordsReleased } from "../incomplete-records.transaction.js";
import { querySectionPublishedLineageTx } from "../published-lineage-interleaving/published-lineage.transaction.js";
import {
  captureRecordComments,
  reinsertRecordComments,
} from "../report-sections/report-sections.save-lineage";
import {
  assertPersistableDecisionParents,
  clearSectionChildRows,
  toActivityStatusRows,
  toDecisionRows,
  toItemRows,
  toProjectStatusRows,
  toRiskRows,
  toStageStatusRows,
} from "./save-section.derive";
import {
  itemResolutionGuardSelect,
  preserveResolvedItemJson,
} from "./save-section.item-resolutions";

async function readDeadlineSettings(tx: Prisma.TransactionClient) {
  const settings = await tx.appSettings.findUnique({
    where: { id: "singleton" },
    select: { gracePeriodHours: true, allowLateSubmissions: true },
  });
  if (!settings) {
    throw new Error(
      "AppSettings singleton row 'singleton' is missing — apply the canonical init migration or restore the row.",
    );
  }
  return settings;
}

async function checkSubmissionDeadline(
  tx: Prisma.TransactionClient,
  section: AuthorReportSectionReadModel,
): Promise<AuthorReportSectionReadModel> {
  if (section.status !== "submitted") return section;
  const report = await tx.report.findUnique({
    where: { id: section.reportId },
    select: { deadline: true },
  });
  if (!report) {
    throw new ReportSectionNotFoundError("The report no longer exists.");
  }
  if (report.deadline === null) {
    return { ...section, late: false, submittedAt: new Date() };
  }
  const settings = await readDeadlineSettings(tx);
  const submittedAt = new Date();
  const gate = evaluateSubmissionDeadline(report.deadline, settings, submittedAt.getTime());
  if (gate === "closed") {
    throw new ReportSectionAccessError("Past deadline; submissions closed.");
  }
  return { ...section, late: gate === "late", submittedAt };
}

// Publish/save mutual exclusion: lock the parent report row FIRST (same lock
// order as the publish tx — consistent ordering, no deadlock). A concurrent
// publish either committed already (save fails closed) or blocks until commit.
async function lockReportForSave(tx: Prisma.TransactionClient, reportId: string): Promise<void> {
  const gate = await lockCurrentEditableReport(tx, { reportId });
  // No row means the report was deleted between the precheck and this
  // transaction — the resource is gone, not period-locked, so it must surface
  // as NOT_FOUND rather than a period-state constraint.
  if (gate.kind === "not-found") {
    throw new ReportSectionNotFoundError("The report no longer exists.");
  }
  if (gate.kind === "inconsistent") throw new PeriodLifecycleIntegrityError();
  if (gate.kind === "not-editable") {
    throw new ReportSectionDomainError(
      "SECTION_ALREADY_SUBMITTED",
      "Cannot edit sections of a published report.",
    );
  }
}

interface VersionClaim {
  readonly sectionId: string;
  readonly expectedVersion: number;
}

// Optimistic-concurrency compare-and-set, run BEFORE any deleteMany so a
// conflict aborts with no child rows touched. `expectedVersion` is the
// client-loaded version, NOT the freshly-fetched row's, so a stale writer 409s.
async function bumpSectionVersion(
  tx: Prisma.TransactionClient,
  section: AuthorReportSectionReadModel,
  { sectionId, expectedVersion }: VersionClaim,
): Promise<void> {
  const updated = await tx.reportSection.updateMany({
    where: { id: sectionId, version: expectedVersion },
    data: {
      status: section.status,
      submittedAt: section.submittedAt,
      // Submission stamps late under the owning Report lock. Draft saves
      // preserve the existing flag.
      late: section.late,
      version: { increment: 1 },
    },
  });
  if (updated.count === 0) {
    throw new SectionVersionConflictError(
      "This section was changed by another save. Reload and try again.",
    );
  }
}

async function assertPublishedLineagePreserved(
  tx: Prisma.TransactionClient,
  section: AuthorReportSectionReadModel,
): Promise<void> {
  const published = await querySectionPublishedLineageTx(tx, {
    reportId: section.reportId,
    reportSectionId: section.reportSectionId,
  });
  const violation = findPublishedRecordViolation(published, section);
  if (violation) {
    throw new ReportSectionDomainError(violation.code, violation.message);
  }
}

async function recreateStatusRows(
  tx: Prisma.TransactionClient,
  section: AuthorReportSectionReadModel,
  sectionId: string,
): Promise<void> {
  const projectData = toProjectStatusRows(section, sectionId);
  if (projectData.length > 0) {
    await tx.projectStatus.createMany({ data: projectData });
  }

  const stageStatusData = toStageStatusRows(section, sectionId);
  if (stageStatusData.length > 0) {
    await tx.stageStatus.createMany({ data: stageStatusData });
  }

  // Mirror ProjectStatus: recreate the activity slice from the merged read
  // model. Every id came from the seeded server-side set — mergeSection folds
  // client statuses onto section.activities; the service rejects unattached ids.
  const activityStatusData = toActivityStatusRows(section, sectionId);
  if (activityStatusData.length > 0) {
    await tx.activityStatus.createMany({ data: activityStatusData });
  }
}

interface ChildRowWrite {
  readonly sectionId: string;
  readonly resolutionByStableId: ReadonlyMap<string, Prisma.InputJsonValue>;
}

async function recreateChildRows(
  tx: Prisma.TransactionClient,
  section: AuthorReportSectionReadModel,
  { sectionId, resolutionByStableId }: ChildRowWrite,
): Promise<void> {
  await recreateStatusRows(tx, section, sectionId);
  const nextId = recordIdSequence(section);

  if (section.items.length > 0) {
    await tx.item.createMany({
      data: toItemRows(section, sectionId, { resolutionByStableId, nextId }),
    });
  }

  if (section.risks.length > 0) {
    await tx.risk.createMany({ data: toRiskRows(section, sectionId, nextId) });
  }

  // XOR parent enforced here, not just in the write schema: a read-model
  // decision carrying both (or neither) parent must fail the persist loudly,
  // never reach the DB CHECK as a raw constraint error.
  assertPersistableDecisionParents(section.decisions);
  const decisionsToSave = section.decisions;
  const offset = section.items.length + section.risks.length;
  if (decisionsToSave.length > 0) {
    await tx.decision.createMany({
      data: toDecisionRows(decisionsToSave, sectionId, (index) => nextId(offset + index)),
    });
  }
}

// Comment-aware save: lift reviewer comments out before the child
// delete-recreate cascades them away, keyed by the record's durable lineage
// (stableId + kind), then re-anchor survivors. Dropped records die with them.
async function replaceChildRows(
  tx: Prisma.TransactionClient,
  section: AuthorReportSectionReadModel,
  write: ChildRowWrite,
): Promise<void> {
  const capturedComments = await captureRecordComments(tx, write.sectionId);

  await clearSectionChildRows(tx, write.sectionId);
  await recreateChildRows(tx, section, write);
  // Atomic with the caller's version bump.
  await reinsertRecordComments(tx, write.sectionId, capturedComments);
}

// Re-read INSIDE the still-open transaction (read-your-own-writes), not after
// commit: the compare-and-set holds this tx's row lock on the section, which a
// concurrent report-delete cascade also needs — no post-commit gap for a delete.
async function readBackSavedSection(
  tx: Prisma.TransactionClient,
  sectionId: string,
): Promise<AuthorReportSectionReadModel> {
  const saved = await tx.reportSection.findUnique({
    where: { id: sectionId },
    include: reportSectionFullInclude,
    relationLoadStrategy: "join",
  });

  if (!saved) {
    // Defensive only: this transaction holds the row lock it just used for the
    // compare-and-set, so a real DB should never reach this branch.
    throw new SectionVersionConflictError(
      "This section was changed by another save. Reload and try again.",
    );
  }

  return mapPrismaToAuthorReportSection(saved);
}

export interface SectionSaveIntent {
  // The version the client loaded, checked by the compare-and-set.
  readonly expectedVersion: number;
  readonly deletions?: readonly IncompleteRecordDeletion[];
}

export async function applySaveSection(
  tx: Prisma.TransactionClient,
  section: AuthorReportSectionReadModel,
  // No intent deletes nothing, so an omitted list cannot erase a draft.
  { expectedVersion, deletions = [] }: SectionSaveIntent,
): Promise<AuthorReportSectionReadModel> {
  await lockStatusGraph(tx);
  const sectionId = section.reportSectionId;

  await lockReportForSave(tx, section.reportId);
  const checkedSection = await checkSubmissionDeadline(tx, section);
  await assertPublishedLineagePreserved(tx, checkedSection);
  await bumpSectionVersion(tx, checkedSection, { sectionId, expectedVersion });
  await assertIncompleteRecordsReleased(tx, sectionId, { replacement: checkedSection, deletions });

  // The version CAS holds the section row before we inspect the rows that a
  // delete-recreate would otherwise erase. Client read metadata is ignored;
  // only this authoritative JSON may survive an unchanged cancelled lineage.
  const persistedItems = await tx.item.findMany({
    where: { reportSectionId: sectionId },
    select: itemResolutionGuardSelect,
  });
  const resolutionByStableId = preserveResolvedItemJson(checkedSection.items, persistedItems);
  await replaceChildRows(tx, checkedSection, { sectionId, resolutionByStableId });

  return readBackSavedSection(tx, sectionId);
}
