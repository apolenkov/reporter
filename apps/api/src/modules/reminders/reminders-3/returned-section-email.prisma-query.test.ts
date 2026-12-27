import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import { createNullLogger } from "../../../lib/logger/logger.js";
import { RemindersPrismaRepository } from "../reminders-2/reminders.prisma-repository.js";
import { RemindersService } from "../reminders-2/reminders.service.js";
import { fakeOrganizationService, schedulerTestEnv } from "../tests/reminders-scheduler-harness.js";
import type {
  ReminderReturnedSectionQueuePayload,
  ReturnedSectionEmailCandidate,
} from "./reminders.types.js";
import {
  insertReturnedSectionEmailOnConflict,
  listStuckQueuedReturnedSectionEmails,
  recordReturnedSectionEmailAction,
} from "./returned-section-email.prisma-query.js";

const PAYLOAD: ReminderReturnedSectionQueuePayload = {
  contractVersion: 1,
  kind: "returnedSection",
  leadName: "Lead One",
  reviewerName: "Head Two",
  reportPeriod: "2026-04-13 → 2026-04-19",
  reason: "Add the due date.",
  sectionUrl: "https://app.example.test/lead/report/r-1",
  organization: { shortName: "Demo", fullName: "Demo Department" },
};
const CANDIDATE: ReturnedSectionEmailCandidate = {
  id: "candidate-1",
  reportSectionId: "section-1",
  reviewerId: "head-1",
  sectionVersion: 1,
  recipientEmail: "lead@example.test",
  dedupeKey: "section-1:returnedSection:1:head-1",
};

function storedRow(id: string, overrides: Record<string, unknown> = {}) {
  return { ...CANDIDATE, id, status: "pending", queuePayload: PAYLOAD, ...overrides };
}

interface ReviveQuery {
  readonly where: { readonly dedupeKey: string; readonly status: string };
  readonly data: Record<string, unknown>;
}

// One stored letter with the unique dedupe key of the candidate.
function prismaWithLetter(status: string) {
  let row = storedRow("row-1", { status, error: status === "failed" ? "SMTP down" : null });
  const table = {
    createMany: vi.fn().mockResolvedValue({ count: 0 }),
    updateMany: vi.fn(({ where, data }: ReviveQuery) => {
      if (row.status !== where.status) return Promise.resolve({ count: 0 });
      row = { ...row, ...data };
      return Promise.resolve({ count: 1 });
    }),
    findUnique: vi.fn(() => Promise.resolve(row)),
  };
  return { returnedSectionEmail: table } as unknown as PrismaService;
}

describe("insertReturnedSectionEmailOnConflict — repeated return of one version", () => {
  it("queues a failed letter again with the new reason", async () => {
    const written = await insertReturnedSectionEmailOnConflict(
      prismaWithLetter("failed"),
      CANDIDATE,
      PAYLOAD,
    );

    expect(written.outcome).toBe("revived");
    expect(written.record).toMatchObject({ id: "row-1", status: "pending", queuePayload: PAYLOAD });
  });

  it.each(["pending", "sending", "sent"])("leaves a %s letter as it is", async (status) => {
    const written = await insertReturnedSectionEmailOnConflict(
      prismaWithLetter(status),
      CANDIDATE,
      PAYLOAD,
    );

    expect(written.outcome).toBe("deduplicated");
    expect(written.record).toMatchObject({ id: "row-1", status });
  });
});

describe("listStuckQueuedReturnedSectionEmails", () => {
  it("counts the waiting time from the last change of the row", async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const olderThan = new Date("2026-04-11T12:00:00.000Z");

    await listStuckQueuedReturnedSectionEmails(
      { returnedSectionEmail: { findMany } } as unknown as PrismaService,
      olderThan,
    );

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: "pending", updatedAt: { lt: olderThan } },
        orderBy: [{ updatedAt: "asc" }],
      }),
    );
  });

  it("names a row with an unreadable payload and still returns the others", async () => {
    const rows = [
      storedRow("broken", { queuePayload: { reason: "private text" } }),
      storedRow("good"),
    ];
    const prisma = {
      returnedSectionEmail: { findMany: vi.fn().mockResolvedValue(rows) },
    } as unknown as PrismaService;

    const { records, unreadableIds } = await listStuckQueuedReturnedSectionEmails(
      prisma,
      new Date("2026-04-11T12:00:00.000Z"),
    );

    expect(records.map(({ id }) => id)).toEqual(["good"]);
    expect(unreadableIds).toEqual(["broken"]);
  });
});

// One database whose reviewer may change role while the letter waits in the queue.
function prismaWithReviewer(reviewer: { name: string; role: string }) {
  const rows: Record<string, unknown>[] = [];
  const create = vi.fn().mockResolvedValue(undefined);
  const prisma = {
    appSettings: { findUnique: () => Promise.resolve({ notifyLeadOnReturnedSection: true }) },
    reportSection: {
      findUnique: () =>
        Promise.resolve({
          id: "section-1",
          status: "draft",
          report: {
            id: "r-1",
            periodStart: new Date("2026-04-13T00:00:00.000Z"),
            periodEnd: new Date("2026-04-19T00:00:00.000Z"),
          },
          author: { id: "lead-1", name: "Lead One", email: "lead@example.test", isActive: true },
        }),
    },
    user: { findUnique: () => Promise.resolve({ ...reviewer }) },
    returnedSectionEmail: {
      createMany: ({ data }: { data: Record<string, unknown> }) => {
        rows.push(data);
        return Promise.resolve({ count: 1 });
      },
      updateMany: () => Promise.resolve({ count: 1 }),
      findUnique: () => Promise.resolve(rows[0]),
    },
    userActionLog: { create },
  } as unknown as PrismaService;
  return { prisma, create, rows };
}

it("journals the role the reviewer had at the return, not the one at the send", async () => {
  const reviewer = { name: "Head Two", role: "head" };
  const { prisma, create, rows } = prismaWithReviewer(reviewer);
  const enqueue = vi.fn().mockResolvedValue(undefined);
  const service = new RemindersService(
    new RemindersPrismaRepository(prisma),
    createNullLogger(),
    { enqueue },
    undefined,
    fakeOrganizationService,
    schedulerTestEnv,
  );
  await service.requestReturnedSectionEmail({
    reportSectionId: "section-1",
    reviewerId: "head-1",
    sectionVersion: 1,
    reason: PAYLOAD.reason,
  });

  reviewer.role = "viewer";
  await service.markReturnedSectionEmailSent(String(rows[0]?.id));

  expect(create.mock.calls[0]?.[0]).toMatchObject({ data: { userId: "head-1", role: "head" } });
  // The mail job has a strict contract of its own and does not need the role.
  expect(enqueue.mock.calls[0]?.[1]).not.toHaveProperty("reviewerRole");
});

it("journals no role for a letter stored before the role was kept", async () => {
  const { prisma, create, rows } = prismaWithReviewer({ name: "Head Two", role: "viewer" });
  rows.push(storedRow("old-letter"));

  await recordReturnedSectionEmailAction(prisma, "old-letter", "request-1");

  expect(create.mock.calls[0]?.[0]).toMatchObject({ data: { userId: "head-1", role: null } });
});

it("keeps the sent letter and request identity when the reviewer has been deleted", async () => {
  const create = vi.fn().mockResolvedValue(undefined);
  const prisma = {
    returnedSectionEmail: {
      findUnique: vi.fn().mockResolvedValue({ reviewerId: "former", reportSectionId: "section" }),
    },
    user: { findUnique: vi.fn().mockResolvedValue(null) },
    userActionLog: { create },
  } as unknown as PrismaService;

  await recordReturnedSectionEmailAction(prisma, "letter", "request-1");

  expect(create).toHaveBeenCalledOnce();
  expect(create.mock.calls[0]?.[0]).toMatchObject({
    data: {
      userId: "former",
      role: null,
      targetId: "section",
      status: "success",
      correlationId: "request-1",
    },
  });
});
