import type { Prisma } from "@prisma/client";
import { type PublishedReportSnapshot, publishedReportSnapshotSchema } from "@weeklyreport/shared";

/** Raised when immutable publication content cannot be safely consumed. */
export class PublishedSnapshotIntegrityError extends Error {
  override readonly name = "PublishedSnapshotIntegrityError";
}

const formatPublishedSnapshotFailureMessage = (
  reportId: string | undefined,
  detail: string | undefined,
): string => {
  const reportSuffix = reportId ? ` for report ${reportId}` : "";
  const detailSuffix = detail === undefined ? "" : `: ${detail}`;
  return `Published snapshot integrity failure${reportSuffix}${detailSuffix}`;
};

export function publishedSnapshotFailure(
  reportId: string | undefined,
  detail: string,
): PublishedSnapshotIntegrityError {
  return new PublishedSnapshotIntegrityError(
    formatPublishedSnapshotFailureMessage(reportId, detail),
  );
}

type StoredSnapshotValue = Prisma.JsonValue | Prisma.InputJsonValue | null | undefined;

/** Parses a publication snapshot without accepting live read-model variants. */
export function parsePublishedSnapshot(value: StoredSnapshotValue): PublishedReportSnapshot | null {
  if (value == null) return null;
  return publishedReportSnapshotSchema.parse(value);
}

type SnapshotSection = PublishedReportSnapshot["sections"][number];

// Stage owners seen so far in one snapshot, and the report named in failures.
interface StageOwnerScan {
  readonly stageOwners: Map<string, string>;
  readonly reportId: string | undefined;
}

function validateStageOwner(
  section: SnapshotSection,
  stage: { readonly projectId: string; readonly stageName: string },
  { stageOwners, reportId }: StageOwnerScan,
): void {
  const key = JSON.stringify([stage.projectId, stage.stageName]);
  const owner = stageOwners.get(key);
  if (owner !== undefined && owner !== section.authorId) {
    throw publishedSnapshotFailure(
      reportId,
      `project ${stage.projectId} stage ${stage.stageName} has conflicting authors.`,
    );
  }
  stageOwners.set(key, section.authorId);
}

function validateSectionStageOwners(section: SnapshotSection, scan: StageOwnerScan): void {
  for (const project of section.projects) {
    for (const stage of project.ownedStages) {
      const stageRef = { projectId: project.projectId, stageName: stage.stageName };
      validateStageOwner(section, stageRef, scan);
    }
  }
}

function validateSnapshotSections(
  snapshot: PublishedReportSnapshot,
  reportId: string | undefined,
): void {
  const sectionIds = new Set<string>();
  const scan: StageOwnerScan = { stageOwners: new Map<string, string>(), reportId };
  for (const section of snapshot.sections) {
    if (section.reportId !== snapshot.reportId) {
      throw publishedSnapshotFailure(
        reportId,
        `section ${section.reportSectionId} belongs to report ${section.reportId}.`,
      );
    }
    if (sectionIds.has(section.reportSectionId)) {
      throw publishedSnapshotFailure(reportId, `section ${section.reportSectionId} is duplicated.`);
    }
    sectionIds.add(section.reportSectionId);
    validateSectionStageOwners(section, scan);
  }
}

function readConsistentSnapshot(
  value: StoredSnapshotValue,
  reportId: string | undefined,
): PublishedReportSnapshot {
  const snapshot = parsePublishedSnapshot(value);
  if (!snapshot) {
    throw publishedSnapshotFailure(reportId, "snapshot is absent.");
  }
  if (reportId && snapshot.reportId !== reportId) {
    throw publishedSnapshotFailure(reportId, `snapshot identifies report ${snapshot.reportId}.`);
  }
  validateSnapshotSections(snapshot, reportId);
  return snapshot;
}

function toIntegrityError(
  error: unknown,
  reportId: string | undefined,
): PublishedSnapshotIntegrityError {
  if (error instanceof PublishedSnapshotIntegrityError) return error;
  return new PublishedSnapshotIntegrityError(
    formatPublishedSnapshotFailureMessage(
      reportId,
      error instanceof Error ? error.message : undefined,
    ),
  );
}

/**
 * Reads immutable publication content and rejects absent, malformed, or
 * mismatched values before any consumer or projection uses them.
 */
export function requirePublishedSnapshot(
  value: StoredSnapshotValue,
  reportId?: string,
): PublishedReportSnapshot {
  try {
    return readConsistentSnapshot(value, reportId);
  } catch (error) {
    throw toIntegrityError(error, reportId);
  }
}
