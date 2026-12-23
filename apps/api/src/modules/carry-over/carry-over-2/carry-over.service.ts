import {
  type CarryOverExecution,
  type CarryOverRecord,
  type CurrentPeriodLifecycle,
  type ReportSectionReadModel,
} from "@weeklyreport/shared";

import type { AppLogger } from "../../../lib/logger/logger";
import {
  buildCarryOverExecution,
  type CarriedAuthorEntry,
  carriedCounts,
  collectCarryOverRecords,
  matchCarryOverSections,
  mergeCarriedIntoTargets,
  planCarriedEntries,
} from "../carry-over-plan";
import {
  type PriorCarryOverExecution,
  selectParticipantAuthorIds,
} from "./carry-over-participants";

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
  if (participantAuthorIds.size > 0) {
    return targetSections.filter((target) => participantAuthorIds.has(target.authorId));
  }
  if (matchedPairs.length === 0) return [];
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

interface CarryOverInputs {
  readonly existingExecution: PriorCarryOverExecution | null;
  readonly sourceSections: ReportSectionReadModel[];
  readonly targetSections: ReportSectionReadModel[];
}

interface CarryOverRun {
  readonly sourceReportId: string;
  readonly targetReportId: string;
  readonly dedupeKey: string;
}

interface CarriedRunPlan {
  readonly targetSections: ReportSectionReadModel[];
  readonly carriedByAuthor: readonly CarriedAuthorEntry[];
  readonly carriedAt: Date;
  readonly counts: { readonly items: number; readonly decisions: number };
}

interface CarryOverWrite {
  readonly execution: CarryOverExecution;
  readonly records: CarryOverRecord[];
  readonly targetSections: ReportSectionReadModel[];
}

async function findPriorExecution(
  repository: CarryOverRepository,
  dedupeKey: string,
): Promise<PriorCarryOverExecution | null> {
  if (repository.findExecutionWithRecordsByDedupeKey) {
    return repository.findExecutionWithRecordsByDedupeKey(dedupeKey);
  }
  const execution = await repository.findExecutionByDedupeKey(dedupeKey);
  return execution ? { execution, records: null } : null;
}

// Only write path without built-in period check — must match fillFrom/saveDraft.
async function assertTargetPeriodEditable(
  repository: CarryOverRepository,
  targetReportId: string,
): Promise<void> {
  const targetState = await repository.getTargetReportState(targetReportId);
  if (!targetState || !isTargetEditable(targetState)) {
    throw new CarryOverDomainError(
      "Carry-over requires an editable target period (open or reopened, not archived).",
    );
  }
}

function selectWritableTargetSections({
  existingExecution,
  sourceSections,
  targetSections,
}: CarryOverInputs): ReportSectionReadModel[] {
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
  return plannedTargetSections;
}

function planCarriedRun(inputs: CarryOverInputs, run: CarryOverRun): CarriedRunPlan {
  const targetSections = selectWritableTargetSections(inputs);
  // ONE lifecycle instant for the whole run, minted at the domain boundary:
  // the plan clones and the execution builder consume it and never invent
  // their own timestamps.
  const carriedAt = new Date();
  const carriedByAuthor = planCarriedEntries(inputs.sourceSections, targetSections, {
    ...run,
    carriedAt,
  });
  return { targetSections, carriedByAuthor, carriedAt, counts: carriedCounts(carriedByAuthor) };
}

// Replaying a completed carry-over must stay a no-op write: reuse the
// stored execution and leave every target section as it stands.
function buildCarryOverWrite(
  plan: CarriedRunPlan,
  run: CarryOverRun,
  existing: PriorCarryOverExecution | null,
): CarryOverWrite {
  if (existing) {
    return { execution: existing.execution, records: [], targetSections: plan.targetSections };
  }
  const targetSections = mergeCarriedIntoTargets(plan.targetSections, plan.carriedByAuthor);
  const execution = buildCarryOverExecution({
    ...run,
    carriedItemCount: plan.counts.items,
    carriedDecisionCount: plan.counts.decisions,
    now: plan.carriedAt,
  });
  return { execution, records: collectCarryOverRecords(plan.carriedByAuthor), targetSections };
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
  private async loadCarryOverInputs({
    sourceReportId,
    targetReportId,
    dedupeKey,
  }: CarryOverRun): Promise<CarryOverInputs> {
    const existingExecution = await findPriorExecution(this.repository, dedupeKey);
    const sourceSections = await this.repository.getSourceSections(sourceReportId);
    const targetSections = await this.repository.getTargetSections(targetReportId);

    if (sourceSections.length === 0 || targetSections.length === 0) {
      throw new CarryOverDomainError("Carry-over requires both source and target sections.");
    }

    await assertTargetPeriodEditable(this.repository, targetReportId);

    return { existingExecution, sourceSections, targetSections };
  }

  async executeCarryOver(sourceReportId: string, targetReportId: string): Promise<CarryOverResult> {
    if (sourceReportId === targetReportId) {
      throw new CarryOverDomainError("Carry-over requires different source and target reports.");
    }

    const run = {
      sourceReportId,
      targetReportId,
      dedupeKey: `${sourceReportId}:${targetReportId}`,
    };
    const inputs = await this.loadCarryOverInputs(run);
    const plan = planCarriedRun(inputs, run);
    const write = buildCarryOverWrite(plan, run, inputs.existingExecution);

    this.logger.info("executing carry-over", {
      sourceReportId,
      targetReportId,
      sourceSections: inputs.sourceSections.length,
      carriedItems: plan.counts.items,
      carriedDecisions: plan.counts.decisions,
    });
    return this.repository.saveCarryOver(write.execution, write.records, write.targetSections);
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
