import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { expectDefined } from "../../../test-utils/expect-defined.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  publishedSnapshotFixture,
  seedTestData,
  TEST_IDS,
} from "../../../test-utils/prisma-test-helper";
import { ReportSectionsPrismaRepository } from "../../report-sections/test-seams/index.js";
import {
  ReviewConstraintError,
  ReviewNotFoundError,
} from "../application/review.service.js";
import { ReviewActionsPrismaRepository } from "./review-actions.prisma-repository";

const STABLE_A = "aaaa1111-0000-4000-8000-00000000aaaa";

describe("review-actions (integration)", () => {
  const prisma = createTestPrisma();
  let repo: ReviewActionsPrismaRepository;
  let sectionsRepo: ReportSectionsPrismaRepository;
  let testData: Awaited<ReturnType<typeof seedTestData>>;
  // A second distinct reviewer for the concurrency + race tests.
  let admin: { id: string };

  beforeAll(() => {
    repo = new ReviewActionsPrismaRepository(
      prisma as unknown as PrismaService,
    );
    sectionsRepo = new ReportSectionsPrismaRepository(
      prisma as unknown as PrismaService,
    );
  });

  beforeEach(async () => {
    await cleanDatabase();
    testData = await seedTestData(prisma);
    admin = await prisma.user.create({
      data: {
        email: "admin@test.local",
        name: "Admin",
        lastName: "Admin",
        firstName: "A",
        role: "admin",
        samlId: "admin-test",
      },
    });
  });

  afterAll(async () => {
    await cleanDatabase();
    await disconnectTestPrisma();
  });

  async function seedItem(stableId = STABLE_A, text = "Ship it") {
    return prisma.item.create({
      data: {
        reportSectionId: testData.section.id,
        stableId,
        projectId: testData.project.id,
        type: "current",
        text,
        tag: "feature",
        workflowStatus: "in_progress",
        stageNames: ["dev"],
      },
    });
  }

  async function commentsForSection(): Promise<
    { id: string; itemId: string | null; text: string }[]
  > {
    return prisma.recordComment.findMany({
      where: { item: { reportSectionId: testData.section.id } },
      select: { id: true, itemId: true, text: true },
    });
  }

  async function setSubmitted() {
    await prisma.reportSection.update({
      where: { id: testData.section.id },
      data: { status: "submitted", submittedAt: new Date() },
    });
  }

  describe("comment-aware saveSection", () => {
    it("preserves a comment across a re-save, re-anchored to the recreated record", async () => {
      const item = await seedItem();
      await repo.insertComment(
        {
          userId: testData.head.id,
          role: "head",
          reportingGroupId: expectDefined(testData.head.reportingGroupId),
        },
        { itemId: item.id },
        "fix me",
      );

      const model = expectDefined(
        await sectionsRepo.getSectionById(testData.section.id),
      );
      await sectionsRepo.saveSection(model, model.version);

      const recreated = expectDefined(
        await prisma.item.findFirst({
          where: { reportSectionId: testData.section.id, stableId: STABLE_A },
        }),
      );
      // New PK, same lineage.
      expect(recreated.id).not.toBe(item.id);

      const comments = await commentsForSection();
      expect(comments).toHaveLength(1);
      expect(expectDefined(comments[0]).itemId).toBe(recreated.id);
      expect(expectDefined(comments[0]).text).toBe("fix me");
    });

    it("hard-deletes a comment when its record is dropped from the payload", async () => {
      const item = await seedItem();
      await repo.insertComment(
        {
          userId: testData.head.id,
          role: "head",
          reportingGroupId: expectDefined(testData.head.reportingGroupId),
        },
        { itemId: item.id },
        "fix me",
      );

      const model = expectDefined(
        await sectionsRepo.getSectionById(testData.section.id),
      );
      // Remove the item from the payload → its comment must not survive.
      await sectionsRepo.saveSection({ ...model, items: [] }, model.version);

      expect(await commentsForSection()).toHaveLength(0);
    });

    it("preserves or rejects a comment racing the same record's save", async () => {
      const item = await seedItem();
      const model = expectDefined(
        await sectionsRepo.getSectionById(testData.section.id),
      );

      const [saveResult, commentResult] = await Promise.allSettled([
        sectionsRepo.saveSection(model, model.version),
        repo.insertComment(
          {
            userId: testData.head.id,
            role: "head",
            reportingGroupId: expectDefined(testData.head.reportingGroupId),
          },
          { itemId: item.id },
          "racing comment",
        ),
      ]);

      expect(saveResult.status).toBe("fulfilled");
      if (commentResult.status === "rejected") {
        expect(commentResult.reason as unknown).toBeInstanceOf(
          ReviewNotFoundError,
        );
        return;
      }

      const recreated = expectDefined(
        await prisma.item.findUnique({
          where: {
            reportSectionId_stableId: {
              reportSectionId: testData.section.id,
              stableId: STABLE_A,
            },
          },
        }),
      );
      const comments = await commentsForSection();
      expect(comments).toHaveLength(1);
      expect(expectDefined(comments[0])).toMatchObject({
        itemId: recreated.id,
        text: "racing comment",
      });
    });

    it("returns ReviewNotFoundError for a PK deleted by a completed save", async () => {
      const item = await seedItem();
      const model = expectDefined(
        await sectionsRepo.getSectionById(testData.section.id),
      );
      await sectionsRepo.saveSection({ ...model, items: [] }, model.version);

      await expect(
        repo.insertComment(
          {
            userId: testData.head.id,
            role: "head",
            reportingGroupId: expectDefined(testData.head.reportingGroupId),
          },
          { itemId: item.id },
          "stale comment",
        ),
      ).rejects.toBeInstanceOf(ReviewNotFoundError);
    });
  });

  describe("verdict + auto-un-submit", () => {
    it("changes_requested returns a submitted section to draft (exactly once)", async () => {
      await setSubmitted();
      const result = await repo.postVerdict({
        sectionId: testData.section.id,
        reviewerId: testData.head.id,
        verdict: "changes_requested",
        expectedVersion: 1,
      });
      expect(result.unsubmitted).toBe(true);

      const after = expectDefined(
        await prisma.reportSection.findUnique({
          where: { id: testData.section.id },
        }),
      );
      expect(after.status).toBe("draft");
      expect(after.submittedAt).toBeNull();
      expect(after.revokedBy).toBe(testData.head.id);
    });

    it("approved leaves the section submitted", async () => {
      await setSubmitted();
      const result = await repo.postVerdict({
        sectionId: testData.section.id,
        reviewerId: testData.head.id,
        verdict: "approved",
        expectedVersion: 1,
      });
      expect(result.unsubmitted).toBe(false);
      const after = expectDefined(
        await prisma.reportSection.findUnique({
          where: { id: testData.section.id },
        }),
      );
      expect(after.status).toBe("submitted");
    });

    it("changes_requested on an already-draft section records the verdict but un-submits nothing", async () => {
      const result = await repo.postVerdict({
        sectionId: testData.section.id,
        reviewerId: testData.head.id,
        verdict: "changes_requested",
        expectedVersion: 1,
      });
      expect(result.unsubmitted).toBe(false);
      const review = await prisma.sectionReview.findFirst({
        where: { reportSectionId: testData.section.id },
      });
      expect(expectDefined(review).verdict).toBe("changes_requested");
    });
  });

  describe("verdict comment", () => {
    it("stores the reason with the verdict, exposes it to the Lead, and clears it on approval", async () => {
      await setSubmitted();
      await repo.postVerdict({
        sectionId: testData.section.id,
        reviewerId: testData.head.id,
        verdict: "changes_requested",
        comment: "Add the missing risk owner.",
        expectedVersion: 1,
      });
      const returned = expectDefined(
        await sectionsRepo.getSectionById(testData.section.id),
      );
      expect(expectDefined(returned.reviews[0]).comment).toBe(
        "Add the missing risk owner.",
      );

      await repo.postVerdict({
        sectionId: testData.section.id,
        reviewerId: testData.head.id,
        verdict: "approved",
        expectedVersion: 1,
      });
      const approved = expectDefined(
        await sectionsRepo.getSectionById(testData.section.id),
      );
      expect(expectDefined(approved.reviews[0]).comment).toBeUndefined();
    });
  });

  describe("review write lifecycle gate", () => {
    it.each([
      [
        "scheduled",
        { status: "draft", periodState: "scheduled", periodStatus: "open" },
      ],
      [
        "published tuple",
        {
          status: "published",
          periodState: "published",
          periodStatus: "published",
        },
      ],
    ] as const)(
      "rejects acknowledgement, comment, and deletion for %s reports",
      async (_label, lifecycle) => {
        const item = await seedItem();
        const comment = await repo.insertComment(
          {
            userId: testData.head.id,
            role: "head",
            reportingGroupId: expectDefined(testData.head.reportingGroupId),
          },
          { itemId: item.id },
          "protected comment",
        );
        const publishedAt = new Date("2026-07-22T12:00:00.000Z");
        await prisma.report.update({
          where: { id: testData.report.id },
          data:
            lifecycle.status === "published"
              ? {
                  ...lifecycle,
                  publishedAt,
                  publishedSnapshot: publishedSnapshotFixture({
                    reportId: testData.report.id,
                    periodStart: testData.report.periodStart,
                    periodEnd: testData.report.periodEnd,
                    publishedAt,
                    publishedById: testData.head.id,
                  }),
                }
              : lifecycle,
        });

        const actor = {
          userId: testData.head.id,
          role: "head" as const,
          reportingGroupId: expectDefined(testData.head.reportingGroupId),
        };
        await expect(
          repo.acknowledge(actor, testData.report.id, TEST_IDS.group),
        ).rejects.toBeInstanceOf(ReviewConstraintError);
        await expect(
          repo.insertComment(actor, { itemId: item.id }, "must not write"),
        ).rejects.toBeInstanceOf(ReviewConstraintError);
        await expect(
          repo.deleteComment(comment.id, actor),
        ).rejects.toBeInstanceOf(ReviewConstraintError);

        await expect(
          prisma.recordComment.findUnique({ where: { id: comment.id } }),
        ).resolves.not.toBeNull();
        await expect(
          prisma.reviewAcknowledgement.findUnique({
            where: {
              userId_reportId_groupId: {
                userId: testData.head.id,
                reportId: testData.report.id,
                groupId: TEST_IDS.group,
              },
            },
          }),
        ).resolves.toBeNull();
      },
    );
  });

  describe("acknowledgement receipt", () => {
    it("keeps the first seenAt when the same reviewer acknowledges again", async () => {
      const actor = {
        userId: testData.head.id,
        role: "head" as const,
        reportingGroupId: expectDefined(testData.head.reportingGroupId),
      };

      const firstSeenAt = new Date("2026-01-05T09:00:00.000Z");
      await repo.acknowledge(actor, testData.report.id, TEST_IDS.group);
      // Pin the first view in the past so a refreshed seenAt cannot tie with it.
      await prisma.reviewAcknowledgement.updateMany({
        where: { userId: actor.userId, reportId: testData.report.id },
        data: { seenAt: firstSeenAt },
      });
      await prisma.reviewAcknowledgement.create({
        data: {
          userId: admin.id,
          reportId: testData.report.id,
          groupId: TEST_IDS.group,
          seenAt: new Date("2026-01-06T09:00:00.000Z"),
        },
      });
      const rosterBefore = await repo.listAcknowledgements(
        testData.report.id,
        TEST_IDS.group,
      );

      const repeat = await repo.acknowledge(
        actor,
        testData.report.id,
        TEST_IDS.group,
      );

      expect(repeat.seenAt).toEqual(firstSeenAt);
      const rosterAfter = await repo.listAcknowledgements(
        testData.report.id,
        TEST_IDS.group,
      );
      expect(rosterAfter.map((ack) => ack.userId)).toEqual(
        rosterBefore.map((ack) => ack.userId),
      );
      expect(rosterAfter.map((ack) => ack.userId)).toEqual([
        admin.id,
        actor.userId,
      ]);
    });

    it("stores one receipt with the first seenAt when the same reviewer acknowledges twice at once", async () => {
      const actor = {
        userId: testData.head.id,
        role: "head" as const,
        reportingGroupId: expectDefined(testData.head.reportingGroupId),
      };

      const [a, b] = await Promise.all([
        repo.acknowledge(actor, testData.report.id, TEST_IDS.group),
        repo.acknowledge(actor, testData.report.id, TEST_IDS.group),
      ]);

      expect(a.seenAt).toEqual(b.seenAt);
      await expect(
        prisma.reviewAcknowledgement.count({
          where: { reportId: testData.report.id, groupId: TEST_IDS.group },
        }),
      ).resolves.toBe(1);
    });
  });
});
