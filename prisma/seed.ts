import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import pg from "pg";

import { assertE2eRuntimeDestructive } from "./guards/destructive-guard.js";
import { requireEnv } from "./guards/require-env.js";
import { seedAiPromptBaseline, seedAiProviderControl } from "./seed-ai-prompts.js";
import { seedActiveSections } from "./seeds/advanced/seed-advanced.active-sections.js";
import { seedAdminExamples } from "./seeds/advanced/seed-advanced.admin-examples.js";
import { seedCrossAuthorOverlay } from "./seeds/advanced/seed-advanced.cross-author.js";
import { seedDecisions } from "./seeds/advanced/seed-advanced.decisions.js";
import { seedHistoryPeriods } from "./seeds/advanced/seed-advanced.history.js";
import { seedPublishedSections } from "./seeds/advanced/seed-advanced/seed-advanced.published-sections.js";
import { seedReminders } from "./seeds/advanced/seed-advanced/seed-advanced.reminders.js";
import {
  seedActiveReport,
  seedPublishedReport,
} from "./seeds/advanced/seed-advanced/seed-advanced.reports.js";
import { seedRisks } from "./seeds/advanced/seed-advanced/seed-advanced.risks.js";
import { seedSingletons } from "./seeds/advanced/seed-advanced/seed-advanced.settings.js";
import { seedStageAssignments } from "./seeds/advanced/seed-advanced/seed-advanced.stage-assignments.js";
import type { StageOwnership } from "./seeds/advanced/seed-advanced-2/seed-advanced.stage-names.js";
import {
  logSeedSummary,
  NO_SECTION_COUNTS,
  sumSectionCounts,
} from "./seeds/advanced/seed-advanced-2/seed-advanced.summary.js";
import { seedUxFixtures } from "./seeds/advanced/seed-advanced-2/seed-advanced.ux-fixtures.js";
import { finalizePublishedSnapshots } from "./seeds/support/published-snapshot.js";
import { assertAssistantReadiness } from "./seeds/support/seed-assistant-readiness.js";
import { SEED_REPORTS } from "./seeds/support/seed-constants.js";
import { assertSeedCoverage } from "./seeds/support/seed-coverage-check.js";
import { seedOrganizationBaseline } from "./seeds/support/seed-org.js";

const DATABASE_URL = requireEnv("DATABASE_URL");

type SeedSummary = Parameters<typeof logSeedSummary>[0];

async function seedCurrentPeriod(prisma: PrismaClient, ownership: StageOwnership) {
  const activeReports = await seedActiveReport(prisma);
  const publishedReports = await seedPublishedReport(prisma);

  const active = await seedActiveSections(prisma, ownership);
  const risks = await seedRisks(prisma, ownership);
  await seedCrossAuthorOverlay(prisma, ownership);
  const decisions = await seedDecisions(prisma, ownership);
  return { reports: activeReports + publishedReports, active, risks, decisions };
}

async function seedPastPeriods(prisma: PrismaClient, ownership: StageOwnership) {
  const published = await seedPublishedSections(prisma, ownership);
  const history = await seedHistoryPeriods(prisma, ownership);
  const uxFixtures = await seedUxFixtures(prisma);
  await finalizePublishedSnapshots(prisma);
  return { published, history, uxFixtures };
}

async function seedWorkspaceSettings(prisma: PrismaClient) {
  const adminExamples = await seedAdminExamples(prisma);
  const reminders = await seedReminders(prisma);
  await seedSingletons(prisma);
  await seedAiProviderControl(prisma);
  await seedAiPromptBaseline(prisma);
  return { adminExamples, reminders };
}

// The advanced dataset: the full demo department across five weekly periods.
// Every section below is idempotent, so a re-run over a seeded database
// restores it rather than duplicating rows.
async function seedDataset(prisma: PrismaClient): Promise<SeedSummary> {
  const organization = await seedOrganizationBaseline(prisma);
  const { ownership, count: stageAssignments } = await seedStageAssignments(prisma);
  const current = await seedCurrentPeriod(prisma, ownership);
  const past = await seedPastPeriods(prisma, ownership);
  const { adminExamples, reminders } = await seedWorkspaceSettings(prisma);

  await assertSeedCoverage(prisma, "seed", SEED_REPORTS.active.id);
  assertAssistantReadiness("full");

  return {
    ...organization,
    stageAssignments,
    reports: current.reports + past.history.reports + past.uxFixtures.reports,
    sections: sumSectionCounts([
      current.active,
      past.published,
      past.history.sections,
      { ...NO_SECTION_COUNTS, sections: past.uxFixtures.sections },
    ]),
    risks: current.risks,
    decisions: current.decisions,
    reminderPolicies: reminders.policies,
    reminderRules: reminders.rules,
    ...adminExamples,
  };
}

// A failed disconnect must not leave the pool open, so both errors are collected.
async function closeSeedConnections(
  pool: pg.Pool,
  prisma: PrismaClient | undefined,
): Promise<unknown[]> {
  const errors: unknown[] = [];
  if (prisma) {
    try {
      await prisma.$disconnect();
    } catch (error) {
      errors.push(error);
    }
  }
  try {
    await pool.end();
  } catch (error) {
    errors.push(error);
  }
  return errors;
}

// The failure is boxed because a seed step may throw `undefined`.
function throwSeedFailures(
  failure: { readonly error: unknown } | undefined,
  cleanupErrors: unknown[],
): void {
  if (failure) {
    if (cleanupErrors.length > 0) {
      throw new AggregateError([failure.error, ...cleanupErrors], "seed failed during cleanup", {
        cause: failure.error,
      });
    }
    throw failure.error;
  }
  if (cleanupErrors.length > 0) throw new AggregateError(cleanupErrors, "seed cleanup failed");
}

async function main(): Promise<void> {
  assertE2eRuntimeDestructive("seed");
  const pool = new pg.Pool({ connectionString: DATABASE_URL });
  let prisma: PrismaClient | undefined;
  let failure: { readonly error: unknown } | undefined;
  let summary: SeedSummary | undefined;
  try {
    prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
    summary = await seedDataset(prisma);
  } catch (error) {
    failure = { error };
  }
  const cleanupErrors = await closeSeedConnections(pool, prisma);
  throwSeedFailures(failure, cleanupErrors);
  if (summary) logSeedSummary(summary);
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
