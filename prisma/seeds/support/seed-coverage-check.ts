import type { PrismaClient } from "@prisma/client";

async function findMissingWorkflowStatuses(
  prisma: PrismaClient,
  reportId: string,
): Promise<string[]> {
  const REQUIRED_STATUSES = ["planned", "in_progress", "paused", "postponed", "done"] as const;

  const statusGroups = await prisma.item.groupBy({
    by: ["workflowStatus"],
    _count: true,
    where: { reportSection: { reportId } },
  });
  const present = new Set(statusGroups.map((g) => g.workflowStatus));
  return REQUIRED_STATUSES.filter((s) => !present.has(s));
}

async function findMissingRiskSeverities(
  prisma: PrismaClient,
  reportId: string,
): Promise<string[]> {
  const severityGroups = await prisma.risk.groupBy({
    by: ["severity"],
    _count: true,
    where: { reportSection: { reportId } },
  });
  const severities = new Set(severityGroups.map((g) => g.severity));
  return (["at-risk", "blocked"] as const).filter((s) => !severities.has(s));
}

export async function assertSeedCoverage(
  prisma: PrismaClient,
  label: string,
  reportId: string,
): Promise<void> {
  const missingStatuses = await findMissingWorkflowStatuses(prisma, reportId);
  const missingSeverities = await findMissingRiskSeverities(prisma, reportId);
  const spreadRanks = await prisma.item.count({
    where: { priorityRank: { gt: 1 }, reportSection: { reportId } },
  });

  const problems = [
    ...missingStatuses.map((s) => `no item with workflowStatus '${s}'`),
    ...missingSeverities.map((s) => `no risk with severity '${s}'`),
    ...(spreadRanks === 0 ? ["no item with priorityRank above 1"] : []),
  ];
  if (problems.length > 0) {
    throw new Error(`[${label}] status coverage gap: ${problems.join("; ")}`);
  }
  console.log(`[${label}] Status coverage OK (statuses, alarms, ranks).`);
}
