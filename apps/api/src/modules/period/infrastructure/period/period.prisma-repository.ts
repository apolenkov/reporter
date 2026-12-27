import { Inject, Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { currentPeriodLifecycleSchema, REOPEN_AUTO_CLOSE_NOTES } from "@weeklyreport/shared";

import { PrismaService } from "../../../../infrastructure/prisma/prisma.service.js";
import { lockStatusGraph } from "../../../../lib/saml-env-keys/status-graph-lock.js";
import { AdminPeriodOverlapError } from "../../../admin/index.js";
import {
  lockAllReminderPolicies,
  pauseReminderRulesForReport,
  synchronizeReminderRulesForReport,
} from "../../../reminders/index.js";
import {
  buildAssembledReportFromPrismaRow,
  reportFullIncludeForSnapshot,
  toPublishedSnapshotJson,
  toSectionRecordOmissions,
} from "../../../report-sections/index.js";
import { freezePublishedSnapshot } from "../../../search/index.js";
import {
  queryLatestPublishedNonArchivedId,
  WEEKLY_REPORT_LIFECYCLE,
  type WeeklyReportLifecyclePort,
} from "../../../weekly-report/index.js";
import {
  PeriodAccessError,
  type PeriodRepository,
  PeriodScopeError,
  PeriodStaleStateError,
  type PublishPeriodOutcome,
} from "../../application/period.service.js";
import {
  isPeriodOverlapConflict,
  PeriodLifecycleIntegrityError,
} from "../../application/period-factory.js";
import type { PeriodLifecycleExpectation } from "../../domain/period-lifecycle-expectation.js";
import { buildTransition } from "../../domain/period-transition.js";
import { publishCompareAndSet } from "./publish-compare-and-set.js";
import { type ReopenCasOutcome, reopenCompareAndSet } from "./reopen-compare-and-set.js";

interface PublishRequest {
  readonly userId: string;
  readonly expected: PeriodLifecycleExpectation;
}

interface PendingReopen {
  readonly expected: PeriodLifecycleExpectation;
  readonly reopenedAt: Date;
  readonly enforceSingleReopen: boolean;
}

const PERIOD_LIFECYCLE_SELECT = {
  id: true,
  periodStart: true,
  periodEnd: true,
  status: true,
  periodState: true,
  periodStatus: true,
  archived: true,
  autoPublished: true,
  autoArchived: true,
  publishedAt: true,
  publishedById: true,
  reopenedAt: true,
} as const;

// The publishedSnapshot check requires the guarded write itself to carry the
// prospective published metadata. Build that provisional snapshot from the same
// timestamp and publisher as the CAS; the post-CAS read in sealPublication
// replaces it with the exact state that won the transition. Under READ
// COMMITTED, each statement sees the latest committed row, and the CAS holds the
// row lock until commit, so the second read cannot observe a torn publication.
async function buildProvisionalSnapshot(
  tx: Prisma.TransactionClient,
  reportId: string,
  { userId, publishAt }: { readonly userId: string; readonly publishAt: Date },
) {
  const candidate = await tx.report.findUnique({
    where: { id: reportId },
    include: reportFullIncludeForSnapshot,
  });
  const publisher = candidate ? await tx.user.findUnique({ where: { id: userId } }) : null;

  return candidate
    ? toPublishedSnapshotJson(
        buildAssembledReportFromPrismaRow({
          ...candidate,
          status: "published",
          publishedAt: publishAt,
          publishedById: userId,
          publishedBy: publisher,
        }),
        toSectionRecordOmissions(candidate),
      )
    : {};
}

// Runs after the CAS won, in the same transaction: a throw rolls the publish back.
async function sealPublication(tx: Prisma.TransactionClient, reportId: string): Promise<void> {
  const submittedSections = await tx.reportSection.count({
    where: { reportId, status: "submitted" },
  });
  if (submittedSections === 0) {
    throw new PeriodAccessError("At least one section must be submitted before publishing.");
  }

  await pauseReminderRulesForReport(tx, reportId);

  // updateMany cannot carry an `include`, so re-read and replace the
  // provisional snapshot inside this transaction to stay atomic.
  await freezePublishedSnapshot(tx, reportId);
}

async function publishWithinTransaction(
  tx: Prisma.TransactionClient,
  reportId: string,
  { userId, expected }: PublishRequest,
): Promise<PublishPeriodOutcome> {
  const publishAt = new Date();
  // Same lane as reopenPeriod: with no reminder policies to lock, a Head
  // reopen could otherwise read the latest published period before this
  // publication commits and reopen a period it has just made historical.
  await lockStatusGraph(tx);
  await lockAllReminderPolicies(tx);
  const provisionalSnapshot = await buildProvisionalSnapshot(tx, reportId, { userId, publishAt });

  const outcome = await publishCompareAndSet(tx, reportId, {
    expected,
    data: {
      ...buildTransition("publish", { now: publishAt, userId }),
      publishedSnapshot: provisionalSnapshot,
    },
  });

  if (outcome !== "transitioned") {
    return { transitioned: false, reason: outcome };
  }

  await sealPublication(tx, reportId);
  return { transitioned: true };
}

// The single-active-reopen guard a Head is held to and an Admin is not.
async function assertHeadMayReopen(tx: Prisma.TransactionClient, reportId: string): Promise<void> {
  const reopened = await tx.report.findFirst({
    where: { periodStatus: "reopened", archived: false },
    select: { id: true },
  });
  if (reopened) {
    throw new PeriodScopeError(
      "Another period is already reopened. Publish it before reopening another.",
    );
  }
  // A newer publication committed after the service gate makes this
  // target historical; a Head may reopen only the latest published.
  if ((await queryLatestPublishedNonArchivedId(tx)) !== reportId) {
    throw new PeriodScopeError("Only the active period can be published or reopened.");
  }
}

function assertReopenTransitioned(outcome: ReopenCasOutcome): void {
  if (outcome === "transitioned") return;
  // Distinguish a stale expected tuple from an ineligible lifecycle.
  if (outcome === "stale") {
    throw new PeriodStaleStateError(
      "The period changed while it was being reopened. Reload and retry.",
    );
  }
  throw new PeriodScopeError(
    outcome === "archived"
      ? "Archived periods cannot be reopened."
      : "Only published periods can be reopened.",
  );
}

async function endSubmittedReturns(
  tx: Prisma.TransactionClient,
  reportId: string,
  reopenedAt: Date,
): Promise<void> {
  // A change request on a draft has no revocation timestamp. End that
  // return too, without marking untouched sections as returned.
  await tx.reportSection.updateMany({
    where: {
      reportId,
      status: "submitted",
      OR: [
        { revokedAt: { not: null } },
        { sectionReviews: { some: { verdict: "changes_requested" } } },
      ],
    },
    data: { revokedAt: reopenedAt },
  });
}

async function returnSectionsToDraft(
  tx: Prisma.TransactionClient,
  reportId: string,
  reopenedAt: Date,
): Promise<void> {
  await endSubmittedReturns(tx, reportId, reopenedAt);
  await tx.reportSection.updateMany({
    where: { reportId, status: "submitted" },
    data: { status: "draft", submittedAt: null },
  });
  // Their sections are draft again, so a pending section-reopen request
  // has nothing left to reopen. Unlike a stale approval, no reviewer
  // decided it, so reviewedById stays null; the shared auto-close note
  // marks the system closure for the UI (openspec/specs/reopen-requests,
  // "A period reopen closes the pending section requests it supersedes").
  await tx.reopenRequest.updateMany({
    where: { status: "pending", reportSection: { reportId } },
    data: {
      status: "rejected",
      reviewedAt: reopenedAt,
      reviewNote: REOPEN_AUTO_CLOSE_NOTES.periodReopened,
    },
  });
}

async function reopenWithinTransaction(
  tx: Prisma.TransactionClient,
  reportId: string,
  { expected, reopenedAt, enforceSingleReopen }: PendingReopen,
): Promise<void> {
  await lockStatusGraph(tx);
  const policies = await lockAllReminderPolicies(tx);
  if (enforceSingleReopen) {
    await assertHeadMayReopen(tx, reportId);
  }
  // Full expected lifecycle + boundaries close reopen races against any
  // competing lifecycle or reporting-window change.
  const outcome = await reopenCompareAndSet(tx, reportId, {
    expected,
    data: buildTransition("reopen", { now: reopenedAt }),
  });
  assertReopenTransitioned(outcome);

  await returnSectionsToDraft(tx, reportId, reopenedAt);
  await synchronizeReminderRulesForReport(tx, policies, { reportId, now: reopenedAt });
}

@Injectable()
export class PeriodPrismaRepository implements PeriodRepository {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    // The lifecycle resolvers live once in the weekly-report repository (the
    // canonical home of getCurrentEditableId). Delegating to it keeps the head's
    // authz target and the weekly-report default in lock-step — no second copy.
    @Inject(WEEKLY_REPORT_LIFECYCLE)
    private readonly weeklyReportRepository: WeeklyReportLifecyclePort,
  ) {}

  async getReportById(
    reportId: string,
  ): Promise<(PeriodLifecycleExpectation & { readonly id: string }) | null> {
    const report = await this.prisma.report.findUnique({
      where: { id: reportId },
      select: PERIOD_LIFECYCLE_SELECT,
    });

    if (!report) return null;
    const lifecycle = currentPeriodLifecycleSchema.safeParse(report);
    if (!lifecycle.success) throw new PeriodLifecycleIntegrityError();
    return {
      id: report.id,
      periodStart: report.periodStart,
      periodEnd: report.periodEnd,
      ...lifecycle.data,
    };
  }

  getCurrentEditableId(): Promise<string | null> {
    return this.weeklyReportRepository.getCurrentEditableId();
  }

  getLatestPublishedNonArchivedId(): Promise<string | null> {
    return this.weeklyReportRepository.getLatestPublishedNonArchivedId();
  }

  async getReopenedNonArchivedId(): Promise<string | null> {
    // periodStatus='reopened' is the canonical reopen marker (status stays published).
    const reopened = await this.prisma.report.findFirst({
      where: { periodStatus: "reopened", archived: false },
      orderBy: [{ periodStart: "desc" }, { id: "desc" }],
      select: { id: true },
    });
    return reopened?.id ?? null;
  }

  async publishPeriod(
    reportId: string,
    userId: string,
    expected: PeriodLifecycleExpectation,
  ): Promise<PublishPeriodOutcome> {
    return this.prisma.$transaction((tx) =>
      publishWithinTransaction(tx, reportId, { userId, expected }),
    );
  }

  async reopenPeriod(
    reportId: string,
    expected: PeriodLifecycleExpectation,
    { enforceSingleReopen }: { readonly enforceSingleReopen: boolean },
  ): Promise<void> {
    const reopenedAt = new Date();
    try {
      await this.prisma.$transaction((tx) =>
        reopenWithinTransaction(tx, reportId, { expected, reopenedAt, enforceSingleReopen }),
      );
    } catch (error) {
      // Translate a period-range overlap into the domain error.
      if (isPeriodOverlapConflict(error)) {
        throw new AdminPeriodOverlapError("A period already exists for these dates.");
      }
      throw error;
    }
  }
}
