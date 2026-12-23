// Base seed writer for the current product dataset.
// The `seed-simple.*` phase modules run in the order below; that order is
// FK-safe and must not be parallelised.

import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import pg from "pg";

import { assertE2eRuntimeDestructive } from "../../../guards/destructive-guard.js";
import { requireEnv } from "../../../guards/require-env.js";
import { finalizePublishedSnapshots } from "../../support/published-snapshot.js";
import { assertAssistantReadiness } from "../../support/seed-assistant-readiness.js";
import { assertSeedCoverage } from "../../support/seed-coverage-check.js";
import { wipeSeedData } from "../../support/seed-periods/wipe-seed-data.js";
import {
  seedActionLog,
  seedGroupLeaderAndViewer,
  seedReminderPolicies,
  seedReopenRequest,
} from "../seed-simple.access-and-policies.js";
import { seedProjectActivities } from "../seed-simple.activities.js";
import {
  seedActivityOnlyLead,
  seedActivityParentedRecords,
} from "../seed-simple.activity-records.js";
import { seedCrossAuthorOverlay } from "../seed-simple.cross-author-overlay.js";
import { seedArchivedHistory, seedPublishedWeekSections } from "../seed-simple.history.js";
import { REPORT_ACTIVE } from "../seed-simple.ids.js";
import {
  seedOrganizationSettings,
  seedReportingGroups,
} from "../seed-simple/seed-simple.organization.js";
import { seedProducts } from "../seed-simple/seed-simple.products.js";
import { seedReports } from "../seed-simple/seed-simple.reports.js";
import { seedActiveSections } from "../seed-simple/seed-simple.sections.js";
import { seedStageAssignments, seedStages } from "../seed-simple/seed-simple.stages.js";
import { logSeedSummary } from "../seed-simple/seed-simple.summary.js";
import { seedUsers } from "./seed-simple.users.js";

const DATABASE_URL = requireEnv("DATABASE_URL");

async function writeSeedDataset(prisma: PrismaClient): Promise<void> {
  console.log("[seed-simple] Wiping existing data...");
  await wipeSeedData(prisma);
  await seedReportingGroups(prisma);
  await seedOrganizationSettings(prisma);
  await seedUsers(prisma);
  await seedProducts(prisma);
  await seedStages(prisma);
  await seedStageAssignments(prisma);
  await seedReports(prisma);
  await seedActiveSections(prisma);
  await seedCrossAuthorOverlay(prisma);
  await seedProjectActivities(prisma);
  await seedActivityParentedRecords(prisma);
  await seedActivityOnlyLead(prisma);
  await seedPublishedWeekSections(prisma);
  await seedArchivedHistory(prisma);
  await finalizePublishedSnapshots(prisma);
  await seedGroupLeaderAndViewer(prisma);
  await seedReopenRequest(prisma);
  await seedActionLog(prisma);
  await seedReminderPolicies(prisma);
}

async function verifySeedDataset(prisma: PrismaClient): Promise<void> {
  await assertSeedCoverage(prisma, "seed-simple", REPORT_ACTIVE);
  assertAssistantReadiness("demo");
  await logSeedSummary(prisma);
}

interface SeedAttempt {
  prisma: PrismaClient | null;
  failed: boolean;
  error: unknown;
}

// The client and the failure are captured, not thrown, so that cleanup always runs.
async function attemptSeed(pool: pg.Pool): Promise<SeedAttempt> {
  const attempt: SeedAttempt = { prisma: null, failed: false, error: undefined };
  try {
    const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
    attempt.prisma = prisma;
    await writeSeedDataset(prisma);
    await verifySeedDataset(prisma);
  } catch (error) {
    attempt.failed = true;
    attempt.error = error;
  }
  return attempt;
}

async function closeConnections(prisma: PrismaClient | null, pool: pg.Pool): Promise<unknown[]> {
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

function throwSeedFailures(
  { failed, error }: SeedAttempt,
  cleanupErrors: readonly unknown[],
): void {
  if (failed) {
    if (cleanupErrors.length > 0) {
      throw new AggregateError([error, ...cleanupErrors], "seed-simple failed during cleanup", {
        cause: error,
      });
    }
    throw error;
  }
  if (cleanupErrors.length > 0)
    throw new AggregateError(cleanupErrors, "seed-simple cleanup failed");
}

async function main(): Promise<void> {
  assertE2eRuntimeDestructive("seed-simple");
  const pool = new pg.Pool({ connectionString: DATABASE_URL });
  const attempt = await attemptSeed(pool);
  const cleanupErrors = await closeConnections(attempt.prisma, pool);
  throwSeedFailures(attempt, cleanupErrors);
}

void main().catch((error: unknown) => {
  console.error("[seed-simple] Failed:", error);
  process.exit(1);
});
