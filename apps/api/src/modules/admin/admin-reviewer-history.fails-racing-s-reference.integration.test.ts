import pg from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { requireEnv } from "../../lib/env.js";
import { expectDefined } from "../../test-utils/expect-defined.js";
import {
  assertTestDatabaseUrl,
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  seedTestData,
} from "../../test-utils/prisma-test-helper.js";
import {
  HISTORY_KINDS,
  type HistoryKind,
  LOCK_WAIT_TIMEOUT_MS,
  waitForLockWaiter,
  within,
} from "./admin-reviewer-history.integration.fixtures.js";

describe("admin user deletion retains live reviewer history (integration)", () => {
  const prisma = createTestPrisma();
  let data: Awaited<ReturnType<typeof seedTestData>>;
  let itemId: string;
  let subject: Awaited<ReturnType<typeof createReviewer>>;
  let unrelated: Awaited<ReturnType<typeof createReviewer>>;

  function createReviewer(label: string) {
    return prisma.user.create({
      data: {
        email: `${label}@test.local`,
        samlId: label,
        name: `History ${label}`,
        lastName: "History",
        firstName: label,
        role: "head",
        reportingGroupId: expectDefined(data.head.reportingGroupId),
      },
    });
  }

  async function addHistory(
    kind: (typeof HISTORY_KINDS)[number],
    reviewerId: string,
  ): Promise<void> {
    if (kind === "acknowledgement") {
      await prisma.reviewAcknowledgement.create({
        data: {
          userId: reviewerId,
          reportId: data.report.id,
          groupId: expectDefined(data.lead.reportingGroupId),
        },
      });
    } else if (kind === "verdict") {
      await prisma.sectionReview.create({
        data: {
          reviewerId,
          reportSectionId: data.section.id,
          judgedVersion: data.section.version,
          verdict: "approved",
        },
      });
    } else if (kind === "comment") {
      await prisma.recordComment.create({
        data: { reviewerId, itemId, text: "Retained review comment" },
      });
    } else {
      await prisma.reopenRequest.create({
        data: {
          reportSectionId: data.section.id,
          requestedById: data.lead.id,
          status: kind === "reopen-approved" ? "approved" : "rejected",
          reviewedById: reviewerId,
          reviewedAt: new Date(),
          reviewNote: "Retained reopen decision",
        },
      });
    }
  }

  function historyInsert(
    kind: HistoryKind,
    rowId: string,
    userId: string,
  ): { constraint: string; text: string; values: unknown[] } {
    if (kind === "acknowledgement") {
      return {
        constraint: "ReviewAcknowledgement_userId_fkey",
        text: 'INSERT INTO "ReviewAcknowledgement" ("id", "userId", "reportId", "groupId", "seenAt") VALUES ($1, $2, $3, $4, now())',
        values: [
          rowId,
          userId,
          data.report.id,
          expectDefined(data.lead.reportingGroupId),
        ],
      };
    }
    if (kind === "verdict") {
      return {
        constraint: "SectionReview_reviewerId_fkey",
        text: 'INSERT INTO "SectionReview" ("id", "reviewerId", "reportSectionId", "judgedVersion", "verdict", "createdAt", "updatedAt") VALUES ($1, $2, $3, $4, \'approved\', now(), now())',
        values: [rowId, userId, data.section.id, data.section.version],
      };
    }
    if (kind === "reopen-approved" || kind === "reopen-rejected") {
      return {
        constraint: "ReopenRequest_reviewedById_fkey",
        text: 'INSERT INTO "ReopenRequest" ("id", "reportSectionId", "requestedById", "status", "reviewedById", "reviewedAt", "reviewNote", "createdAt", "updatedAt") VALUES ($1, $2, $3, $4::"ReopenRequestStatus", $5, now(), $6, now(), now())',
        values: [
          rowId,
          data.section.id,
          data.lead.id,
          kind === "reopen-approved" ? "approved" : "rejected",
          userId,
          "Retained reopen decision",
        ],
      };
    }
    return {
      constraint: "RecordComment_reviewerId_fkey",
      text: 'INSERT INTO "RecordComment" ("id", "reviewerId", "itemId", "text", "createdAt", "updatedAt") VALUES ($1, $2, $3, $4, now(), now())',
      values: [rowId, userId, itemId, "Retained review comment"],
    };
  }

  function historyRow(kind: HistoryKind, rowId: string) {
    if (kind === "acknowledgement") {
      return prisma.reviewAcknowledgement.findUnique({ where: { id: rowId } });
    }
    if (kind === "verdict") {
      return prisma.sectionReview.findUnique({ where: { id: rowId } });
    }
    if (kind === "comment") {
      return prisma.recordComment.findUnique({ where: { id: rowId } });
    }
    return prisma.reopenRequest.findUnique({ where: { id: rowId } });
  }

  async function readHistoryAndAnchors() {
    const [
      acknowledgements,
      verdicts,
      comments,
      reopenRequests,
      report,
      section,
      item,
      project,
    ] = await Promise.all([
      prisma.reviewAcknowledgement.findMany({ orderBy: { id: "asc" } }),
      prisma.sectionReview.findMany({ orderBy: { id: "asc" } }),
      prisma.recordComment.findMany({ orderBy: { id: "asc" } }),
      prisma.reopenRequest.findMany({ orderBy: { id: "asc" } }),
      prisma.report.findUniqueOrThrow({ where: { id: data.report.id } }),
      prisma.reportSection.findUniqueOrThrow({
        where: { id: data.section.id },
      }),
      prisma.item.findUniqueOrThrow({ where: { id: itemId } }),
      prisma.project.findUniqueOrThrow({ where: { id: data.project.id } }),
    ]);
    return {
      acknowledgements,
      verdicts,
      comments,
      reopenRequests,
      report,
      section,
      item,
      project,
    };
  }

  beforeEach(async () => {
    await cleanDatabase();
    data = await seedTestData(prisma);
    await prisma.reportSection.update({
      where: { id: data.section.id },
      data: { status: "submitted", submittedAt: new Date() },
    });
    const item = await prisma.item.create({
      data: {
        reportSectionId: data.section.id,
        projectId: data.project.id,
        type: "current",
        text: "Review anchor",
        tag: "feature",
        workflowStatus: "in_progress",
        stageNames: ["dev"],
      },
    });
    itemId = item.id;
    subject = await createReviewer("subject");
    unrelated = await createReviewer("unrelated");
    for (const kind of HISTORY_KINDS) await addHistory(kind, unrelated.id);
    await prisma.reopenRequest.create({
      data: {
        reportSectionId: data.section.id,
        requestedById: data.lead.id,
        status: "rejected",
        reviewedById: null,
        reviewedAt: new Date(),
        reviewNote: "Legacy decision with an already absent author",
      },
    });
  });

  afterAll(async () => {
    try {
      await cleanDatabase();
    } finally {
      await disconnectTestPrisma();
    }
  });

  it.each(HISTORY_KINDS)(
    "fails the racing %s reference with 23503 when the delete commits first",
    async (kind) => {
      // The DELETE holds the user row, so the reference insert's FOR KEY SHARE
      // check waits on it; committing the delete leaves the FK unsatisfied.
      const rowId = crypto.randomUUID();
      const reference = historyInsert(kind, rowId, subject.id);
      const before = await readHistoryAndAnchors();
      const databaseUrl = requireEnv(process.env, "E2E_DATABASE_URL");
      assertTestDatabaseUrl(databaseUrl);
      const removal = new pg.Client({ connectionString: databaseUrl });
      const referencer = new pg.Client({ connectionString: databaseUrl });
      const oracle = new pg.Client({ connectionString: databaseUrl });
      let insertion: Promise<unknown> | undefined;
      try {
        await Promise.all([
          removal.connect(),
          referencer.connect(),
          oracle.connect(),
        ]);
        const removalPid = expectDefined(
          (
            await removal.query<{ pid: number }>(
              "SELECT pg_backend_pid()::int AS pid",
            )
          ).rows[0],
        ).pid;
        await removal.query("BEGIN");
        // Mirrors removeUser's statement so the held lock is the same one the
        // production delete takes before the RESTRICT FK arbitrates the race.
        await removal.query('DELETE FROM "User" WHERE "id" = $1', [subject.id]);
        const referencerPid = expectDefined(
          (
            await referencer.query<{ pid: number }>(
              "SELECT pg_backend_pid()::int AS pid",
            )
          ).rows[0],
        ).pid;
        insertion = referencer.query(reference.text, reference.values);
        void insertion.catch(() => undefined);
        await waitForLockWaiter(oracle, referencerPid, removalPid);
        await removal.query("COMMIT");
        await expect(
          within(
            insertion,
            LOCK_WAIT_TIMEOUT_MS,
            "reference insert settlement",
          ),
        ).rejects.toMatchObject({
          code: "23503",
          constraint: reference.constraint,
        });
      } finally {
        await removal.query("ROLLBACK").catch(() => undefined);
        await (insertion ?? Promise.resolve()).then(
          () => undefined,
          () => undefined,
        );
        await referencer.query("ROLLBACK").catch(() => undefined);
        await Promise.allSettled([
          removal.end(),
          referencer.end(),
          oracle.end(),
        ]);
      }
      // The delete won the arbitration: the raced reference never landed and
      // every unrelated row survived untouched.
      expect(
        await prisma.user.findUnique({ where: { id: subject.id } }),
      ).toBeNull();
      expect(await historyRow(kind, rowId)).toBeNull();
      expect(
        await prisma.user.findUnique({ where: { id: unrelated.id } }),
      ).toEqual(unrelated);
      expect(await readHistoryAndAnchors()).toEqual(before);
    },
    30_000,
  );
});
