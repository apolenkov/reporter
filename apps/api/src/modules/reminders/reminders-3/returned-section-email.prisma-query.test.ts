import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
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
