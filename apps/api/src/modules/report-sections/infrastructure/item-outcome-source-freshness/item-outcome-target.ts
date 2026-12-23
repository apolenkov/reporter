import type { Prisma } from "@prisma/client";
import {
  mapPrismaToAuthorReportSection,
  mapPrismaToReportSection,
  reportSectionFullInclude,
} from "@weeklyreport/report-persistence";
import type {
  ItemOutcomeResult,
  PromotePlanInput,
  ReportSectionReadModel,
  ResolvePlanInput,
  RestorePlanInput,
} from "@weeklyreport/shared";

import { lockCurrentEditableReport } from "../../../../lib/logger/report-lifecycle.js";
import { lockStatusGraph } from "../../../../lib/saml-env-keys/status-graph-lock.js";
import { SectionVersionConflictError } from "../../application/report-sections/report-sections.service.js";
import { LeadFormConstraintError, LeadFormDomainError } from "../../domain/lead-form-shared.js";
import { outcomeCommandHash, type OutcomeCommandOperation } from "../item-outcome-command-hash.js";
import { privateDraftOwnerWhere } from "../lead-form/private-draft-entitlement.js";

type Command = ResolvePlanInput | RestorePlanInput | PromotePlanInput;
type OutcomeTargetActor = Prisma.UserGetPayload<{
  select: { id: true; name: true; isActive: true };
}>;
interface OutcomeRequester {
  readonly userId: string;
  readonly operation: OutcomeCommandOperation;
}
type OutcomeSectionRow = Prisma.ReportSectionGetPayload<{
  include: typeof reportSectionFullInclude;
}>;
interface ReplayedOutcomeTarget {
  section: ItemOutcomeResult["section"];
  stableId: string;
  replayed: true;
}
interface LoadedOutcomeTarget {
  section: ReportSectionReadModel;
  actor: OutcomeTargetActor;
  requestHash: string;
  replay: ReplayedOutcomeTarget | null;
}
const SECTION_UNAVAILABLE = "The report section is not available.";
const VERSION_CONFLICT = "This section changed. Reload it before resolving the plan.";

function receiptMatches(
  receipt: {
    readonly reportSectionId: string;
    readonly actorId: string;
    readonly outcome: string;
    readonly requestHash: string;
  },
  expected: {
    readonly reportSectionId: string;
    readonly userId: string;
    readonly operation: OutcomeCommandOperation;
    readonly requestHash: string;
  },
): boolean {
  const { reportSectionId, userId, operation, requestHash } = expected;
  return (
    receipt.reportSectionId === reportSectionId &&
    receipt.actorId === userId &&
    (operation !== "restore" || receipt.outcome === "restore") &&
    receipt.requestHash === requestHash
  );
}

async function lockOutcomeSection(tx: Prisma.TransactionClient, reportSectionId: string) {
  // Prisma's callback deadline cannot interrupt an in-flight pg lock wait.
  await tx.$executeRaw`SET LOCAL lock_timeout = '15s'`;
  await lockStatusGraph(tx);
  const gate = await lockCurrentEditableReport(tx, {
    sectionId: reportSectionId,
  });
  const row = await tx.reportSection.findUnique({
    where: { id: reportSectionId },
    include: reportSectionFullInclude,
  });
  return { gate, row };
}

async function readActiveActor(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<OutcomeTargetActor> {
  const actor = await tx.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, isActive: true },
  });
  if (!actor?.isActive) throw new LeadFormDomainError(SECTION_UNAVAILABLE);
  return actor;
}

async function findOutcomeReplay(
  tx: Prisma.TransactionClient,
  commandId: string,
  expected: OutcomeRequester & { readonly row: OutcomeSectionRow; readonly requestHash: string },
): Promise<ReplayedOutcomeTarget | null> {
  const { row, userId, operation, requestHash } = expected;
  const receipt = await tx.itemOutcomeEvent.findUnique({
    where: { id: commandId },
  });
  if (!receipt) return null;
  if (!receiptMatches(receipt, { reportSectionId: row.id, userId, operation, requestHash })) {
    throw new LeadFormConstraintError(
      "This command identifier has already been used for another action.",
    );
  }
  return {
    section: await authorFormSectionOf(tx, row, userId),
    stableId: receipt.stableId,
    replayed: true,
  } satisfies ItemOutcomeResult;
}

function assertEditableDraft(
  gateKind: Awaited<ReturnType<typeof lockCurrentEditableReport>>["kind"],
  row: OutcomeSectionRow,
  expectedVersion: number,
): void {
  if (gateKind !== "editable" || row.status !== "draft") {
    throw new LeadFormConstraintError("Plan outcomes can only be changed in an editable draft.");
  }
  if (row.version !== expectedVersion) {
    throw new SectionVersionConflictError(VERSION_CONFLICT);
  }
}

export async function loadOutcomeTarget(
  tx: Prisma.TransactionClient,
  command: Command,
  { userId, operation }: OutcomeRequester,
): Promise<LoadedOutcomeTarget> {
  const { gate, row } = await lockOutcomeSection(tx, command.reportSectionId);
  if (row?.authorId !== userId || gate.kind === "not-found") {
    throw new LeadFormDomainError(SECTION_UNAVAILABLE);
  }
  const actor = await readActiveActor(tx, userId);
  const section = mapPrismaToReportSection(row);
  const requestHash = outcomeCommandHash(command, operation);
  const expected = { row, userId, operation, requestHash };
  const replay = await findOutcomeReplay(tx, command.commandId, expected);
  if (replay) return { section, actor, requestHash, replay };
  assertEditableDraft(gate.kind, row, command.version);
  return { section, actor, requestHash, replay: null };
}

export async function advanceOutcomeVersion(
  tx: Prisma.TransactionClient,
  command: Command,
): Promise<void> {
  const changed = await tx.reportSection.updateMany({
    where: {
      id: command.reportSectionId,
      version: command.version,
      status: "draft",
    },
    data: { version: { increment: 1 } },
  });
  if (changed.count !== 1) {
    throw new SectionVersionConflictError(VERSION_CONFLICT);
  }
}

// The result re-bases the author's form, which holds their unfinished risks
// and decisions: the complete projection would make the form drop them and
// the next autosave would then be refused for omitting them. Anyone without
// the private-draft entitlement keeps the complete projection.
async function authorFormSectionOf(
  tx: Prisma.TransactionClient,
  row: OutcomeSectionRow,
  actorId: string,
): Promise<ItemOutcomeResult["section"]> {
  const entitled = await tx.reportSection.findFirst({
    where: { id: row.id, ...privateDraftOwnerWhere(actorId) },
    select: { id: true },
  });
  return entitled ? mapPrismaToAuthorReportSection(row) : mapPrismaToReportSection(row);
}

interface ResultTarget {
  readonly section: { readonly reportSectionId: string };
  readonly actor: { readonly id: string };
}

export async function readOutcomeResult(
  tx: Prisma.TransactionClient,
  { section, actor }: ResultTarget,
  stableId: string,
): Promise<ItemOutcomeResult> {
  const row = await tx.reportSection.findUnique({
    where: { id: section.reportSectionId },
    include: reportSectionFullInclude,
  });
  if (!row) throw new LeadFormDomainError(SECTION_UNAVAILABLE);
  return {
    section: await authorFormSectionOf(tx, row, actor.id),
    stableId,
    replayed: false,
  };
}
