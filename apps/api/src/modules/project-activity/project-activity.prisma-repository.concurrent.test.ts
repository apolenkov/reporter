import type { Prisma } from "@prisma/client";
import { ADMIN_RECORD_CHANGED_MESSAGE } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../infrastructure/prisma/prisma.service.js";
import { expectDefined } from "../../test-utils/expect-defined.js";
import { ProjectActivityConflictError } from "./project-activity.errors.js";
import { ProjectActivityPrismaRepository } from "./project-activity.prisma-repository.js";

const GROUP_A = "11111111-1111-4111-8111-111111111111";
const GROUP_B = "22222222-2222-4222-8222-222222222222";
const ACTIVITY = "33333333-3333-4333-8333-333333333333";
const LEAD = "44444444-4444-4444-8444-444444444444";

const adapterConflict = () =>
  Object.assign(new Error("write conflict"), {
    name: "DriverAdapterError",
    cause: { kind: "TransactionWriteConflict" },
  });

type TransactionOperation = (tx: Prisma.TransactionClient) => Promise<unknown>;

function fakePrisma(
  first: Prisma.TransactionClient,
  retry: Prisma.TransactionClient,
  conflictAfterFirstOperation = false,
): { prisma: PrismaService; transaction: ReturnType<typeof vi.fn> } {
  const firstAttempt = async (operation: TransactionOperation) => {
    const result = await operation(first);
    if (conflictAfterFirstOperation) throw adapterConflict();
    return result;
  };
  const transaction = vi
    .fn()
    .mockImplementationOnce(firstAttempt)
    .mockImplementationOnce((operation: TransactionOperation) => operation(retry));
  return {
    prisma: { $transaction: transaction } as unknown as PrismaService,
    transaction,
  };
}

function moveTransaction(
  conflictAt: "lead-count" | "activity-update" | "product-read" | "none",
  attachedLeadCount = 0,
): Prisma.TransactionClient {
  const conflict = () => Promise.reject(adapterConflict());
  return {
    report: {
      findMany: vi.fn().mockResolvedValue([{ id: "55555555-5555-4555-8555-555555555555" }]),
    },
    $executeRaw: vi.fn().mockResolvedValue(0),
    $queryRaw: vi.fn().mockResolvedValue([
      {
        id: "55555555-5555-4555-8555-555555555555",
        status: "draft",
        periodState: "open",
        periodStatus: "open",
        archived: false,
        autoPublished: false,
        autoArchived: false,
        publishedAt: null,
        publishedById: null,
        reopenedAt: null,
      },
    ]),
    projectActivity: {
      findUnique: vi.fn().mockResolvedValue({ groupId: GROUP_A }),
      update:
        conflictAt === "activity-update"
          ? vi.fn(conflict)
          : vi.fn().mockResolvedValue({ id: ACTIVITY }),
    },
    projectActivityLead: {
      count:
        conflictAt === "lead-count"
          ? vi.fn(conflict)
          : vi.fn().mockResolvedValue(attachedLeadCount),
    },
    projectActivityProduct: {
      findMany: conflictAt === "product-read" ? vi.fn(conflict) : vi.fn().mockResolvedValue([]),
      deleteMany: vi.fn(),
      createMany: vi.fn(),
    },
  } as unknown as Prisma.TransactionClient;
}

function attachTransaction(
  activityGroup: string,
  conflictAt: "lead-read" | "edge-upsert" | "transaction-completion" | "none",
): Prisma.TransactionClient {
  const conflict = () => Promise.reject(adapterConflict());
  return {
    report: {
      findMany: vi.fn().mockResolvedValue([{ id: "55555555-5555-4555-8555-555555555555" }]),
    },
    $executeRaw: vi.fn().mockResolvedValue(0),
    $queryRaw: vi.fn().mockResolvedValue([
      {
        id: "55555555-5555-4555-8555-555555555555",
        status: "draft",
        periodState: "open",
        periodStatus: "open",
        archived: false,
        autoPublished: false,
        autoArchived: false,
        publishedAt: null,
        publishedById: null,
        reopenedAt: null,
      },
    ]),
    projectActivity: {
      findUnique: vi.fn().mockResolvedValue({
        groupId: activityGroup,
        archived: false,
      }),
    },
    user: {
      findUnique:
        conflictAt === "lead-read"
          ? vi.fn(conflict)
          : vi.fn().mockResolvedValue({
              role: "lead",
              reportingGroupId: GROUP_A,
            }),
    },
    projectActivityLead: {
      upsert: conflictAt === "edge-upsert" ? vi.fn(conflict) : vi.fn().mockResolvedValue({}),
    },
    reportSection: {
      findMany: vi.fn().mockResolvedValue([]),
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    project: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    activityStatus: {
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
  } as unknown as Prisma.TransactionClient;
}

describe("ProjectActivityPrismaRepository conflict retries", () => {
  it.each(["lead-count", "activity-update", "product-read"] as const)(
    "rejects a group move when retry after %s observes an attachment",
    async (boundary) => {
      const first = moveTransaction(boundary);
      const retry = moveTransaction("none", 1);
      const { prisma, transaction } = fakePrisma(first, retry);
      const repository = new ProjectActivityPrismaRepository(prisma);

      await expect(
        repository.update({
          id: ACTIVITY,
          name: "Release duty",
          groupId: GROUP_B,
          linkedProductIds: [],
          jiraAccounts: [],
        }),
      ).rejects.toBeInstanceOf(ProjectActivityConflictError);
      expect(transaction).toHaveBeenCalledTimes(2);
    },
  );

  it.each(["lead-read", "edge-upsert", "transaction-completion"] as const)(
    "rejects an attachment when retry after %s observes another group",
    async (boundary) => {
      const first = attachTransaction(GROUP_A, boundary);
      const retry = attachTransaction(GROUP_B, "none");
      const { prisma, transaction } = fakePrisma(
        first,
        retry,
        boundary === "transaction-completion",
      );
      const repository = new ProjectActivityPrismaRepository(prisma);

      await expect(
        repository.attachLead({ activityId: ACTIVITY, leadId: LEAD }),
      ).rejects.toBeInstanceOf(ProjectActivityConflictError);
      expect(transaction).toHaveBeenCalledTimes(2);
    },
  );

  it("bumps the affected draft versions when a lead is detached", async () => {
    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const tx = {
      report: {
        findMany: vi.fn().mockResolvedValue([{ id: "55555555-5555-4555-8555-555555555555" }]),
      },
      $executeRaw: vi.fn().mockResolvedValue(0),
      $queryRaw: vi.fn().mockResolvedValue([
        {
          id: "55555555-5555-4555-8555-555555555555",
          status: "draft",
          periodState: "open",
          periodStatus: "open",
          archived: false,
          autoPublished: false,
          autoArchived: false,
          publishedAt: null,
          publishedById: null,
          reopenedAt: null,
        },
      ]),
      projectActivityLead: {
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      reportSection: {
        findMany: vi.fn().mockResolvedValue([{ id: "section-1" }]),
        updateMany,
      },
      activityStatus: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
    } as unknown as Prisma.TransactionClient;
    const prisma = {
      $transaction: vi.fn((operation: TransactionOperation) => operation(tx)),
    } as unknown as PrismaService;
    const repository = new ProjectActivityPrismaRepository(prisma);

    await repository.detachLead({ activityId: ACTIVITY, leadId: LEAD });

    expect(updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["section-1"] } },
      data: { version: { increment: 1 } },
    });
  });

  it("does not provision submitted sections when attaching a lead", async () => {
    const reportSectionFindMany = vi
      .fn()
      .mockImplementation(({ where }: { where?: { status?: string } }) =>
        Promise.resolve(
          where?.status === "draft" ? [] : [{ id: "submitted-section", reportId: "report-1" }],
        ),
      );
    const createMany = vi.fn().mockResolvedValue({ count: 0 });
    const updateMany = vi.fn().mockResolvedValue({ count: 0 });
    const tx = {
      report: {
        findMany: vi.fn().mockResolvedValue([{ id: "report-1" }]),
      },
      $executeRaw: vi.fn().mockResolvedValue(0),
      $queryRaw: vi.fn().mockResolvedValue([
        {
          id: "report-1",
          status: "draft",
          periodState: "open",
          periodStatus: "open",
          archived: false,
          autoPublished: false,
          autoArchived: false,
          publishedAt: null,
          publishedById: null,
          reopenedAt: null,
        },
      ]),
      projectActivity: {
        findUnique: vi.fn().mockResolvedValue({
          groupId: GROUP_A,
          archived: false,
        }),
      },
      user: {
        findUnique: vi.fn().mockResolvedValue({
          role: "lead",
          reportingGroupId: GROUP_A,
        }),
      },
      projectActivityLead: { upsert: vi.fn().mockResolvedValue({}) },
      reportSection: { findMany: reportSectionFindMany, updateMany },
      activityStatus: { createMany },
    } as unknown as Prisma.TransactionClient;
    const prisma = {
      $transaction: vi.fn((operation: TransactionOperation) => operation(tx)),
    } as unknown as PrismaService;
    const repository = new ProjectActivityPrismaRepository(prisma);

    await repository.attachLead({ activityId: ACTIVITY, leadId: LEAD });

    expect(reportSectionFindMany).toHaveBeenCalledWith({
      where: {
        authorId: LEAD,
        reportId: { in: ["report-1"] },
        status: "draft",
      },
      select: { id: true, reportId: true },
    });
    expect(createMany).toHaveBeenCalledWith({
      data: [],
      skipDuplicates: true,
    });
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: { in: [] } },
      data: { version: { increment: 1 } },
    });
  });

  it("does not remove or version submitted sections when detaching a lead", async () => {
    const reportSectionFindMany = vi
      .fn()
      .mockImplementation(({ where }: { where?: { status?: string } }) =>
        Promise.resolve(where?.status === "draft" ? [] : [{ id: "submitted-section" }]),
      );
    const deleteMany = vi.fn().mockResolvedValue({ count: 0 });
    const updateMany = vi.fn().mockResolvedValue({ count: 0 });
    const tx = {
      report: {
        findMany: vi.fn().mockResolvedValue([{ id: "report-1" }]),
      },
      $executeRaw: vi.fn().mockResolvedValue(0),
      $queryRaw: vi.fn().mockResolvedValue([
        {
          id: "report-1",
          status: "draft",
          periodState: "open",
          periodStatus: "open",
          archived: false,
          autoPublished: false,
          autoArchived: false,
          publishedAt: null,
          publishedById: null,
          reopenedAt: null,
        },
      ]),
      projectActivityLead: {
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      reportSection: { findMany: reportSectionFindMany, updateMany },
      activityStatus: { deleteMany },
    } as unknown as Prisma.TransactionClient;
    const prisma = {
      $transaction: vi.fn((operation: TransactionOperation) => operation(tx)),
    } as unknown as PrismaService;
    const repository = new ProjectActivityPrismaRepository(prisma);

    await repository.detachLead({ activityId: ACTIVITY, leadId: LEAD });

    expect(reportSectionFindMany).toHaveBeenCalledWith({
      where: {
        authorId: LEAD,
        reportId: { in: ["report-1"] },
        status: "draft",
      },
      select: { id: true },
    });
    expect(deleteMany).toHaveBeenCalledWith({
      where: {
        activityId: ACTIVITY,
        reportSectionId: { in: [] },
      },
    });
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: { in: [] } },
      data: { version: { increment: 1 } },
    });
  });
});

const STALE_EXPECTED = new Date("2020-01-01T00:00:00.000Z");

function activityRow(archived = false) {
  return {
    id: ACTIVITY,
    name: "Release duty",
    groupId: GROUP_A,
    jiraAccounts: [],
    archived,
    updatedAt: new Date("2026-07-15T10:00:00.000Z"),
    leads: [],
    activityProducts: [],
  };
}

function staleUpdateTransaction(count: number) {
  const tx = {
    projectActivity: {
      findUnique: vi.fn().mockResolvedValue({ groupId: GROUP_A }),
      updateMany: vi.fn().mockResolvedValue({ count }),
      update: vi.fn().mockResolvedValue({ id: ACTIVITY }),
      findUniqueOrThrow: vi.fn().mockResolvedValue(activityRow()),
    },
    projectActivityProduct: {
      findMany: vi.fn().mockResolvedValue([]),
      deleteMany: vi.fn(),
      createMany: vi.fn(),
    },
  };
  return {
    tx,
    prisma: {
      $transaction: vi.fn((operation: (client: typeof tx) => Promise<unknown>) => operation(tx)),
    } as unknown as PrismaService,
  };
}

describe("ProjectActivityPrismaRepository — expectedUpdatedAt", () => {
  const updateInput = {
    id: ACTIVITY,
    name: "Release duty",
    groupId: GROUP_A,
    linkedProductIds: [],
    jiraAccounts: [],
    expectedUpdatedAt: STALE_EXPECTED,
  };

  it("rejects a stale activity edit before reconciling products", async () => {
    const { prisma, tx } = staleUpdateTransaction(0);
    const repository = new ProjectActivityPrismaRepository(prisma);

    await expect(repository.update(updateInput)).rejects.toMatchObject({
      name: "ProjectActivityConflictError",
      message: ADMIN_RECORD_CHANGED_MESSAGE,
    });

    expect(tx.projectActivity.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: ACTIVITY, updatedAt: STALE_EXPECTED },
      }),
    );
    expect(tx.projectActivity.update).not.toHaveBeenCalled();
    expect(tx.projectActivityProduct.findMany).not.toHaveBeenCalled();
  });

  it("updates the activity conditionally and returns the fresh version", async () => {
    const { prisma, tx } = staleUpdateTransaction(1);
    const repository = new ProjectActivityPrismaRepository(prisma);

    const updated = await repository.update({ ...updateInput, name: "Fresh name" });

    expect(updated.name).toBe("Release duty");
    expect(updated.updatedAt).toEqual(activityRow().updatedAt);
    const call = tx.projectActivity.updateMany.mock.calls[0]?.[0] as {
      where: { id: string; updatedAt: Date };
      data: { name: string; updatedAt: Date };
    };
    expect(call.where).toEqual({ id: ACTIVITY, updatedAt: STALE_EXPECTED });
    expect(call.data.name).toBe("Fresh name");
    expect(call.data.updatedAt.getTime()).toBeGreaterThan(STALE_EXPECTED.getTime());
    expect(tx.projectActivity.update).not.toHaveBeenCalled();
  });

  function staleArchiveTransaction(count: number) {
    const updateMany = vi
      .fn<
        (arg: {
          readonly where: { readonly id: string; readonly updatedAt: Date };
          readonly data: { readonly archived: boolean; readonly updatedAt: Date };
        }) => Promise<{ count: number }>
      >()
      .mockResolvedValue({ count });
    const tx = {
      projectActivity: {
        updateMany,
        findUniqueOrThrow: vi.fn().mockResolvedValue(activityRow(true)),
      },
    };
    return {
      tx,
      prisma: {
        $transaction: vi.fn((operation: (client: typeof tx) => Promise<unknown>) => operation(tx)),
      } as unknown as PrismaService,
    };
  }

  it("rejects a stale archive and accepts a matching version", async () => {
    const stale = staleArchiveTransaction(0);
    const repository = new ProjectActivityPrismaRepository(stale.prisma);

    await expect(repository.setArchived(ACTIVITY, true, STALE_EXPECTED)).rejects.toBeInstanceOf(
      ProjectActivityConflictError,
    );
    expect(stale.tx.projectActivity.findUniqueOrThrow).not.toHaveBeenCalled();

    const fresh = staleArchiveTransaction(1);
    const freshRepository = new ProjectActivityPrismaRepository(fresh.prisma);
    const archived = await freshRepository.setArchived(ACTIVITY, true, STALE_EXPECTED);

    expect(archived.archived).toBe(true);
    const call = expectDefined(fresh.tx.projectActivity.updateMany.mock.calls[0]?.[0]);
    expect(call.where).toEqual({ id: ACTIVITY, updatedAt: STALE_EXPECTED });
    expect(call.data.archived).toBe(true);
    expect(call.data.updatedAt.getTime()).toBeGreaterThan(STALE_EXPECTED.getTime());
  });
});
