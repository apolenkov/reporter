import assert from "node:assert/strict";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type ReportSection } from "@prisma/client";
import pg from "pg";

import { validateE2eRuntimeTarget } from "./running-app-target/runtime-target.js";

interface PrepareHeadClarityResult {
  reportId: string;
  authorId: string;
  authorName: string;
  draftAuthorName: string;
  sectionId: string;
  version: number;
  riskId: string;
}

export const HEAD_CLARITY = {
  activityName: "E2E Head review duty",
  risk: "E2E Head Activity risk",
  detachedRisk: "E2E Head detached Activity risk",
  draftRisk: "E2E Head draft risk",
  comment: "E2E Head risk feedback",
} as const;

async function findOpenReport(prisma: PrismaClient) {
  return prisma.report.findFirstOrThrow({
    where: { periodState: "open", archived: false },
    include: {
      sections: { include: { author: true }, orderBy: { id: "asc" } },
    },
  });
}

async function submitWithActivity(
  prisma: PrismaClient,
  section: Pick<ReportSection, "id" | "authorId">,
  activityId: string,
): Promise<void> {
  await prisma.reportSection.update({
    where: { id: section.id },
    data: { status: "submitted", submittedAt: new Date() },
  });
  await prisma.projectActivityLead.create({
    data: { activityId, leadId: section.authorId },
  });
  await prisma.activityStatus.create({
    data: {
      reportSectionId: section.id,
      activityId,
      status: "yellow",
    },
  });
}

async function moveSectionToActivity(
  prisma: PrismaClient,
  reportSectionId: string,
  activityId: string,
): Promise<void> {
  await prisma.stageStatus.deleteMany({ where: { reportSectionId } });
  await prisma.projectStatus.deleteMany({ where: { reportSectionId } });
  const reparent = {
    where: { reportSectionId },
    data: { projectId: null, activityId, stageNames: [] },
  };
  await prisma.item.updateMany(reparent);
  await prisma.risk.updateMany(reparent);
  await prisma.decision.updateMany({
    where: { reportSectionId },
    data: { productId: null, activityId, stageNames: [] },
  });
}

interface ClarityActivities {
  activity: { id: string };
  detached: { id: string };
}

async function createSubmittedRisks(
  prisma: PrismaClient,
  sectionId: string,
  { activity, detached }: ClarityActivities,
) {
  const risk = await prisma.risk.create({
    data: riskData(sectionId, activity.id, HEAD_CLARITY.risk),
  });
  await prisma.risk.create({
    data: riskData(sectionId, detached.id, HEAD_CLARITY.detachedRisk),
  });
  return risk;
}

async function createDraftRisk(
  prisma: PrismaClient,
  sectionId: string,
  activityId: string,
): Promise<void> {
  await prisma.reportSection.update({
    where: { id: sectionId },
    data: { status: "draft", submittedAt: null },
  });
  await prisma.risk.create({
    data: riskData(sectionId, activityId, HEAD_CLARITY.draftRisk),
  });
}

async function seedHeadClarity(prisma: PrismaClient): Promise<PrepareHeadClarityResult> {
  const report = await findOpenReport(prisma);
  const [productAuthor, activityAuthor, draftAuthor] = report.sections;
  assert(productAuthor && activityAuthor && draftAuthor);
  const activities = await createActivities(prisma);
  for (const section of [productAuthor, activityAuthor]) {
    await submitWithActivity(prisma, section, activities.activity.id);
  }
  await moveSectionToActivity(prisma, activityAuthor.id, activities.activity.id);
  const risk = await createSubmittedRisks(prisma, activityAuthor.id, activities);
  await createDraftRisk(prisma, draftAuthor.id, activities.detached.id);
  return {
    reportId: report.id,
    authorId: activityAuthor.authorId,
    authorName: activityAuthor.author.name,
    draftAuthorName: draftAuthor.author.name,
    sectionId: activityAuthor.id,
    version: activityAuthor.version,
    riskId: risk.id,
  };
}

/** Runs only after the browser harness has reset and seeded its guarded target. */
export async function prepareHeadClarity(): Promise<PrepareHeadClarityResult> {
  const target = validateE2eRuntimeTarget("e2e-head-form-clarity");
  const pool = new pg.Pool({ connectionString: target.e2eDatabaseUrl });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  try {
    return await seedHeadClarity(prisma);
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

async function createActivities(prisma: PrismaClient) {
  const group = await prisma.reportingGroup.findFirstOrThrow();
  const activity = await prisma.projectActivity.create({
    data: {
      name: HEAD_CLARITY.activityName,
      groupId: group.id,
      jiraAccounts: [],
    },
  });
  const detached = await prisma.projectActivity.create({
    data: { name: "E2E detached parent", groupId: group.id, jiraAccounts: [] },
  });
  return { activity, detached };
}

function riskData(reportSectionId: string, activityId: string, risk: string) {
  return {
    reportSectionId,
    activityId,
    risk,
    impact: "Release delayed",
    mitigation: "Escalate",
    severity: "at-risk",
  };
}
