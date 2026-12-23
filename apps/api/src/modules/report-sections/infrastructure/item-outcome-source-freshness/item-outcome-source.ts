import type { Prisma } from "@prisma/client";
import type { ReportSectionReadModel, ResolvePlanInput } from "@weeklyreport/shared";

import { LeadFormConstraintError, LeadFormDomainError } from "../../domain/lead-form-shared.js";
import {
  assertLatestOutcomeSource,
  type OutcomeSourceReportRow,
  resolveEligibleOutcomeSourceSection,
} from "./item-outcome-source-freshness.js";

const PRIOR_UNAVAILABLE = "The prior plan is not available.";

type OutcomeItem = ReportSectionReadModel["items"][number];

function currentOccurrence(target: ReportSectionReadModel, recordId: string): OutcomeItem {
  const item = target.items.find((candidate) => candidate.id === recordId);
  if (!item?.stableId)
    throw new LeadFormDomainError("The plan is no longer available. Reload the report.");
  return item;
}

async function readPeriodStart(tx: Prisma.TransactionClient, reportId: string): Promise<Date> {
  const currentPeriod = await tx.report.findUnique({
    where: { id: reportId },
    select: { periodStart: true },
  });
  if (!currentPeriod) throw new LeadFormDomainError("The report is not available.");
  return currentPeriod.periodStart;
}

interface PriorReportQuery {
  readonly reportId: string;
  readonly before: Date;
  readonly authorId: string;
}

async function lockPriorReport(
  tx: Prisma.TransactionClient,
  { reportId, before, authorId }: PriorReportQuery,
): Promise<OutcomeSourceReportRow> {
  // The report lock also serializes submitted-source revocation and publication.
  // The status-graph lock was already acquired before locking the target.
  await tx.$queryRaw`SELECT "id" FROM "Report" WHERE "id" = ${reportId} FOR UPDATE`;
  const prior = await tx.report.findFirst({
    where: {
      id: reportId,
      periodStart: { lt: before },
    },
    select: {
      id: true,
      periodStart: true,
      periodEnd: true,
      createdAt: true,
      status: true,
      periodStatus: true,
      publishedSnapshot: true,
      publishedSectionScopes: {
        where: { authorId },
        select: { authorId: true, reportSectionId: true, groupId: true },
      },
    },
  });
  if (!prior) throw new LeadFormDomainError(PRIOR_UNAVAILABLE);
  return prior;
}

function assertNoCurrentOccurrence(target: ReportSectionReadModel, stableId: string): void {
  if (target.items.some((candidate) => candidate.stableId === stableId)) {
    throw new LeadFormConstraintError(
      "This plan already has a current occurrence. Update that occurrence instead.",
    );
  }
}

export async function resolveOutcomeSource(
  tx: Prisma.TransactionClient,
  target: ReportSectionReadModel,
  command: ResolvePlanInput,
): Promise<OutcomeItem> {
  if (command.source.kind === "current") {
    return currentOccurrence(target, command.source.recordId);
  }
  const periodStart = await readPeriodStart(tx, target.reportId);
  const prior = await lockPriorReport(tx, {
    reportId: command.source.reportId,
    before: periodStart,
    authorId: target.authorId,
  });
  const section = await resolveEligibleOutcomeSourceSection(tx, prior, target.authorId);
  const item = section?.items.find((candidate) => candidate.id === command.source.recordId);
  if (!item?.stableId) throw new LeadFormDomainError(PRIOR_UNAVAILABLE);
  assertNoCurrentOccurrence(target, item.stableId);
  await assertLatestOutcomeSource(tx, {
    source: prior,
    targetPeriodStart: periodStart,
    authorId: target.authorId,
    stableId: item.stableId,
  });
  return item;
}
