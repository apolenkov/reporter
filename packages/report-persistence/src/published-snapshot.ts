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

type SnapshotSection = PublishedReportSnapshot["sections"][number];

function legacyCatalogName(activity: SnapshotSection["activities"][number]) {
  if (activity.catalogName !== undefined) return activity.catalogName;
  // Some v1 writers already replaced the label with the weekly title.
  const title = activity.titleOverride?.trim();
  return title && title !== activity.activityName.trim() ? activity.activityName : undefined;
}

// In a mixed v1 snapshot the project already carries the frozen signal.
function normalizeLegacySection(section: SnapshotSection) {
  if (section.activities.length === 0) return section;
  const legacy = Map.groupBy(section.activities, (activity) => activity.activityId);
  const projects = section.projects.map((project) => {
    const matches = legacy.get(project.projectId);
    legacy.delete(project.projectId);
    if (project.catalogName !== undefined || matches?.length !== 1 || !matches[0]) return project;
    const catalogName = legacyCatalogName(matches[0]);
    return catalogName === undefined ? project : { ...project, catalogName };
  });
  const converted = [...legacy.values()].map(([activity, duplicate]) => {
    if (!activity || duplicate) {
      throw publishedSnapshotFailure(section.reportId, "ambiguous report object");
    }
    return legacyProject(activity, section.groupId);
  });
  return {
    ...normalizeLegacyParents(section),
    activities: [],
    projects: [...projects, ...converted],
  };
}

function legacyProject(
  activity: SnapshotSection["activities"][number],
  ownerGroupId: SnapshotSection["groupId"],
) {
  const catalogName = legacyCatalogName(activity);
  return {
    projectId: activity.activityId,
    ...(catalogName === undefined ? {} : { catalogName }),
    projectName: activity.titleOverride?.trim() ? activity.titleOverride : activity.activityName,
    titleOverride: activity.titleOverride,
    note: activity.note,
    trafficLight: activity.derivedStatus,
    reportedStatus: activity.status,
    alarmFloor: activity.alarmFloor,
    ownerGroupId,
    ownedStages: [],
    stageSet: [],
    jiraAccounts: activity.jiraAccounts,
    linkedProducts: activity.linkedProducts,
  };
}

function normalizeLegacyParents(section: SnapshotSection) {
  const omission = section.recordOmission;
  return {
    ...section,
    items: section.items.map((row) =>
      row.activityId ? { ...row, projectId: row.activityId, activityId: null } : row,
    ),
    risks: section.risks.map((row) =>
      row.activityId ? { ...row, projectId: row.activityId, activityId: null } : row,
    ),
    decisions: section.decisions.map((row) =>
      row.activityId ? { ...row, productId: row.activityId, activityId: null } : row,
    ),
    recordOmission: omission && {
      ...omission,
      buckets: omission.buckets.map((bucket) =>
        bucket.parentKind === "activity" ? { ...bucket, parentKind: "product" } : bucket,
      ),
    },
  };
}

/** Keep a single conversion boundary for both unversioned and explicit v1 snapshots. */
export function parsePublishedSnapshot(value: StoredSnapshotValue): PublishedReportSnapshot | null {
  if (value == null) return null;
  const parsed = publishedReportSnapshotSchema.parse(value);
  if (parsed.schemaVersion === 2) return parsed;
  return publishedReportSnapshotSchema.parse({
    ...parsed,
    schemaVersion: 2,
    sections: parsed.sections.map(normalizeLegacySection),
  });
}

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
