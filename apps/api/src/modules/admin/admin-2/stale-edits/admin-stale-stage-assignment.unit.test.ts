import { ADMIN_RECORD_CHANGED_MESSAGE } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../../infrastructure/prisma/prisma.service";
import {
  AdminGroupProductConflictError,
  AdminRecordChangedError,
  AdminStageAssignmentReferenceNotFoundError,
} from "../../admin-errors";
import {
  deleteStageAssignment,
  saveStageAssignment,
} from "../../admin-snapshot-period-order/admin-stage.queries";

const FIRST = "11111111-1111-4111-8111-111111111111";
const SECOND = "22222222-2222-4222-8222-222222222222";
const SLOT = {
  stageId: "33333333-3333-4333-8333-333333333333",
  projectId: "55555555-5555-4555-8555-555555555555",
};
const ROW_ID = "66666666-6666-4666-8666-666666666666";
const LEAD = { role: "lead", isActive: true, reportingGroupId: "group" };
const PROJECT = { groupId: "group" };

function row(userId: string) {
  return { id: ROW_ID, userId, ...SLOT, stage: { name: "Design" }, user: { name: "Lead" } };
}

// One slot kept in memory, so the second write sees what the first one stored.
function slot(initial: string | null = null) {
  const stored = { userId: initial };
  const write = (userId: string) => {
    stored.userId = userId;
    return Promise.resolve(row(userId));
  };
  const stageAssignment = {
    findUnique: vi.fn(() =>
      Promise.resolve(stored.userId === null ? null : { userId: stored.userId }),
    ),
    upsert: vi.fn(({ create }: { readonly create: { readonly userId: string } }) =>
      write(create.userId),
    ),
    update: vi.fn(({ data }: { readonly data: { readonly userId: string } }) => write(data.userId)),
    delete: vi.fn(() => {
      stored.userId = null;
      return Promise.resolve();
    }),
  };
  const tx = {
    $executeRaw: vi.fn(() => Promise.resolve(1)),
    $queryRaw: vi.fn((_sql: unknown, id: string): Promise<unknown[]> =>
      Promise.resolve(id === SLOT.projectId ? [PROJECT] : [LEAD]),
    ),
    report: { findMany: vi.fn(() => Promise.resolve([])) },
    stageAssignment,
  };
  const prisma = {
    $transaction: vi.fn((run: (client: unknown) => Promise<unknown>) => run(tx)),
  } as unknown as PrismaService;
  return { prisma, stored, stageAssignment, read: tx.$queryRaw };
}

const save = (prisma: PrismaService, userId: string, expectedUserId?: string | null) =>
  saveStageAssignment(prisma, { userId, ...SLOT, expectedUserId });

describe("stage assignment — eligible assignees", () => {
  it.each([
    { role: "viewer" },
    { role: "head" },
    { role: "admin" },
    { isActive: false },
    { reportingGroupId: "other" },
    { reportingGroupId: null },
  ])("refuses an ineligible replacement %j even without a seen assignee", async (change) => {
    const { prisma, read, stored, stageAssignment } = slot(FIRST);
    read.mockResolvedValueOnce([{ ...LEAD, ...change }]);

    await expect(save(prisma, SECOND)).rejects.toBeInstanceOf(AdminGroupProductConflictError);
    expect(stored.userId).toBe(FIRST);
    expect(stageAssignment.upsert).not.toHaveBeenCalled();
  });

  it("does not treat two missing groups as a match", async () => {
    const { prisma, read, stageAssignment } = slot();
    read.mockResolvedValueOnce([{ ...LEAD, reportingGroupId: null }]);
    read.mockResolvedValueOnce([{ groupId: null }]);

    await expect(save(prisma, FIRST, null)).rejects.toBeInstanceOf(AdminGroupProductConflictError);
    expect(stageAssignment.upsert).not.toHaveBeenCalled();
  });

  it.each(["user", "project"])("keeps the typed missing %s error", async (label) => {
    const { prisma, read, stageAssignment } = slot();
    if (label === "project") read.mockResolvedValueOnce([LEAD]);
    read.mockResolvedValueOnce([]);

    const result = save(prisma, FIRST);
    await expect(result).rejects.toBeInstanceOf(AdminStageAssignmentReferenceNotFoundError);
    await expect(result).rejects.toThrow(`The referenced ${label} does not exist.`);
    expect(stageAssignment.upsert).not.toHaveBeenCalled();
  });
});

describe("stage assignment — another administrator saved first", () => {
  it.each([
    { winner: FIRST, loser: SECOND },
    { winner: SECOND, loser: FIRST },
  ])("refuses the later of two picks made over an empty slot", async ({ winner, loser }) => {
    const { prisma, stored, stageAssignment } = slot();

    await save(prisma, winner, null);
    const refused = save(prisma, loser, null);

    await expect(refused).rejects.toBeInstanceOf(AdminRecordChangedError);
    await expect(save(prisma, loser, null)).rejects.toThrow(ADMIN_RECORD_CHANGED_MESSAGE);
    expect(stored.userId).toBe(winner);
    expect(stageAssignment.upsert).toHaveBeenCalledOnce();
  });

  it("refuses a pick made over a slot that was cleared meanwhile", async () => {
    const { prisma, stageAssignment } = slot();

    await expect(save(prisma, SECOND, FIRST)).rejects.toBeInstanceOf(AdminRecordChangedError);
    expect(stageAssignment.upsert).not.toHaveBeenCalled();
  });

  it("accepts a pick of the person who already holds the slot", async () => {
    const { prisma } = slot(FIRST);

    await expect(save(prisma, FIRST, null)).resolves.toMatchObject({ userId: FIRST });
  });

  it("accepts a replacement of the assignee the administrator saw", async () => {
    const { prisma, stored } = slot(FIRST);

    await save(prisma, SECOND, FIRST);

    expect(stored.userId).toBe(SECOND);
  });

  it("refuses to remove an assignee the administrator did not see", async () => {
    const { prisma, stored, stageAssignment } = slot(SECOND);

    await expect(deleteStageAssignment(prisma, ROW_ID, FIRST)).rejects.toBeInstanceOf(
      AdminRecordChangedError,
    );
    expect(stored.userId).toBe(SECOND);
    expect(stageAssignment.delete).not.toHaveBeenCalled();
  });

  it("refuses to remove an assignment that is already gone", async () => {
    const { prisma, stageAssignment } = slot();

    await expect(deleteStageAssignment(prisma, ROW_ID, FIRST)).rejects.toBeInstanceOf(
      AdminRecordChangedError,
    );
    expect(stageAssignment.delete).not.toHaveBeenCalled();
  });

  it("removes the assignee the administrator saw", async () => {
    const { prisma, stored } = slot(FIRST);

    await deleteStageAssignment(prisma, ROW_ID, FIRST);

    expect(stored.userId).toBeNull();
  });
});

// The first transaction loses the unique-key race; the recovery one reads the
// row the winner committed.
function lostRace(holder: string) {
  const { prisma, stored, stageAssignment, read } = slot();
  stageAssignment.upsert.mockImplementationOnce(() => {
    stored.userId = holder;
    const violation = Object.assign(
      new Error(
        "Unique constraint failed on the constraint: `StageAssignment_stageId_projectId_key`",
      ),
      { code: "P2002" },
    );
    return Promise.reject(violation);
  });
  return { prisma, stored, stageAssignment, read };
}

describe("stage assignment — lost unique-key race", () => {
  it("rechecks the project group before the retry update", async () => {
    const { prisma, read, stored, stageAssignment } = lostRace(FIRST);
    read.mockResolvedValueOnce([LEAD]).mockResolvedValueOnce([PROJECT]);
    read.mockResolvedValueOnce([LEAD]).mockResolvedValueOnce([{ groupId: "other" }]);

    await expect(save(prisma, SECOND)).rejects.toBeInstanceOf(AdminGroupProductConflictError);
    expect(stageAssignment.upsert).toHaveBeenCalledOnce();
    expect(stageAssignment.update).not.toHaveBeenCalled();
    expect(stored.userId).toBe(FIRST);
  });

  it("refuses the loser instead of overwriting the winner", async () => {
    const { prisma, stored, stageAssignment } = lostRace(FIRST);

    await expect(save(prisma, SECOND, null)).rejects.toBeInstanceOf(AdminRecordChangedError);
    expect(stored.userId).toBe(FIRST);
    expect(stageAssignment.update).not.toHaveBeenCalled();
  });

  it("succeeds when both picked the same person", async () => {
    const { prisma, stageAssignment } = lostRace(FIRST);

    await expect(save(prisma, FIRST, null)).resolves.toMatchObject({ userId: FIRST });
    expect(stageAssignment.update).toHaveBeenCalledOnce();
  });
});
