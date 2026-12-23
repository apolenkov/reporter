import assert from "node:assert/strict";

import { PrismaPg } from "@prisma/adapter-pg";
import {
  ItemType,
  ItemWorkflowStatus,
  PeriodState,
  PeriodStatus,
  type Prisma,
  PrismaClient,
  ReportSectionStatus,
  ReportStatus,
  TrafficLightStatus,
  type User,
} from "@prisma/client";
import pg from "pg";

import { DEMO_PRODUCTS } from "../../prisma/seeds/demo/seed-demo.demo-cast.js";
import {
  plusDaysUTC,
  SUBMIT_DAY_OFFSET,
} from "../../prisma/seeds/simple/seed-simple/seed-simple.period.js";
import {
  finalizePublishedSnapshots,
  provisionalPublishedSnapshot,
} from "../../prisma/seeds/support/published-snapshot.js";
import { SEED_STAGES } from "../../prisma/seeds/support/seed-catalog.js";
import { HEAD_USER_ID, LEAD_1_ID } from "../../prisma/seeds/support/seed-identifiers.js";
import { SEED_REPORTS } from "../../prisma/seeds/support/seed-periods/seed-periods.js";
import { ARCHIVED_FILL_FIXTURE } from "./fixture-data.js";
import { validateE2eRuntimeTarget } from "./running-app-target/runtime-target.js";

const SCRIPT_NAME = "e2e-archived-fill-fixture";
const SECTION_ID = "e2e00000-0000-4000-8000-0000000000f1";
const ITEM_ID = "e2e00000-0000-4000-8000-0000000000f2";

interface FixtureCatalog {
  productId: string;
  stageId: string;
  stageName: string;
}

function findFixtureCatalog(): FixtureCatalog {
  const product = DEMO_PRODUCTS.find(({ name }) => name === ARCHIVED_FILL_FIXTURE.productName);
  assert(product, "Minimal seed product is required for the archived Fill fixture");
  const stage = SEED_STAGES.find(({ name }) => name === ARCHIVED_FILL_FIXTURE.stageName);
  assert(stage, "Planning stage is required for the archived Fill fixture");
  return { productId: product.id, stageId: stage.id, stageName: stage.name };
}

function archivedSourceItem({
  productId,
  stageName,
}: FixtureCatalog): Prisma.ItemUncheckedCreateWithoutReportSectionInput {
  return {
    id: ITEM_ID,
    stableId: ARCHIVED_FILL_FIXTURE.sourceStableId,
    projectId: productId,
    type: ItemType.next,
    text: ARCHIVED_FILL_FIXTURE.sourceText,
    tag: "e2e",
    workflowStatus: ItemWorkflowStatus.planned,
    stageNames: [stageName],
  };
}

function archivedSection(
  catalog: FixtureCatalog,
  periodStart: Date,
): Prisma.ReportSectionUncheckedCreateWithoutReportInput {
  const { productId, stageId } = catalog;
  return {
    id: SECTION_ID,
    authorId: LEAD_1_ID,
    status: ReportSectionStatus.submitted,
    submittedAt: plusDaysUTC(periodStart, SUBMIT_DAY_OFFSET),
    late: false,
    projectStatuses: {
      create: { projectId: productId, status: TrafficLightStatus.green },
    },
    stageStatuses: {
      create: { projectId: productId, stageId, status: TrafficLightStatus.green },
    },
    items: { create: archivedSourceItem(catalog) },
  };
}

function archivedDates(period: (typeof SEED_REPORTS)["published"]) {
  return {
    periodStart: new Date(period.periodStart),
    periodEnd: new Date(period.periodEnd),
    deadline: new Date(period.deadline),
    publishedAt: new Date(period.publishedAt),
  };
}

function archivedReport(
  head: Pick<User, "id" | "name">,
  catalog: FixtureCatalog,
): Prisma.ReportUncheckedCreateInput {
  const period = SEED_REPORTS.published;
  const dates = archivedDates(period);
  return {
    id: period.id,
    ...dates,
    weekLabel: period.weekLabel,
    status: ReportStatus.published,
    periodStatus: PeriodStatus.published,
    periodState: PeriodState.archived,
    archived: true,
    autoPublished: false,
    autoArchived: false,
    reopenedAt: null,
    publishedById: head.id,
    publishedSnapshot: provisionalPublishedSnapshot({
      reportId: period.id,
      ...dates,
      publishedById: head.id,
      publishedByName: head.name,
    }),
    sections: { create: archivedSection(catalog, dates.periodStart) },
  };
}

async function createArchivedSource(prisma: PrismaClient): Promise<void> {
  const catalog = findFixtureCatalog();
  const head = await prisma.user.findUniqueOrThrow({
    where: { id: HEAD_USER_ID },
  });
  await prisma.report.create({ data: archivedReport(head, catalog) });
}

async function writeArchivedFixture(prisma: PrismaClient): Promise<void> {
  validateE2eRuntimeTarget(SCRIPT_NAME);
  await createArchivedSource(prisma);
  validateE2eRuntimeTarget(SCRIPT_NAME);
  await finalizePublishedSnapshots(prisma);
}

/** Closes the client and then the pool; a failure of one does not skip the other. */
async function releaseConnections(
  prisma: PrismaClient | undefined,
  pool: pg.Pool,
): Promise<unknown[]> {
  const cleanupErrors: unknown[] = [];
  if (prisma) {
    try {
      await prisma.$disconnect();
    } catch (error) {
      cleanupErrors.push(error);
    }
  }
  try {
    await pool.end();
  } catch (error) {
    cleanupErrors.push(error);
  }
  return cleanupErrors;
}

function throwFixtureFailure(primary: unknown, cleanupErrors: readonly unknown[]): never {
  if (cleanupErrors.length > 0) {
    throw new AggregateError(
      [primary, ...cleanupErrors],
      "Archived Fill fixture failed during cleanup",
      { cause: primary },
    );
  }
  throw primary;
}

export async function applyArchivedFillFixture(): Promise<void> {
  const target = validateE2eRuntimeTarget(SCRIPT_NAME);
  const pool = new pg.Pool({ connectionString: target.e2eDatabaseUrl });
  let prisma: PrismaClient | undefined;
  let primaryFailed = false;
  let primary: unknown;
  try {
    prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
    await writeArchivedFixture(prisma);
  } catch (error) {
    primaryFailed = true;
    primary = error;
  }
  const cleanupErrors = await releaseConnections(prisma, pool);
  if (primaryFailed) throwFixtureFailure(primary, cleanupErrors);
  if (cleanupErrors.length > 0)
    throw new AggregateError(cleanupErrors, "Archived Fill fixture cleanup failed");
}
