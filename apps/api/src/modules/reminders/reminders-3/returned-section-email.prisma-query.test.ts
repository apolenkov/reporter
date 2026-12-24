import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import { editableReportLifecycleWhere } from "../../../lib/logger/report-lifecycle.js";
import { claimReturnedSectionEmailForSending } from "./returned-section-email.prisma-query.js";

const CLAIMED = {
  recipientEmail: "lead@example.test",
  reportSectionId: "11111111-1111-4111-8111-111111111111",
  reviewerId: "22222222-2222-4222-8222-222222222222",
  queuePayload: {
    contractVersion: 1,
    kind: "returnedSection",
    leadName: "Lead One",
    reviewerName: "Head Two",
    reportPeriod: "2026-04-13 → 2026-04-19",
    reason: "Add the missing owner.",
    sectionUrl: "https://app.example.test/lead/report/r-1",
    organization: { shortName: "Demo", fullName: "Demo Department" },
  },
};

interface LaterReturnQuery {
  readonly where: { readonly sectionVersion: { readonly gt: number } };
}

interface LaterVerdictQuery {
  readonly where: { readonly judgedVersion: { readonly gt: number } };
}

function makePrisma({
  enabled = true,
  authorEmail = "lead@example.test",
  claimedVersion = 1,
  periodEditable = true,
  returnedVersions = [1] as readonly number[],
  judgedVersions = [1] as readonly number[],
} = {}) {
  const remove = vi.fn().mockResolvedValue(undefined);
  const update = vi.fn().mockResolvedValue(undefined);
  const findVerdict = vi.fn(({ where }: LaterVerdictQuery) => {
    const later = judgedVersions.find((version) => version > where.judgedVersion.gt);
    return Promise.resolve(later === undefined ? null : { id: "later-verdict" });
  });
  // The database answers null when the section's period fails the lifecycle filter.
  const findSection = vi
    .fn()
    .mockResolvedValue(
      periodEditable
        ? { status: "draft", authorId: "lead-1", author: { isActive: true, email: authorEmail } }
        : null,
    );
  const tx = {
    sectionReview: { findFirst: findVerdict },
    $queryRaw: vi.fn().mockResolvedValue([{ ...CLAIMED, sectionVersion: claimedVersion }]),
    appSettings: {
      findUnique: vi.fn().mockResolvedValue({ notifyLeadOnReturnedSection: enabled }),
    },
    reportSection: { findUnique: findSection },
    returnedSectionEmail: {
      delete: remove,
      update,
      findFirst: vi.fn(({ where }: LaterReturnQuery) => {
        const later = returnedVersions.find((version) => version > where.sectionVersion.gt);
        return Promise.resolve(later === undefined ? null : { id: "later-row" });
      }),
    },
  };
  const prisma = {
    $transaction: (work: (client: typeof tx) => unknown) => Promise.resolve(work(tx)),
  } as unknown as PrismaService;
  return { prisma, remove, update, findSection, findVerdict };
}

describe("claimReturnedSectionEmailForSending — setting at send time", () => {
  it("hands the queued letter to the sender while the setting is on", async () => {
    const { prisma, remove } = makePrisma();

    await expect(claimReturnedSectionEmailForSending(prisma, "row-1")).resolves.toMatchObject({
      recipientEmail: "lead@example.test",
    });
    expect(remove).not.toHaveBeenCalled();
  });

  it("drops a queued letter when the setting was switched off meanwhile", async () => {
    const { prisma, remove } = makePrisma({ enabled: false });

    await expect(claimReturnedSectionEmailForSending(prisma, "row-1")).resolves.toBeNull();
    expect(remove).toHaveBeenCalledWith({ where: { id: "row-1" } });
  });
});

describe("claimReturnedSectionEmailForSending — period at send time", () => {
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
});

describe("claimReturnedSectionEmailForSending — recipient and order of returns", () => {
  it("sends to the reporter's current address after it changed in the queue", async () => {
    const { prisma, update } = makePrisma({ authorEmail: " new.lead@example.test " });

    await expect(claimReturnedSectionEmailForSending(prisma, "row-1")).resolves.toMatchObject({
      recipientEmail: "new.lead@example.test",
    });
    expect(update).toHaveBeenCalledWith({
      where: { id: "row-1" },
      data: { recipientEmail: "new.lead@example.test" },
    });
  });

  it("drops the older of two waiting returns of one section", async () => {
    const { prisma, remove } = makePrisma({ claimedVersion: 1, returnedVersions: [1, 3] });

    await expect(claimReturnedSectionEmailForSending(prisma, "row-1")).resolves.toBeNull();
    expect(remove).toHaveBeenCalledWith({ where: { id: "row-1" } });
  });

  it("drops a letter when a later return left no letter of its own", async () => {
    const { prisma, remove, findVerdict } = makePrisma({ judgedVersions: [3] });

    await expect(claimReturnedSectionEmailForSending(prisma, "row-1")).resolves.toBeNull();
    expect(remove).toHaveBeenCalledWith({ where: { id: "row-1" } });
    expect(findVerdict).toHaveBeenCalledWith({
      where: {
        reportSectionId: CLAIMED.reportSectionId,
        verdict: "changes_requested",
        judgedVersion: { gt: 1 },
      },
      select: { id: true },
    });
  });

  it("sends the newer of two waiting returns of one section", async () => {
    const { prisma, remove } = makePrisma({ claimedVersion: 3, returnedVersions: [1, 3] });

    await expect(claimReturnedSectionEmailForSending(prisma, "row-2")).resolves.not.toBeNull();
    expect(remove).not.toHaveBeenCalled();
  });
});
