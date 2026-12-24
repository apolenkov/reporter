import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  seedTestData,
} from "../../../../test-utils/prisma-test-helper/prisma-test-helper.js";
import { ReviewActionsPrismaRepository } from "../review-actions.prisma-repository.js";

describe("repeated return and the returned-section letter (integration)", () => {
  const prisma = createTestPrisma();

  beforeEach(async () => {
    await cleanDatabase();
  });

  afterAll(async () => {
    await cleanDatabase();
    await disconnectTestPrisma();
  });

  it.each([
    ["pending", "Add the due date."],
    ["sent", "Add the owner."],
  ] as const)("leaves a %s letter with the reason %s", async (status, expectedReason) => {
    const { head, lead, section } = await seedTestData(prisma);
    const letter = await prisma.returnedSectionEmail.create({
      data: {
        reportSectionId: section.id,
        reviewerId: head.id,
        sectionVersion: section.version,
        recipientEmail: lead.email,
        dedupeKey: `${section.id}:returnedSection:${String(section.version)}:${head.id}`,
        status,
        sentAt: status === "sent" ? new Date("2026-04-09T10:00:00.000Z") : null,
        queuePayload: { reason: "Add the owner.", leadName: lead.name },
      },
    });

    await new ReviewActionsPrismaRepository(prisma as never).postVerdict({
      sectionId: section.id,
      reviewerId: head.id,
      verdict: "changes_requested",
      comment: "Add the due date.",
      expectedVersion: section.version,
    });

    await expect(
      prisma.returnedSectionEmail.findUniqueOrThrow({
        where: { id: letter.id },
        select: { status: true, queuePayload: true },
      }),
    ).resolves.toEqual({
      status,
      queuePayload: { reason: expectedReason, leadName: lead.name },
    });
  });
});
