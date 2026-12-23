import { Prisma } from "@prisma/client";
import {
  draftSaveSchema,
  type ItemOutcomeResult,
  type ItemOutcomeState,
  MAX_RECORDS_PER_SECTION_SAVE,
  type PromotePlanInput,
  type ReportSectionReadModel,
  reportSectionReadModelSchema,
  type ResolvePlanInput,
  type RestorePlanInput,
  validateRecordActivityIds,
  validateStageOwnership,
} from "@weeklyreport/shared";

import type { PrismaService } from "../../../../infrastructure/prisma/prisma.service.js";
import { ReportSectionDomainError } from "../../application/report-sections/report-sections.service.js";
import {
  promoteItemTransition,
  resolveItemTransition,
  restoreItemTransition,
} from "../../domain/item-outcome-transition.js";
import {
  LeadFormConstraintError,
  LeadFormDomainError,
  LeadFormIntegrityError,
} from "../../domain/lead-form-shared.js";
import { resolveOutcomeSource } from "../item-outcome-source-freshness/item-outcome-source.js";
import {
  advanceOutcomeVersion,
  loadOutcomeTarget,
  readOutcomeResult,
} from "../item-outcome-source-freshness/item-outcome-target.js";
import {
  writeResolvedOutcome,
  writeRestoredOutcome,
} from "../item-outcome-source-freshness/item-outcome-write.js";

type Item = ReportSectionReadModel["items"][number];

interface OutcomeTransition {
  beforeState: Readonly<ItemOutcomeState>;
  afterState: Readonly<ItemOutcomeState>;
  text: string;
}

type OutcomeCandidate = Omit<
  Item,
  | "projectId"
  | "activityId"
  | "priorityRank"
  | "pausedReason"
  | "nextStepText"
  | "resolution"
  | "outcomeHistory"
> & {
  projectId: string | null;
  activityId: string | null;
  priorityRank: number | null;
  pausedReason: string | null;
  nextStepText: string | null;
  resolution: null;
  outcomeHistory: never[];
};

function parentProjectId(source: Item, command: ResolvePlanInput): string | null {
  if (command.parent === undefined) return source.projectId ?? null;
  if (command.parent.kind === "product") return command.parent.id;
  return null;
}

function parentActivityId(source: Item, command: ResolvePlanInput): string | null {
  if (command.parent === undefined) return source.activityId ?? null;
  if (command.parent.kind === "activity") return command.parent.id;
  return null;
}

export function outcomeCandidate(
  source: Item,
  command: ResolvePlanInput,
  transition: OutcomeTransition,
): OutcomeCandidate {
  const projectId = parentProjectId(source, command);
  const activityId = parentActivityId(source, command);
  return {
    ...source,
    ...transition.afterState,
    text: transition.text,
    projectId,
    activityId,
    stageNames: command.stageNames ?? (activityId !== null ? [] : source.stageNames),
    priorityRank:
      command.priorityRank !== undefined ? command.priorityRank : (source.priorityRank ?? null),
    // Every explicit outcome acknowledges the carried occurrence. Clear the
    // marker in the same transaction as the outcome and its audit event.
    carriedOver: false,
    resolution: null,
    outcomeHistory: [],
  };
}

function validateOutcomeItem(
  section: ReportSectionReadModel,
  item: ReportSectionReadModel["items"][number],
) {
  // The moved item is a server copy of a stored row: its stored text and
  // stage names are read as stored. Command-supplied text, stage names and
  // reason were already validated by the command schema.
  const input = {
    ...draftSaveSchema.parse({
      reportSectionId: section.reportSectionId,
      version: section.version,
      projectStatuses: [],
      items: [],
      risks: [],
      decisions: [],
    }),
    items: reportSectionReadModelSchema.parse({ ...section, items: [item] }).items,
  };
  const violation =
    validateStageOwnership(section, input)[0] ?? validateRecordActivityIds(section, input)[0];
  if (violation) throw new ReportSectionDomainError(violation.code, violation.message);
}

type LoadedTarget = Awaited<ReturnType<typeof loadOutcomeTarget>>;
type PlanStates = ReturnType<typeof promoteItemTransition>;

interface IdentifiedSource {
  readonly source: Item;
  readonly stableId: string;
}

interface PlanEvent {
  readonly commandId: string;
  readonly stableId: string;
  readonly outcome: "restore" | "plan_next" | "promote";
  readonly transition: PlanStates;
  readonly reversesEventId: string | null;
}

async function loadAdmissibleSource(
  tx: Prisma.TransactionClient,
  section: ReportSectionReadModel,
  command: ResolvePlanInput,
): Promise<IdentifiedSource> {
  const source = await resolveOutcomeSource(tx, section, command);
  const stableId = source.stableId;
  if (!stableId) throw new LeadFormIntegrityError("This plan has no durable identity.");
  if (command.source.kind === "prior" && section.items.length >= MAX_RECORDS_PER_SECTION_SAVE) {
    throw new LeadFormConstraintError("This section has reached its item limit.");
  }
  return { source, stableId };
}

function requireSectionRecord(
  section: ReportSectionReadModel,
  recordId: string,
  unavailableMessage: string,
): IdentifiedSource {
  const source = section.items.find((item) => item.id === recordId);
  if (!source?.stableId) throw new LeadFormDomainError(unavailableMessage);
  return { source, stableId: source.stableId };
}

function validateTransitionedItem(
  section: ReportSectionReadModel,
  source: Item,
  { afterState }: PlanStates,
): void {
  validateOutcomeItem(section, {
    ...source,
    ...afterState,
    text: afterState.text ?? source.text,
    resolution: null,
  });
}

async function createPlanEvent(
  tx: Prisma.TransactionClient,
  { section, requestHash, actor }: LoadedTarget,
  { commandId, stableId, outcome, transition, reversesEventId }: PlanEvent,
): Promise<void> {
  await tx.itemOutcomeEvent.create({
    data: {
      id: commandId,
      reportSectionId: section.reportSectionId,
      stableId,
      requestHash,
      outcome,
      actorId: actor.id,
      actorName: actor.name,
      beforeState: transition.beforeState,
      afterState: transition.afterState,
      reversesEventId,
    },
  });
}

async function resolvePlanInTransaction(
  tx: Prisma.TransactionClient,
  command: ResolvePlanInput,
  userId: string,
): Promise<ItemOutcomeResult> {
  const target = await loadOutcomeTarget(tx, command, { userId, operation: "resolve" });
  if (target.replay) return target.replay;
  const { source, stableId } = await loadAdmissibleSource(tx, target.section, command);
  const transition = resolveItemTransition(source, command);
  const candidate = outcomeCandidate(source, command, transition);
  validateOutcomeItem(target.section, candidate);
  // Source locks precede the write trigger's shared semantic-generation row.
  await advanceOutcomeVersion(tx, command);
  await writeResolvedOutcome(tx, command, {
    sectionId: target.section.reportSectionId,
    requestHash: target.requestHash,
    actor: target.actor,
    stableId,
    transition,
    candidate,
    previousCarriedOver: source.carriedOver,
  });
  return readOutcomeResult(tx, target, stableId);
}

export async function resolvePlanTx(
  prisma: PrismaService,
  command: ResolvePlanInput,
  userId: string,
): Promise<ItemOutcomeResult> {
  return prisma.$transaction((tx) => resolvePlanInTransaction(tx, command, userId), {
    timeout: 15_000,
  });
}

async function restorePlanInTransaction(
  tx: Prisma.TransactionClient,
  command: RestorePlanInput,
  userId: string,
): Promise<ItemOutcomeResult> {
  const target = await loadOutcomeTarget(tx, command, { userId, operation: "restore" });
  if (target.replay) return target.replay;
  const { source, stableId } = requireSectionRecord(
    target.section,
    command.recordId,
    "This plan is no longer available. Reload the report.",
  );
  const transition = restoreItemTransition(source);
  validateTransitionedItem(target.section, source, transition);
  await advanceOutcomeVersion(tx, command);
  await createPlanEvent(tx, target, {
    commandId: command.commandId,
    stableId,
    outcome: "restore",
    transition,
    reversesEventId: transition.reversesEventId,
  });
  await writeRestoredOutcome(tx, command, { source, transition });
  return readOutcomeResult(tx, target, stableId);
}

export async function restorePlanTx(
  prisma: PrismaService,
  command: RestorePlanInput,
  userId: string,
): Promise<ItemOutcomeResult> {
  return prisma.$transaction((tx) => restorePlanInTransaction(tx, command, userId), {
    timeout: 15_000,
  });
}

interface PromotedRecord extends IdentifiedSource {
  readonly transition: PlanStates;
}

async function writePromotedItem(
  tx: Prisma.TransactionClient,
  reportSectionId: string,
  { source, stableId, transition }: PromotedRecord,
): Promise<void> {
  await tx.item.update({
    where: {
      reportSectionId_stableId: { reportSectionId, stableId },
    },
    data: {
      ...transition.afterState,
      text: transition.afterState.text ?? source.text,
      carriedOver: false,
      resolution: Prisma.DbNull,
    },
  });
}

async function promotePlanInTransaction(
  tx: Prisma.TransactionClient,
  command: PromotePlanInput,
  userId: string,
): Promise<ItemOutcomeResult> {
  const target = await loadOutcomeTarget(tx, command, { userId, operation: "promote" });
  if (target.replay) return target.replay;
  const { source, stableId } = requireSectionRecord(
    target.section,
    command.recordId,
    "This record is no longer available. Reload the report.",
  );
  const transition = promoteItemTransition(source, command.target);
  validateTransitionedItem(target.section, source, transition);
  await advanceOutcomeVersion(tx, command);
  await createPlanEvent(tx, target, {
    commandId: command.commandId,
    stableId,
    outcome: command.target === "next" ? "plan_next" : "promote",
    transition,
    reversesEventId: null,
  });
  await writePromotedItem(tx, target.section.reportSectionId, { source, stableId, transition });
  return readOutcomeResult(tx, target, stableId);
}

// One transaction replaces the active result with the linked commitment,
// consumes it and appends the audit event whose before-state keeps the
// superseded result readable. Moving to Next preserves workflow state.
export async function promotePlanTx(
  prisma: PrismaService,
  command: PromotePlanInput,
  userId: string,
): Promise<ItemOutcomeResult> {
  return prisma.$transaction((tx) => promotePlanInTransaction(tx, command, userId), {
    timeout: 15_000,
  });
}
