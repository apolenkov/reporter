import type { Prisma, PrismaClient } from "@prisma/client";
import type { DefaultArgs } from "@prisma/client/runtime/client";
import {
  type AuthorReportSectionReadModel,
  DAYS_PER_WEEK,
  type DraftSavePayload,
  MS_PER_DAY,
  type ResolvePlanInput,
} from "@weeklyreport/shared";

import { expectDefined } from "../../../../test-utils/expect-defined.js";
import type { SeedTestData } from "../../../../test-utils/prisma-test-helper/prisma-test-helper.js";
import { buildTransition } from "../../../period/index.js";
import {
  buildAssembledReportFromPrismaRow,
  reportFullIncludeForSnapshot,
  toPublishedSnapshotJson,
} from "../../index.js";

interface SeededPriorPlan {
  report: Prisma.ReportGetPayload<object>;
  section: Prisma.ReportSectionGetPayload<object>;
  item: Prisma.ItemGetPayload<object>;
  snapshot: Prisma.InputJsonValue;
}

interface PreparedOutcomeSource {
  item: Prisma.ItemGetPayload<object>;
  source: ResolvePlanInput["source"];
  prior: SeededPriorPlan | null;
}

interface OutcomePeriodFixture {
  report: Prisma.ReportGetPayload<object>;
  section: Prisma.ReportSectionGetPayload<object>;
}

export const OUTCOME_STAGE = {
  id: "a1000000-0000-4000-a000-000000000001",
  name: "Item outcome fixture",
} as const;

export async function assignOutcomeStage(
  prisma: PrismaClient,
  testData: SeedTestData,
): Promise<void> {
  await prisma.stage.create({
    data: { id: OUTCOME_STAGE.id, name: OUTCOME_STAGE.name, sortOrder: 3 },
  });
  await prisma.stageAssignment.create({
    data: {
      userId: testData.lead.id,
      stageId: OUTCOME_STAGE.id,
      projectId: testData.project.id,
    },
  });
}

interface OutcomeItemSeed {
  readonly sectionId: string;
  readonly projectId: string;
  readonly stableId?: string;
  readonly type?: "current" | "next";
  readonly workflowStatus?: "planned" | "in_progress" | "paused" | "postponed" | "done";
  readonly text?: string;
}

export function seedOutcomeItem(
  prisma: PrismaClient,
  input: OutcomeItemSeed,
): Prisma.Prisma__ItemClient<
  Prisma.ItemGetPayload<object>,
  never,
  DefaultArgs,
  Prisma.PrismaClientOptions
> {
  const type = input.type ?? "current";
  return prisma.item.create({
    data: {
      reportSectionId: input.sectionId,
      projectId: input.projectId,
      ...(input.stableId === undefined ? {} : { stableId: input.stableId }),
      type,
      text: input.text ?? "Outcome source",
      tag: "delivery",
      workflowStatus: input.workflowStatus ?? (type === "next" ? "planned" : "in_progress"),
      carriedOver: false,
      priorityRank: 1,
      stageNames: [OUTCOME_STAGE.name],
    },
  });
}

interface PublishedSectionTarget {
  readonly reportId: string;
  readonly sectionId: string;
  readonly authorId: string;
  readonly groupId: string;
}

interface Publication {
  readonly publishedAt: Date;
  readonly snapshot: Prisma.InputJsonValue;
}

async function buildSnapshotAsPublished(
  prisma: PrismaClient,
  reportId: string,
  publishedAt: Date,
): Promise<Prisma.InputJsonValue> {
  const candidate = await prisma.report.findUniqueOrThrow({
    where: { id: reportId },
    include: reportFullIncludeForSnapshot,
  });
  return toPublishedSnapshotJson(
    buildAssembledReportFromPrismaRow({
      ...candidate,
      status: "published",
      publishedAt,
    }),
  );
}

async function storePublishedReport(
  prisma: PrismaClient,
  target: PublishedSectionTarget,
  { publishedAt, snapshot }: Publication,
): Promise<void> {
  await prisma.$transaction([
    prisma.report.update({
      where: { id: target.reportId },
      data: {
        ...buildTransition("autoPublish", { now: publishedAt }),
        publishedSnapshot: snapshot,
      },
    }),
    prisma.publishedSectionScope.create({
      data: {
        reportId: target.reportId,
        reportSectionId: target.sectionId,
        authorId: target.authorId,
        groupId: target.groupId,
      },
    }),
  ]);
}

export async function publishReportFixture(
  prisma: PrismaClient,
  input: PublishedSectionTarget,
): Promise<Prisma.InputJsonValue> {
  const publishedAt = new Date("2026-12-31T18:00:00.000Z");
  await prisma.reportSection.update({
    where: { id: input.sectionId },
    data: { status: "submitted", submittedAt: publishedAt },
  });
  const snapshot = await buildSnapshotAsPublished(prisma, input.reportId, publishedAt);
  await storePublishedReport(prisma, input, { publishedAt, snapshot });
  return snapshot;
}

async function createPeriodSection(
  prisma: PrismaClient,
  authorId: string,
  period: Prisma.ReportCreateInput,
): Promise<OutcomePeriodFixture> {
  const report = await prisma.report.create({ data: period });
  const section = await prisma.reportSection.create({
    data: { reportId: report.id, authorId },
  });
  return { report, section };
}

export async function seedPriorPlan(
  prisma: PrismaClient,
  testData: SeedTestData,
): Promise<SeededPriorPlan> {
  const { report, section } = await createPeriodSection(prisma, testData.lead.id, {
    periodStart: new Date("2026-03-31T00:00:00.000Z"),
    periodEnd: new Date("2026-04-06T00:00:00.000Z"),
    deadline: new Date("2026-04-05T18:00:00.000Z"),
  });
  const item = await seedOutcomeItem(prisma, {
    sectionId: section.id,
    projectId: testData.project.id,
    type: "next",
    workflowStatus: "planned",
    text: "Published prior promise",
  });
  const snapshot = await publishReportFixture(prisma, {
    reportId: report.id,
    sectionId: section.id,
    authorId: testData.lead.id,
    groupId: expectDefined(testData.lead.reportingGroupId),
  });
  await prisma.item.update({
    where: { id: item.id },
    data: { text: "Drifted live row", workflowStatus: "postponed" },
  });
  return { report, section, item, snapshot };
}

export async function prepareOutcomeSource(
  prisma: PrismaClient,
  testData: SeedTestData,
  kind: "current" | "prior",
): Promise<PreparedOutcomeSource> {
  if (kind === "current") {
    const item = await seedOutcomeItem(prisma, {
      sectionId: testData.section.id,
      projectId: testData.project.id,
    });
    return {
      item,
      source: { kind, recordId: item.id } as const,
      prior: null,
    };
  }
  const prior = await seedPriorPlan(prisma, testData);
  return {
    item: prior.item,
    source: {
      kind,
      reportId: prior.report.id,
      recordId: prior.item.id,
    } as const,
    prior,
  };
}

/** Fixture weeks: the first outcome period starts 2026-04-07 UTC; month 3 is April. */
const FIXTURE_WEEK_START = { year: 2026, month: 3, day: 7 } as const;
/** A report period covers a full week: its end sits the last day after the start. */
const PERIOD_END_DAY_OFFSET = DAYS_PER_WEEK - 1;

export async function createOutcomePeriod(
  prisma: PrismaClient,
  testData: SeedTestData,
  weekOffset: number,
): Promise<OutcomePeriodFixture> {
  const { year, month, day } = FIXTURE_WEEK_START;
  const periodStart = new Date(Date.UTC(year, month, day + weekOffset * DAYS_PER_WEEK, 0, 0, 0));
  const periodEnd = new Date(periodStart.getTime() + PERIOD_END_DAY_OFFSET * MS_PER_DAY);
  return createPeriodSection(prisma, testData.lead.id, { periodStart, periodEnd });
}

interface OutcomeAnswer extends Partial<ResolvePlanInput> {
  readonly outcome: ResolvePlanInput["outcome"];
}

export function outcomeCommand(
  sectionId: string,
  source: ResolvePlanInput["source"],
  { outcome, ...overrides }: OutcomeAnswer,
): ResolvePlanInput {
  return {
    reportSectionId: sectionId,
    version: 1,
    commandId: crypto.randomUUID(),
    source,
    outcome,
    ...(outcome === "plan_next" && source.kind === "current"
      ? { text: "Verify the next-period metrics" }
      : {}),
    ...(outcome === "wont_do" ? { reason: "The dependency was retired." } : {}),
    ...overrides,
  };
}

function unchangedDraftItem(
  item: AuthorReportSectionReadModel["items"][number],
): DraftSavePayload["items"][number] {
  return {
    id: item.id,
    stableId: item.stableId,
    projectId: item.projectId,
    activityId: item.activityId,
    type: item.type,
    text: item.text,
    tag: item.tag,
    workflowStatus: item.workflowStatus,
    carriedOver: item.carriedOver,
    priorityRank: item.priorityRank,
    pausedReason: item.pausedReason,
    nextStepText: item.nextStepText,
    stageNames: item.stageNames,
  };
}

export function unchangedDraftPayload(section: AuthorReportSectionReadModel): DraftSavePayload {
  return {
    reportSectionId: section.reportSectionId,
    version: section.version,
    status: "draft",
    projectStatuses: section.projects.map((project) => ({
      projectId: project.projectId,
      status: project.trafficLight ?? undefined,
    })),
    stageStatuses: section.projects.flatMap((project) =>
      project.ownedStages.map((stage) => ({
        projectId: project.projectId,
        stageId: stage.stageId,
        status: stage.status,
      })),
    ),
    activityStatuses: section.activities.map((activity) => ({
      activityId: activity.activityId,
      status: activity.status,
      note: activity.note,
    })),
    items: section.items.map(unchangedDraftItem),
    risks: [],
    decisions: [],
  };
}
