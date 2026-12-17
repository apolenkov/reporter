import {
  type CarryOverExecution,
  type CarryOverRecord,
  type CurrentPeriodLifecycle,
  type ReportSectionReadModel,
} from "@weeklyreport/shared";

import type { AppLogger } from "../../../lib/logger/logger";
import {
  buildCarryOverExecution,
  carriedCounts,
  collectCarryOverRecords,
  matchCarryOverSections,
  mergeCarriedIntoTargets,
  planCarriedEntries,
} from "../carry-over-plan";
import { selectParticipantAuthorIds } from "./carry-over-participants";

export class CarryOverDomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CarryOverDomainError";
  }
}

// Only a valid, read-only period is expected. Missing or inconsistent
// reports must still trigger the retry and the warning.
export type CarryOverConflictReason = "target-not-editable" | "other";

// Mapped to CONFLICT; CarryOverDomainError is BAD_REQUEST class-wide.
export class CarryOverConflictError extends Error {
  readonly reason: CarryOverConflictReason;

  constructor(message: string, reason: CarryOverConflictReason = "other") {
    super(message);
    this.name = "CarryOverConflictError";
    this.reason = reason;
  }
}

export interface CarryOverResult {
  execution: CarryOverExecution;
  records: CarryOverRecord[];
  targetSection: ReportSectionReadModel;
}

// Editable iff open/reopened AND not archived (archived is a separate flag).
export type TargetReportState = Pick<
  CurrentPeriodLifecycle,
  | "status"
  | "periodState"
  | "periodStatus"
  | "archived"
  | "autoPublished"
  | "autoArchived"
  | "publishedAt"
  | "publishedById"
  | "reopenedAt"
>;

export interface ExistingCarryOverExecution {
  readonly execution: CarryOverExecution;
  readonly records: readonly CarryOverRecord[];
}

export interface CarryOverRepository {
  findExecutionByDedupeKey(dedupeKey: string): Promise<CarryOverExecution | null>;
  findExecutionWithRecordsByDedupeKey?(
    dedupeKey: string,
  ): Promise<ExistingCarryOverExecution | null>;
  getSourceSections(sourceReportId: string): Promise<ReportSectionReadModel[]>;
  getTargetSections(targetReportId: string): Promise<ReportSectionReadModel[]>;
  findPreviousReportId(targetReportId: string): Promise<string | null>;
  getTargetReportState(targetReportId: string): Promise<TargetReportState | null>;
  saveCarryOver(
    execution: CarryOverExecution,
    records: CarryOverRecord[],
    targetSections: ReportSectionReadModel[],
  ): Promise<CarryOverResult>;
}

function assertNoSubmittedTarget(plannedTargetSections: readonly ReportSectionReadModel[]): void {
  if (plannedTargetSections.some((target) => target.status === "submitted")) {
    throw new CarryOverDomainError("Carry-over cannot overwrite a submitted target section.");
  }
}

function selectPlannedTargetSections(
  targetSections: readonly ReportSectionReadModel[],
  matchedPairs: readonly { readonly authorId: string }[],
  participantAuthorIds: ReadonlySet<string>,
): ReportSectionReadModel[] {
  if (matchedPairs.length === 0) {
    return [];
  }
  if (participantAuthorIds.size > 0) {
    return targetSections.filter((target) => participantAuthorIds.has(target.authorId));
  }
  const matchedAuthorIds = new Set(matchedPairs.map((pair) => pair.authorId));
  const draftAnchors = targetSections.filter(
    (target) => matchedAuthorIds.has(target.authorId) && target.status === "draft",
  );
  if (draftAnchors.length === 0) {
    throw new CarryOverDomainError("Carry-over cannot overwrite a submitted target section.");
  }
  return draftAnchors;
}

function assertUniqueCarriedAuthors(entries: readonly { authorId: string }[]): void {
  const authorIds = entries.map((entry) => entry.authorId);
  const counts = authorIds.reduce(
    (map, authorId) => map.set(authorId, (map.get(authorId) ?? 0) + 1),
    new Map<string, number>(),
  );
  const duplicateAuthorId = authorIds.find((authorId) => (counts.get(authorId) ?? 0) > 1);
  if (duplicateAuthorId !== undefined) {
    throw new CarryOverDomainError(
      `Carry-over requires one source section per author; duplicate author ${duplicateAuthorId}.`,
    );
  }
}

export class CarryOverService {
  private readonly logger: AppLogger;

  constructor(
    private readonly repository: CarryOverRepository,
    logger: AppLogger,
  ) {
    this.logger = logger;
  }

  // The dedupe lookup and both section reads run before the period gate; the
  // gate still rejects a replay whose target period is no longer editable.
  private async loadCarryOverInputs(
    sourceReportId: string,
    targetReportId: string,
    dedupeKey: string,
  ): Promise<{
    existingExecution: {
      readonly execution: CarryOverExecution;
      readonly records: readonly CarryOverRecord[] | null;
    } | null;
    sourceSections: ReportSectionReadModel[];
    targetSections: ReportSectionReadModel[];
  }> {
    const existingExecution = this.repository.findExecutionWithRecordsByDedupeKey
      ? await this.repository.findExecutionWithRecordsByDedupeKey(dedupeKey)
      : await this.repository
          .findExecutionByDedupeKey(dedupeKey)
          .then((execution) => (execution ? { execution, records: null } : null));
    const sourceSections = await this.repository.getSourceSections(sourceReportId);
    const targetSections = await this.repository.getTargetSections(targetReportId);

    if (sourceSections.length === 0 || targetSections.length === 0) {
      throw new CarryOverDomainError("Carry-over requires both source and target sections.");
    }

    // Only write path without built-in period check — must match fillFrom/saveDraft.
    const targetState = await this.repository.getTargetReportState(targetReportId);
    if (!targetState || !isTargetEditable(targetState)) {
      throw new CarryOverDomainError(
        "Carry-over requires an editable target period (open or reopened, not archived).",
      );
    }

    return { existingExecution, sourceSections, targetSections };
  }

  async executeCarryOver(sourceReportId: string, targetReportId: string): Promise<CarryOverResult> {
    if (sourceReportId === targetReportId) {
      throw new CarryOverDomainError("Carry-over requires different source and target reports.");
    }

    const dedupeKey = `${sourceReportId}:${targetReportId}`;
    const { existingExecution, sourceSections, targetSections } = await this.loadCarryOverInputs(
      sourceReportId,
      targetReportId,
      dedupeKey,
    );
    const matchedPairs = matchCarryOverSections(sourceSections, targetSections);
    assertUniqueCarriedAuthors(matchedPairs);
    const participantAuthorIds = selectParticipantAuthorIds({
      matchedPairs,
      sourceSections,
      targetSections,
      existingExecution,
    });
    const plannedTargetSections = selectPlannedTargetSections(
      targetSections,
      matchedPairs,
      participantAuthorIds,
    );
    assertNoSubmittedTarget(plannedTargetSections);

    // ONE lifecycle instant for the whole run, minted at the domain boundary:
    // the plan clones and the execution builder consume it and never invent
    // their own timestamps.
    const now = new Date();
    const carriedByAuthor = planCarriedEntries(sourceSections, plannedTargetSections, {
      sourceReportId,
      targetReportId,
      carriedAt: now,
    });
    const counts = carriedCounts(carriedByAuthor);

    // Replaying a completed carry-over must stay a no-op write: reuse the
    // stored execution and leave every target section as it stands.
    const nextTargetSections = existingExecution
      ? plannedTargetSections
      : mergeCarriedIntoTargets(plannedTargetSections, carriedByAuthor);
    const execution =
      existingExecution?.execution ??
      buildCarryOverExecution({
        sourceReportId,
        targetReportId,
        dedupeKey,
        carriedItemCount: counts.items,
        carriedDecisionCount: counts.decisions,
        now,
      });
    const records = existingExecution ? [] : collectCarryOverRecords(carriedByAuthor);

    this.logger.info("executing carry-over", {
      sourceReportId,
      targetReportId,
      sourceSections: sourceSections.length,
      carriedItems: counts.items,
      carriedDecisions: counts.decisions,
    });
    return this.repository.saveCarryOver(execution, records, nextTargetSections);
  }
}

function isTargetEditable(state: TargetReportState): boolean {
  return (
    !state.archived &&
    state.periodState === "open" &&
    ((state.status === "draft" && state.periodStatus === "open") ||
      (state.status === "published" && state.periodStatus === "reopened"))
  );
}
