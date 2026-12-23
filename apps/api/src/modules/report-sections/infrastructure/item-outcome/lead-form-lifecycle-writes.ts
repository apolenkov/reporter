import type { Prisma } from "@prisma/client";

import type { PrismaService } from "../../../../infrastructure/prisma/prisma.service";
import { isUniqueViolation } from "../../../../lib/logger/prisma-unique-violation.js";
import { lockCurrentEditableReport } from "../../../../lib/logger/report-lifecycle.js";
import { PeriodLifecycleIntegrityError } from "../../../period/index.js";
import { applyRevokeTransition } from "../../application/report-sections-2/revoke-transition.js";
import {
  LeadFormAccessError,
  LeadFormConstraintError,
  LeadFormDomainError,
  reopenBlockedMessage,
  ReopenRequestError,
} from "../../domain/lead-form-shared.js";

const NON_EDITABLE_PERIOD_MESSAGE = "Cannot revoke a submission from a non-editable period.";

interface ScopedRevocation {
  readonly revokedBy: string;
  readonly scope: Record<string, unknown>;
}

interface ReopenRequestDraft {
  readonly userId: string;
  readonly reason: string | undefined;
}

type ReportGateKind = Awaited<ReturnType<typeof lockCurrentEditableReport>>["kind"];

function assertRevocablePeriod(gateKind: ReportGateKind): void {
  if (gateKind === "inconsistent") {
    // The lifecycle reader fails closed. At this write boundary the caller
    // can only recover by reloading the period, so expose the stable form
    // constraint while retaining the rejection and transaction rollback.
    throw new LeadFormConstraintError(NON_EDITABLE_PERIOD_MESSAGE);
  }
  if (gateKind === "not-found") {
    // The section-joined row vanished between the scoped service load and
    // this lock — that is a NOT_FOUND, not a period-state constraint.
    throw new LeadFormDomainError("The target section no longer exists.");
  }
  if (gateKind !== "editable") {
    throw new LeadFormConstraintError(NON_EDITABLE_PERIOD_MESSAGE);
  }
}

async function rejectUnappliedRevoke(
  tx: Prisma.TransactionClient,
  sectionId: string,
  scope: ScopedRevocation["scope"],
): Promise<never> {
  const available = await tx.reportSection.findFirst({
    where: { AND: [{ id: sectionId }, scope] },
    select: { id: true },
  });
  if (!available) {
    throw new LeadFormDomainError("The target section no longer exists.");
  }
  throw new LeadFormConstraintError(NON_EDITABLE_PERIOD_MESSAGE);
}

export async function revokeSectionSubmissionTx(
  prisma: PrismaService,
  sectionId: string,
  { revokedBy, scope }: ScopedRevocation,
): Promise<void> {
  // Recheck caller scope in the submitted CAS after the parent lifecycle lock.
  await prisma.$transaction(async (tx) => {
    const gate = await lockCurrentEditableReport(tx, { sectionId });
    assertRevocablePeriod(gate.kind);
    const count = await applyRevokeTransition(tx, sectionId, { revokedBy, scope });
    if (count === 0) await rejectUnappliedRevoke(tx, sectionId, scope);
  });
}

async function revokeSubmittedSections(
  tx: Prisma.TransactionClient,
  reportId: string,
  { revokedBy, scope }: ScopedRevocation,
): Promise<number> {
  const result = await tx.reportSection.updateMany({
    where: {
      reportId,
      status: "submitted",
      report: {
        archived: false,
        periodStatus: { in: ["open", "reopened"] },
      },
      ...scope,
    },
    data: {
      status: "draft",
      revokedAt: new Date(),
      revokedBy,
      submittedAt: null,
    },
  });
  return result.count;
}

export function revokeAllSubmittedTx(
  prisma: PrismaService,
  reportId: string,
  revocation: ScopedRevocation,
): Promise<number> {
  // The parent-first lock is the lifecycle authority. The group scope and
  // relation predicate remain defense-in-depth on the section write.
  return prisma.$transaction(async (tx) => {
    const gate = await lockCurrentEditableReport(tx, { reportId });
    if (gate.kind === "inconsistent") {
      throw new LeadFormConstraintError("Cannot revoke submissions from a non-editable period.");
    }
    if (gate.kind !== "editable") return 0;
    return revokeSubmittedSections(tx, reportId, revocation);
  });
}

function assertReopenablePeriod(gateKind: ReportGateKind, sectionId: string): void {
  if (gateKind === "inconsistent") {
    throw new PeriodLifecycleIntegrityError();
  }
  if (gateKind === "not-found") {
    throw new LeadFormDomainError(`Section ${sectionId} not found.`);
  }
  if (gateKind === "not-editable") {
    throw new ReopenRequestError(reopenBlockedMessage("period_closed"));
  }
}

async function assertOwnSubmittedSection(
  tx: Prisma.TransactionClient,
  sectionId: string,
  userId: string,
): Promise<void> {
  const section = await tx.reportSection.findUnique({
    where: { id: sectionId },
    select: { authorId: true, status: true },
  });
  if (!section) {
    throw new LeadFormDomainError(`Section ${sectionId} not found.`);
  }
  if (section.authorId !== userId) {
    throw new LeadFormAccessError("Can only request reopen for your own section.");
  }
  if (section.status !== "submitted") {
    throw new ReopenRequestError(reopenBlockedMessage("not_submitted"));
  }
}

export async function createReopenRequestTx(
  prisma: PrismaService,
  sectionId: string,
  { userId, reason }: ReopenRequestDraft,
): Promise<void> {
  try {
    await prisma.$transaction(async (tx) => {
      const gate = await lockCurrentEditableReport(tx, { sectionId });
      assertReopenablePeriod(gate.kind, sectionId);
      await assertOwnSubmittedSection(tx, sectionId, userId);
      await tx.reopenRequest.create({
        data: {
          reportSectionId: sectionId,
          requestedById: userId,
          reason: reason && reason.trim().length > 0 ? reason.trim() : null,
        },
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ReopenRequestError(reopenBlockedMessage("pending_request_exists"));
    }
    throw error;
  }
}
