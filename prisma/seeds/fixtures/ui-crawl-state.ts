import "dotenv/config";

import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";

import { PrismaPg } from "@prisma/adapter-pg";
import { type Prisma, PrismaClient, type ReminderPolicy, type ReportSection } from "@prisma/client";
import {
  buildAssembledReportFromPrismaRow,
  parsePublishedSnapshot,
  reportFullIncludeForSnapshot,
  toPublishedSnapshotJson,
  toSectionRecordOmissions,
} from "@weeklyreport/report-persistence";
import { buildPublishedProjections, REOPEN_AUTO_CLOSE_NOTES } from "@weeklyreport/shared";
import pg from "pg";

import { buildTransition } from "../../../apps/api/src/modules/period/domain/period-transition.js";
import {
  lockAllReminderPolicies,
  pauseReminderRulesForReport,
  synchronizeReminderRulesForReport,
} from "../../../apps/api/src/modules/reminders/reminder-rule-reconcile.prisma.js";
import { applyRevokeTransition } from "../../../apps/api/src/modules/report-sections/application/report-sections-2/revoke-transition.js";
import {
  CRAWL_AUTHOR_ID,
  CRAWL_REPORT_ID,
  type CrawlState,
  type CrawlStateManifest,
  parseCrawlState,
  readStateManifest,
} from "../../../scripts/ui-crawl/states/states.ts";
import {
  assertE2eRuntimeDestructive,
  type E2eRuntimeDatabaseIdentity,
  parseE2eRuntimeDatabaseTarget,
} from "../../guards/destructive-guard.js";
import { isEntrypoint } from "../../guards/entrypoint.js";
import { requireEnv } from "../../guards/require-env.js";
import { runSeedProfile } from "../profiles/seed-profile-runner.js";
import { provisionalPublishedSnapshot } from "../support/published-snapshot.js";
import { ACTIVE_REPORT_ID, HEAD_USER_ID, LEAD_1_ID } from "../support/seed-constants.js";
import { observeState } from "./ui-crawl-state.observe.js";

const RETURN_COMMENT = "UI crawl fixture: clarify the delivery date and resubmit.";
const REVIEW_ID = "a0000000-0000-4000-8000-00000000c701";
const SCRIPT_NAME = "ui-crawl-state";

type PublishedProjections = ReturnType<typeof buildPublishedProjections>;

async function replacePublishedProjections(
  tx: Prisma.TransactionClient,
  projections: PublishedProjections,
): Promise<void> {
  await tx.publishedSearchDocument.deleteMany({
    where: { reportId: ACTIVE_REPORT_ID },
  });
  await tx.publishedSectionScope.deleteMany({
    where: { reportId: ACTIVE_REPORT_ID },
  });
  if (projections.sectionScopes.length > 0) {
    await tx.publishedSectionScope.createMany({
      data: [...projections.sectionScopes],
    });
  }
  if (projections.searchDocuments.length > 0) {
    await tx.publishedSearchDocument.createMany({
      data: [...projections.searchDocuments],
    });
  }
}

async function freezeSnapshot(tx: Prisma.TransactionClient): Promise<void> {
  // Same assembly and frozen projection boundary as the canonical seed.
  const row = await tx.report.findUniqueOrThrow({
    where: { id: ACTIVE_REPORT_ID },
    include: reportFullIncludeForSnapshot,
  });
  const snapshot = buildAssembledReportFromPrismaRow(row);
  const snapshotJson = toPublishedSnapshotJson(snapshot, toSectionRecordOmissions(row));
  const parsed = parsePublishedSnapshot(snapshotJson);
  assert(parsed !== null, "Publication assembly must produce a valid snapshot");
  const projections = buildPublishedProjections(parsed);
  await tx.report.update({
    where: { id: ACTIVE_REPORT_ID },
    data: { publishedSnapshot: snapshotJson },
  });
  await replacePublishedProjections(tx, projections);
}

async function publishFixture(tx: Prisma.TransactionClient, now: Date): Promise<void> {
  const report = await tx.report.findUniqueOrThrow({
    where: { id: ACTIVE_REPORT_ID },
  });
  const head = await tx.user.findUniqueOrThrow({ where: { id: HEAD_USER_ID } });
  assert(report.deadline !== null, "The full fixture report must have a deadline");
  await tx.report.update({
    where: { id: ACTIVE_REPORT_ID },
    data: {
      ...buildTransition("publish", { now, userId: HEAD_USER_ID }),
      publishedSnapshot: provisionalPublishedSnapshot({
        reportId: report.id,
        periodStart: report.periodStart,
        periodEnd: report.periodEnd,
        deadline: report.deadline,
        publishedAt: now,
        publishedById: head.id,
        publishedByName: head.name,
      }),
    },
  });
  await pauseReminderRulesForReport(tx, ACTIVE_REPORT_ID);
  await freezeSnapshot(tx);
}

async function reopenAsDraft(tx: Prisma.TransactionClient, sectionId: string): Promise<void> {
  await tx.reportSection.update({
    where: { id: sectionId },
    data: {
      status: "draft",
      submittedAt: null,
      revokedAt: null,
      revokedBy: null,
    },
  });
}

async function returnForChanges(
  tx: Prisma.TransactionClient,
  section: Pick<ReportSection, "id" | "version">,
): Promise<void> {
  await tx.sectionReview.create({
    data: {
      id: REVIEW_ID,
      reportSectionId: section.id,
      reviewerId: HEAD_USER_ID,
      judgedVersion: section.version,
      verdict: "changes_requested",
      comment: RETURN_COMMENT,
    },
  });
  assert.equal(
    await applyRevokeTransition(tx, section.id, {
      revokedBy: HEAD_USER_ID,
      scope: { reportId: ACTIVE_REPORT_ID, authorId: LEAD_1_ID },
      expectedVersion: section.version,
    }),
    1,
  );
}

async function prepareSection(tx: Prisma.TransactionClient, state: CrawlState): Promise<void> {
  const section = await tx.reportSection.findUniqueOrThrow({
    where: {
      reportId_authorId: { reportId: ACTIVE_REPORT_ID, authorId: LEAD_1_ID },
    },
  });
  assert.equal(section.status, "submitted", "Full seed must start with the primary Lead submitted");
  if (state === "draft" || state === "closed") {
    await reopenAsDraft(tx, section.id);
  }
  if (state === "returned") {
    await returnForChanges(tx, section);
  }
}

async function archiveFixture(tx: Prisma.TransactionClient): Promise<void> {
  await tx.report.update({
    where: { id: ACTIVE_REPORT_ID },
    data: buildTransition("archive", {}),
  });
  await pauseReminderRulesForReport(tx, ACTIVE_REPORT_ID);
}

interface ReopenContext {
  readonly policies: readonly ReminderPolicy[];
  readonly now: Date;
}

async function reopenFixture(
  tx: Prisma.TransactionClient,
  { policies, now }: ReopenContext,
): Promise<void> {
  await tx.report.update({
    where: { id: ACTIVE_REPORT_ID },
    data: buildTransition("reopen", { now }),
  });
  await tx.reportSection.updateMany({
    where: { reportId: ACTIVE_REPORT_ID, status: "submitted" },
    data: { status: "draft", submittedAt: null },
  });
  await tx.reopenRequest.updateMany({
    where: {
      status: "pending",
      reportSection: { reportId: ACTIVE_REPORT_ID },
    },
    data: {
      status: "rejected",
      reviewedAt: now,
      reviewNote: REOPEN_AUTO_CLOSE_NOTES.periodReopened,
    },
  });
  await synchronizeReminderRulesForReport(tx, policies, { reportId: ACTIVE_REPORT_ID, now });
}

async function applyState(tx: Prisma.TransactionClient, state: CrawlState): Promise<void> {
  const policies = await lockAllReminderPolicies(tx);
  const now = new Date();
  await prepareSection(tx, state);
  if (state === "published" || state === "archived" || state === "reopened") {
    await publishFixture(tx, now);
  }
  if (state === "archived" || state === "closed") {
    await archiveFixture(tx);
  }
  if (state === "reopened") {
    await reopenFixture(tx, { policies, now });
  }
}

async function prepareState(prisma: PrismaClient, state: CrawlState): Promise<void> {
  assertE2eRuntimeDestructive(SCRIPT_NAME);
  await prisma.$transaction((tx) => applyState(tx, state));
}

interface CrawlRequest {
  readonly state: CrawlState;
  readonly manifestPath: string;
}

function parseCrawlRequest(): CrawlRequest {
  const { values, positionals } = parseArgs({
    options: { manifest: { type: "string" } },
    allowPositionals: true,
  });
  assert.equal(positionals.length, 1, "Usage: ui-crawl-state.ts <state> --manifest <path>");
  const state = parseCrawlState(positionals[0]);
  assert(values.manifest, "--manifest is required before any fixture write");
  return { state, manifestPath: values.manifest };
}

interface CrawlDatabase {
  readonly target: E2eRuntimeDatabaseIdentity;
  readonly targetUrl: string;
}

function resolveCrawlDatabase(databaseUrl: string): CrawlDatabase {
  const target = parseE2eRuntimeDatabaseTarget(SCRIPT_NAME, databaseUrl);
  assert.match(
    target.database,
    /^weeklyreport_e2e(?:_lane_[ab]_test)?$/u,
    "Unprovisioned lanes are not authorized",
  );
  assert(
    ["127.0.0.1", "localhost", "[::1]"].includes(target.host),
    "The crawler manifest supports only canonical loopback hosts",
  );
  const targetUrl = `postgresql://***@${target.host}:${target.port}/${target.database}`;
  return { target, targetUrl };
}

async function buildManifest(
  prisma: PrismaClient,
  state: CrawlState,
  { target, targetUrl }: CrawlDatabase,
): Promise<CrawlStateManifest> {
  return readStateManifest(
    {
      version: 1,
      state,
      seedProfile: "full",
      target,
      targetUrl,
      reportId: ACTIVE_REPORT_ID,
      authorId: LEAD_1_ID,
      preparedAt: new Date().toISOString(),
      ...(await observeState(prisma)),
      specs: [
        "period-dual-state",
        "published-portfolio-snapshot",
        "reopen-requests",
        "demo-seed-datasets",
      ],
    },
    state,
  );
}

async function main(): Promise<void> {
  const { state, manifestPath } = parseCrawlRequest();
  assert.equal(ACTIVE_REPORT_ID, CRAWL_REPORT_ID);
  assert.equal(LEAD_1_ID, CRAWL_AUTHOR_ID);
  assertE2eRuntimeDestructive(SCRIPT_NAME);
  const databaseUrl = requireEnv("DATABASE_URL");
  const database = resolveCrawlDatabase(databaseUrl);
  console.log(`[${SCRIPT_NAME}] Target: ${database.targetUrl}; state: ${state}`);
  runSeedProfile("full");
  assertE2eRuntimeDestructive(SCRIPT_NAME);
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  try {
    await prepareState(prisma, state);
    const manifest = await buildManifest(prisma, state, database);
    mkdirSync(dirname(manifestPath), { recursive: true });
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    console.log(`[${SCRIPT_NAME}] Verified database read-back: ${manifestPath}`);
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

if (isEntrypoint(import.meta.url)) {
  void main().catch((error: unknown) => {
    console.error(`[${SCRIPT_NAME}] Failed:`, error);
    process.exitCode = 1;
  });
}
