import { PeriodState, PeriodStatus, Prisma, type PrismaClient, ReportStatus } from "@prisma/client";

import { provisionalPublishedSnapshot } from "../../support/published-snapshot.js";
import { HEAD_USER_ID, SEED_REPORTS } from "../../support/seed-constants.js";

const activeReport = SEED_REPORTS.active;
const publishedReport = SEED_REPORTS.published;

// An upsert rerun restores the whole lifecycle tuple: no publication, reopen,
// or automation residue may survive on the open report. DbNull writes SQL
// NULL for the absent snapshot (JsonNull would read as present).
const ACTIVE_FIELDS = {
  periodStart: new Date(activeReport.periodStart),
  periodEnd: new Date(activeReport.periodEnd),
  deadline: new Date(activeReport.deadline),
  status: ReportStatus[activeReport.status],
  periodStatus: PeriodStatus[activeReport.periodStatus],
  periodState: PeriodState.open,
  archived: false,
  autoPublished: false,
  autoArchived: false,
  publishedAt: null,
  publishedById: null,
  reopenedAt: null,
  publishedSnapshot: Prisma.DbNull,
  weekLabel: activeReport.weekLabel,
};

const PUBLISHED_FIELDS = {
  periodStart: new Date(publishedReport.periodStart),
  periodEnd: new Date(publishedReport.periodEnd),
  deadline: new Date(publishedReport.deadline),
  status: ReportStatus[publishedReport.status],
  periodStatus: PeriodStatus[publishedReport.periodStatus],
  periodState: PeriodState.published,
  archived: false,
  autoPublished: false,
  autoArchived: false,
  reopenedAt: null,
  weekLabel: publishedReport.weekLabel,
  publishedAt: new Date(publishedReport.publishedAt),
  publishedById: HEAD_USER_ID,
  // Section rows stay the source of truth for the product seed's content: a
  // stale empty snapshot makes /reports/<id> render 0 products even when the
  // seeded published report has submitted sections.
  publishedSnapshot: provisionalPublishedSnapshot({
    reportId: publishedReport.id,
    periodStart: new Date(publishedReport.periodStart),
    periodEnd: new Date(publishedReport.periodEnd),
    deadline: new Date(publishedReport.deadline),
    publishedAt: new Date(publishedReport.publishedAt),
    publishedById: HEAD_USER_ID,
    publishedByName: "Елена Р.",
  }),
};

export async function seedActiveReport(prisma: PrismaClient): Promise<number> {
  await prisma.report.upsert({
    where: { id: activeReport.id },
    update: ACTIVE_FIELDS,
    create: { id: activeReport.id, ...ACTIVE_FIELDS },
  });
  return 1;
}

export async function seedPublishedReport(prisma: PrismaClient): Promise<number> {
  await prisma.report.upsert({
    where: { id: publishedReport.id },
    update: PUBLISHED_FIELDS,
    create: { id: publishedReport.id, ...PUBLISHED_FIELDS },
  });
  return 1;
}
