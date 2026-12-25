import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import { editableReportLifecycleWhere } from "../../../lib/logger/report-lifecycle.js";
import { claimReturnedSectionEmailForSending } from "./returned-section-email.claim.js";

const QUEUED_REASON = "Add the missing owner.";
const CLAIMED = {
  recipientEmail: "lead@example.test",
  reportSectionId: "11111111-1111-4111-8111-111111111111",
  reviewerId: "22222222-2222-4222-8222-222222222222",
  sectionVersion: 1,
  queuePayload: {
    contractVersion: 1,
    kind: "returnedSection",
    leadName: "Lead One",
    reviewerName: "Head Two",
    reportPeriod: "2026-04-13 → 2026-04-19",
    reason: QUEUED_REASON,
    sectionUrl: "https://app.example.test/lead/report/r-1",
    organization: { shortName: "Demo", fullName: "Demo Department" },
  },
};
const OTHER_REVIEWER = "33333333-3333-4333-8333-333333333333";

interface Review {
  readonly reviewerId: string;
  readonly verdict: "approved" | "changes_requested";
  readonly judgedVersion: number;
  readonly comment: string | null;
}

interface OwnReviewQuery {
  readonly where: { readonly reportSectionId_reviewerId: { readonly reviewerId: string } };
}

interface LaterReviewQuery {
  readonly where: {
    readonly verdict?: string;
    readonly judgedVersion: { readonly gt: number };
  };
}

function review(overrides: Partial<Review> = {}): Review {
  return {
    reviewerId: CLAIMED.reviewerId,
    verdict: "changes_requested",
    judgedVersion: 1,
    comment: QUEUED_REASON,
    ...overrides,
  };
}

function reviewTable(reviews: readonly Review[]) {
  return {
    findUnique: vi.fn(({ where }: OwnReviewQuery) => {
      const { reviewerId } = where.reportSectionId_reviewerId;
      return Promise.resolve(reviews.find((row) => row.reviewerId === reviewerId) ?? null);
    }),
    findFirst: vi.fn(({ where }: LaterReviewQuery) =>
      Promise.resolve(
        reviews.find(
          (row) =>
            row.judgedVersion > where.judgedVersion.gt &&
            (where.verdict === undefined || row.verdict === where.verdict),
        ) ?? null,
      ),
    ),
  };
}

function makePrisma({
  enabled = true,
  authorEmail = "lead@example.test",
  authorOptOut = false,
  periodEditable = true,
  reviews = [review()] as readonly Review[],
} = {}) {
  const remove = vi.fn().mockResolvedValue(undefined);
  const update = vi.fn().mockResolvedValue(undefined);
  // The database answers null when the section's period fails the lifecycle filter.
  const findSection = vi.fn().mockResolvedValue(
    periodEditable
      ? {
          status: "draft",
          authorId: "lead-1",
          author: { isActive: true, email: authorEmail, notificationOptOut: authorOptOut },
        }
      : null,
  );
  const tx = {
    sectionReview: reviewTable(reviews),
    $queryRaw: vi.fn().mockResolvedValue([CLAIMED]),
    appSettings: {
      findUnique: vi.fn().mockResolvedValue({ notifyLeadOnReturnedSection: enabled }),
    },
    reportSection: { findUnique: findSection },
    returnedSectionEmail: { delete: remove, update },
  };
  const prisma = {
    $transaction: (work: (client: typeof tx) => unknown) => Promise.resolve(work(tx)),
  } as unknown as PrismaService;
  return { prisma, remove, update, findSection };
}

async function expectDropped(options: Parameters<typeof makePrisma>[0]): Promise<void> {
  const { prisma, remove } = makePrisma(options);

  await expect(claimReturnedSectionEmailForSending(prisma, "row-1")).resolves.toBeNull();
  expect(remove).toHaveBeenCalledWith({ where: { id: "row-1" } });
}

describe("claimReturnedSectionEmailForSending — setting, period and address at send time", () => {
  it("hands an unchanged letter to the sender without rewriting it", async () => {
    const { prisma, remove, update } = makePrisma();

    await expect(claimReturnedSectionEmailForSending(prisma, "row-1")).resolves.toEqual({
      recipientEmail: "lead@example.test",
      queuePayload: CLAIMED.queuePayload,
    });
    expect(remove).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("drops a queued letter when the setting was switched off meanwhile", async () => {
    await expectDropped({ enabled: false });
  });

  it("drops a queued letter when the lead opted out of notifications meanwhile", async () => {
    await expectDropped({ authorOptOut: true });
  });

  it("drops a letter whose period is no longer open", async () => {
    const { prisma, remove, findSection } = makePrisma({ periodEditable: false });

    await expect(claimReturnedSectionEmailForSending(prisma, "row-1")).resolves.toBeNull();
    expect(remove).toHaveBeenCalledWith({ where: { id: "row-1" } });
    expect(findSection).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: CLAIMED.reportSectionId, report: editableReportLifecycleWhere() },
      }),
    );
  });

  it("sends to the reporter's current address after it changed in the queue", async () => {
    const { prisma, update } = makePrisma({ authorEmail: " new.lead@example.test " });

    await expect(claimReturnedSectionEmailForSending(prisma, "row-1")).resolves.toMatchObject({
      recipientEmail: "new.lead@example.test",
    });
    expect(update).toHaveBeenCalledWith({
      where: { id: "row-1" },
      data: { recipientEmail: "new.lead@example.test", queuePayload: CLAIMED.queuePayload },
    });
  });
});

describe("claimReturnedSectionEmailForSending — verdict at send time", () => {
  // Resubmitted, approved and taken back to draft: the section status alone
  // looks the same as right after the return.
  it.each([
    ["the same reviewer", [review({ verdict: "approved", judgedVersion: 3, comment: null })]],
    [
      "another reviewer",
      [
        review(),
        review({
          reviewerId: OTHER_REVIEWER,
          verdict: "approved",
          judgedVersion: 3,
          comment: null,
        }),
      ],
    ],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("drops a letter after %s approved the resubmitted section", async (_label, reviews) => {
    await expectDropped({ reviews });
  });

  it("drops a letter when the reviewer approved the same version", async () => {
    await expectDropped({ reviews: [review({ verdict: "approved", comment: null })] });
  });

  it.each([
    ["the same reviewer", [review({ judgedVersion: 3 })]],
    ["another reviewer", [review(), review({ reviewerId: OTHER_REVIEWER, judgedVersion: 3 })]],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("drops a letter after %s returned a later version", async (_label, reviews) => {
    await expectDropped({ reviews });
  });

  it("keeps a letter while another reviewer's verdict is about an earlier version", async () => {
    const { prisma, remove } = makePrisma({
      reviews: [review(), review({ reviewerId: OTHER_REVIEWER, judgedVersion: 0 })],
    });

    await expect(claimReturnedSectionEmailForSending(prisma, "row-1")).resolves.not.toBeNull();
    expect(remove).not.toHaveBeenCalled();
  });

  it("sends and records the reason the verdict has at the moment of the claim", async () => {
    const { prisma, update } = makePrisma({ reviews: [review({ comment: "Add the due date." })] });
    const letter = {
      recipientEmail: CLAIMED.recipientEmail,
      queuePayload: { ...CLAIMED.queuePayload, reason: "Add the due date." },
    };

    await expect(claimReturnedSectionEmailForSending(prisma, "row-1")).resolves.toEqual(letter);
    expect(update).toHaveBeenCalledWith({ where: { id: "row-1" }, data: letter });
  });
});
