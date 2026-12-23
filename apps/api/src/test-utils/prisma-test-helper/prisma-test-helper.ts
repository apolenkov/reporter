import { PrismaPg } from "@prisma/adapter-pg";
import { type Prisma, PrismaClient } from "@prisma/client";
import pg from "pg";

import {
  assertE2eRuntimeDestructiveTarget,
  type DestructiveTargetEnv,
  sameLocalPostgresDatabaseTarget,
} from "../../../../../prisma/guards/destructive-guard.js";
import { requireEnv } from "../../lib/dev-auth-fence/env.js";

const SCRIPT_NAME = "api-integration-test";

const testPrismaState: {
  pool: pg.Pool | null;
  prismaInstance: PrismaClient | null;
  prismaDatabaseUrl: string | null;
  memoizedTableList: string | null;
} = {
  pool: null,
  prismaInstance: null,
  prismaDatabaseUrl: null,
  memoizedTableList: null,
};

export function assertTestDatabaseUrl(
  url: string,
  environment: DestructiveTargetEnv = process.env,
): void {
  assertE2eRuntimeDestructiveTarget(SCRIPT_NAME, url, environment);
  // Both explicit URLs must identify the shared database before cleanup.
  if (!environment.DATABASE_URL) {
    throw new Error(
      "[api-integration-test] DATABASE_URL is required to verify the shared database target before cleanup.",
    );
  }
  if (!sameLocalPostgresDatabaseTarget(SCRIPT_NAME, url, environment.DATABASE_URL)) {
    throw new Error(
      "[api-integration-test] E2E_DATABASE_URL must resolve to the same database target as DATABASE_URL.",
    );
  }
}

// PascalCase tables need quoting (User is reserved). CASCADE truncates any
// FK-linked table omitted from the list — only _prisma_migrations is excluded.
async function discoverTables(prisma: PrismaClient): Promise<string> {
  if (testPrismaState.memoizedTableList !== null) {
    return testPrismaState.memoizedTableList;
  }

  const rows = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename <> '_prisma_migrations'
    ORDER BY tablename
  `;

  if (rows.length === 0) {
    throw new Error(
      "discoverTables: no app tables found in the public schema — did `prisma migrate reset` run?",
    );
  }

  const list = rows.map((r) => `"public"."${r.tablename.replaceAll('"', '""')}"`).join(", ");

  testPrismaState.memoizedTableList = list;
  return list;
}

export function createTestPrisma(): PrismaClient {
  const databaseUrl = requireEnv(process.env, "E2E_DATABASE_URL");
  assertTestDatabaseUrl(databaseUrl);
  if (
    testPrismaState.prismaInstance !== null &&
    (testPrismaState.prismaDatabaseUrl === null ||
      !sameLocalPostgresDatabaseTarget(SCRIPT_NAME, testPrismaState.prismaDatabaseUrl, databaseUrl))
  ) {
    throw new Error(
      "createTestPrisma: the existing client belongs to a different E2E database target",
    );
  }
  if (!testPrismaState.prismaInstance) {
    testPrismaState.pool = new pg.Pool({
      connectionString: databaseUrl,
    });
    const adapter = new PrismaPg(testPrismaState.pool);
    testPrismaState.prismaInstance = new PrismaClient({ adapter });
    testPrismaState.prismaDatabaseUrl = databaseUrl;
  }
  return testPrismaState.prismaInstance;
}

// TRUNCATE ACCESS EXCLUSIVE is safe only with --fileParallelism=false;
// concurrent holders (dev API / Studio on _test) hang beforeEach silently.
export async function cleanDatabase(): Promise<void> {
  const prisma = createTestPrisma();
  const list = await discoverTables(prisma);
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}

export async function disconnectTestPrisma(): Promise<void> {
  const activePrisma = testPrismaState.prismaInstance;
  const activePool = testPrismaState.pool;
  testPrismaState.prismaInstance = null;
  testPrismaState.pool = null;
  testPrismaState.prismaDatabaseUrl = null;
  testPrismaState.memoizedTableList = null;
  try {
    if (activePrisma) await activePrisma.$disconnect();
  } finally {
    if (activePool) await activePool.end();
  }
}

// UUID v4 fixtures: version digit [1-8] pos 13, variant [89ab] pos 17.
export const TEST_IDS = {
  head: "a0000000-0000-4000-a000-000000000099",
  lead: "a0000000-0000-4000-a000-000000000001",
  group: "a0000000-0000-4000-a000-000000000009",
  project: "a0000000-0000-4000-a000-000000000100",
  report: "a0000000-0000-4000-a000-000000000010",
  targetReport: "a0000000-0000-4000-a000-000000000020",
  reminderRule: "a0000000-0000-4000-a000-000000000600",
  pdfJob1: "a0000000-0000-4000-a000-000000000400",
  pdfJob2: "a0000000-0000-4000-a000-000000000401",
  carryExec: "a0000000-0000-4000-a000-000000000500",
  carryRecord: "a0000000-0000-4000-a000-000000000501",
  carryTargetItem: "a0000000-0000-4000-a000-000000000502",
  newProject: "a0000000-0000-4000-a000-000000000300",
  reminderExec1: "a0000000-0000-4000-a000-000000000610",
  reminderExec2: "a0000000-0000-4000-a000-000000000611",
} as const;

export interface ReportSeed {
  readonly periodStart: string;
  readonly archived?: boolean;
}

interface SnapshotSectionOwner {
  readonly reportSectionId: string;
  readonly authorId: string;
  readonly authorName: string;
  readonly groupId: string;
  readonly groupName: string;
}

interface PublishedSnapshotFixtureInput {
  readonly reportId: string;
  readonly periodStart: Date | string;
  readonly periodEnd: Date | string;
  readonly deadline?: Date | string | null;
  readonly publishedAt: Date | string;
  readonly publishedById?: string | null;
  readonly publishedByName?: string | null;
  readonly sectionOwners?: readonly SnapshotSectionOwner[];
}

const toIsoString = (value: Date | string): string =>
  value instanceof Date ? value.toISOString() : new Date(value).toISOString();

function snapshotSection(owner: SnapshotSectionOwner, reportId: string): Prisma.InputJsonObject {
  return {
    reportSectionId: owner.reportSectionId,
    reportId,
    authorId: owner.authorId,
    authorName: owner.authorName,
    authorRole: "lead",
    version: 1,
    status: "submitted",
    submittedAt: null,
    late: false,
    projects: [],
    referencedProjects: [],
    items: [],
    risks: [],
    decisions: [],
    activities: [],
    reviews: [],
    groupId: owner.groupId,
    groupName: owner.groupName,
  };
}

/** Minimal immutable snapshot for integration fixtures that do not test content. */
export function publishedSnapshotFixture(
  input: PublishedSnapshotFixtureInput,
): Prisma.InputJsonValue {
  return {
    reportId: input.reportId,
    periodStart: toIsoString(input.periodStart),
    periodEnd: toIsoString(input.periodEnd),
    deadline: input.deadline == null ? null : toIsoString(input.deadline),
    status: "published",
    publishedAt: toIsoString(input.publishedAt),
    publishedById: input.publishedById ?? null,
    publishedByName: input.publishedByName ?? null,
    portfolioOverview: {
      status: "green",
      totals: { green: 0, yellow: 0, red: 0 },
    },
    sections: (input.sectionOwners ?? []).map((owner) => snapshotSection(owner, input.reportId)),
  };
}

async function seedUsers(prisma: PrismaClient, reportingGroupId: string) {
  const head = await prisma.user.create({
    data: {
      id: TEST_IDS.head,
      email: "head@test.local",
      name: "Test Head",
      lastName: "Test",
      firstName: "Head",
      role: "head",
      samlId: "head-test",
      reportingGroupId,
    },
  });

  const lead = await prisma.user.create({
    data: {
      id: TEST_IDS.lead,
      email: "lead1@test.local",
      name: "Test Lead 1",
      lastName: "Test",
      firstName: "Lead",
      role: "lead",
      samlId: "lead-test-1",
      reportingGroupId,
    },
  });

  return { head, lead };
}

export interface SeedTestData {
  head: Prisma.UserGetPayload<object>;
  lead: Prisma.UserGetPayload<object>;
  project: Prisma.ProjectGetPayload<object>;
  report: Prisma.ReportGetPayload<object>;
  section: Prisma.ReportSectionGetPayload<object>;
}

/** Restores the settings row that the init migration creates and `cleanDatabase` removes. */
export async function seedAppSettings(prisma: PrismaClient): Promise<void> {
  await prisma.appSettings.upsert({
    where: { id: "singleton" },
    update: {},
    create: {
      id: "singleton",
      gracePeriodHours: 0,
      allowLateSubmissions: true,
    },
  });
}

function seedTestGroup(prisma: PrismaClient) {
  return prisma.reportingGroup.create({
    data: {
      id: TEST_IDS.group,
      name: "Test Group",
      description: "Test reporting group",
    },
  });
}

async function seedOwnedProject(prisma: PrismaClient, groupId: string, leadId: string) {
  const project = await prisma.project.create({
    data: {
      id: TEST_IDS.project,
      name: "Test Project 1",
      leadId,
    },
  });

  // Product ownership is an explicit invariant: every fixture project must
  // have exactly one GroupProduct edge, independently of the lead's group.
  await prisma.groupProduct.create({
    data: {
      groupId,
      productId: project.id,
    },
  });

  return project;
}

async function seedDraftReport(prisma: PrismaClient, authorId: string) {
  const report = await prisma.report.create({
    data: {
      id: TEST_IDS.report,
      periodStart: new Date("2026-04-07"),
      periodEnd: new Date("2026-04-13"),
      deadline: new Date("2026-04-11"),
      status: "draft",
    },
  });

  const section = await prisma.reportSection.create({
    data: {
      reportId: report.id,
      authorId,
      status: "draft",
    },
  });

  return { report, section };
}

export async function seedTestData(prisma: PrismaClient): Promise<SeedTestData> {
  await seedAppSettings(prisma);
  const group = await seedTestGroup(prisma);
  const { head, lead } = await seedUsers(prisma, group.id);
  const project = await seedOwnedProject(prisma, group.id, lead.id);
  const { report, section } = await seedDraftReport(prisma, lead.id);

  return { head, lead, project, report, section };
}
