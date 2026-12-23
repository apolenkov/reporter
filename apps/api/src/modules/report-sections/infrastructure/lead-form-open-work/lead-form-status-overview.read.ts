import type { Prisma } from "@prisma/client";

import type { PrismaService } from "../../../../infrastructure/prisma/prisma.service";
import type {
  StatusOverviewPeriodRead,
  StatusOverviewViewer,
} from "../../domain/lead-form-shared.js";
import { resolveStatusOverviewPredecessor } from "./lead-form-status-overview.predecessor.js";

function findPreviousReport(
  tx: Prisma.TransactionClient,
  periodStart: Date,
  { authorId, viewerId }: StatusOverviewViewer,
) {
  return tx.report.findFirst({
    where: { periodStart: { lt: periodStart } },
    orderBy: [{ periodStart: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      periodStart: true,
      periodEnd: true,
      publishedSnapshot: true,
      publishedSectionScopes: {
        where: { authorId: { in: [authorId, viewerId] } },
        select: {
          authorId: true,
          reportSectionId: true,
          groupId: true,
        },
      },
    },
  });
}

async function readStatusOverviewPeriods(
  tx: Prisma.TransactionClient,
  reportId: string,
  viewer: StatusOverviewViewer,
): Promise<StatusOverviewPeriodRead | null> {
  const current = await tx.report.findUnique({
    where: { id: reportId },
    select: { id: true, periodStart: true, periodEnd: true },
  });
  if (!current) return null;

  const predecessor = await findPreviousReport(tx, current.periodStart, viewer);
  const currentPeriod = {
    reportId: current.id,
    periodStart: current.periodStart,
    periodEnd: current.periodEnd,
  };
  return {
    current: currentPeriod,
    predecessor: predecessor
      ? await resolveStatusOverviewPredecessor(tx, predecessor, viewer)
      : { availability: "unavailable", reason: "no_predecessor" },
  };
}

/**
 * Reads only the selected period identity and the immediately earlier report.
 * Snapshot content wins; live fallback is accepted only from a submitted,
 * object-authorized section.
 */
export function getStatusOverviewPeriodsRead(
  prisma: PrismaService,
  reportId: string,
  viewer: StatusOverviewViewer,
): Promise<StatusOverviewPeriodRead | null> {
  return prisma.$transaction((tx) => readStatusOverviewPeriods(tx, reportId, viewer), {
    isolationLevel: "RepeatableRead",
  });
}
