import { ADMIN_RECORD_CHANGED_MESSAGE } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../../infrastructure/prisma/prisma.service";
import { expectDefined } from "../../../../test-utils/expect-defined.js";
import {
  activateUser,
  deactivateUser,
  removeProject,
  upsertProject,
  upsertUser,
} from "../../admin-entity-write.queries";
import { AdminRecordChangedError } from "../../admin-errors";
import { archiveReportingGroup, saveReportingGroup } from "../../admin-group.queries";
import {
  AdminProjectNotFoundError,
  AdminReportingGroupNotFoundError,
  AdminUserNotFoundError,
} from "../../admin-reopen-request-lifecycle/admin-shared";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const GROUP_ID = "22222222-2222-4222-8222-222222222222";
const PROJECT_ID = "33333333-3333-4333-8333-333333333333";
const LEAD_ID = "44444444-4444-4444-8444-444444444444";
const EXPECTED = new Date("2020-01-01T00:00:00.000Z");

function expectNewerUpdatedAt(value: unknown): void {
  expect(value).toBeInstanceOf(Date);
  expect((value as Date).getTime()).toBeGreaterThan(EXPECTED.getTime());
}

function transactionPrisma(tx: unknown): PrismaService {
  return {
    $transaction: vi.fn((run: (client: unknown) => Promise<unknown>) => run(tx)),
  } as unknown as PrismaService;
}

const USER_BASE = {
  id: USER_ID,
  email: "lead@test.local",
  name: "Lead",
  lastName: "Lead",
  firstName: "Lead",
  middleName: null,
  position: null,
  role: "lead" as const,
  reportingGroupId: GROUP_ID,
  isActive: true,
};

function userTransaction(count: number) {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: "another-admin" }, { id: USER_ID }]),
    project: { findMany: vi.fn().mockResolvedValue([]) },
    reportingGroup: { findMany: vi.fn().mockResolvedValue([]) },
    user: {
      updateMany: vi.fn().mockResolvedValue({ count }),
      upsert: vi.fn().mockResolvedValue({}),
      findUnique: vi.fn().mockResolvedValue({ id: USER_ID }),
    },
  };
  return { prisma: transactionPrisma(tx), tx };
}

describe("upsertUser — expectedUpdatedAt", () => {
  it("refuses a stale user edit with the stable conflict and writes nothing", async () => {
    const { prisma, tx } = userTransaction(0);

    await expect(
      upsertUser(prisma, {
        ...USER_BASE,
        lastName: "Stale",
        expectedUpdatedAt: EXPECTED,
      }),
    ).rejects.toMatchObject({
      name: "AdminRecordChangedError",
      message: ADMIN_RECORD_CHANGED_MESSAGE,
    });

    expect(tx.user.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: USER_ID, updatedAt: EXPECTED } }),
    );
    expect(tx.user.upsert).not.toHaveBeenCalled();
  });

  it("writes the user on a matching updatedAt in one conditional update", async () => {
    const { prisma, tx } = userTransaction(1);

    await upsertUser(prisma, {
      ...USER_BASE,
      lastName: "Fresh",
      expectedUpdatedAt: EXPECTED,
    });

    const call = tx.user.updateMany.mock.calls[0]?.[0] as {
      where: { id: string; updatedAt: Date };
      data: { lastName: string; updatedAt: Date; samlId?: string };
    };
    expect(call.where).toEqual({ id: USER_ID, updatedAt: EXPECTED });
    expect(call.data.lastName).toBe("Fresh");
    expect(call.data.samlId).toBeUndefined();
    expectNewerUpdatedAt(call.data.updatedAt);
    expect(tx.user.upsert).not.toHaveBeenCalled();
  });

  it("keeps the legacy upsert when an old form sends no version field", async () => {
    const { prisma, tx } = userTransaction(0);

    await upsertUser(prisma, USER_BASE);

    expect(tx.user.updateMany).not.toHaveBeenCalled();
    expect(tx.user.upsert).toHaveBeenCalledOnce();
  });
});

function deactivationTransaction(count: number, exists: boolean) {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: "another-admin" }, { id: "third-admin" }]),
    user: {
      updateMany: vi.fn().mockResolvedValue({ count }),
      update: vi.fn().mockResolvedValue({}),
      findUnique: vi.fn().mockResolvedValue(exists ? { id: USER_ID } : null),
    },
  };
  return { prisma: transactionPrisma(tx), tx };
}

describe("deactivateUser and activateUser — expectedUpdatedAt", () => {
  it("refuses a stale deactivation and a vanished user distinctly", async () => {
    const stale = deactivationTransaction(0, true);

    await expect(deactivateUser(stale.prisma, USER_ID, EXPECTED)).rejects.toBeInstanceOf(
      AdminRecordChangedError,
    );

    const missing = deactivationTransaction(0, false);

    await expect(deactivateUser(missing.prisma, USER_ID, EXPECTED)).rejects.toBeInstanceOf(
      AdminUserNotFoundError,
    );
  });

  it("deactivates on a matching updatedAt", async () => {
    const { prisma, tx } = deactivationTransaction(1, true);

    await deactivateUser(prisma, USER_ID, EXPECTED);

    const call = tx.user.updateMany.mock.calls[0]?.[0] as {
      where: { id: string; updatedAt: Date };
      data: { isActive: boolean; updatedAt: Date };
    };
    expect(call.where).toEqual({ id: USER_ID, updatedAt: EXPECTED });
    expect(call.data.isActive).toBe(false);
    expectNewerUpdatedAt(call.data.updatedAt);
  });

  it("activates only on a matching updatedAt and reports stale or missing rows", async () => {
    interface ActivationCall {
      readonly where: { readonly id: string; readonly updatedAt: Date };
      readonly data: { readonly isActive: boolean; readonly updatedAt: Date };
    }
    const updateMany = vi
      .fn<(arg: ActivationCall) => Promise<{ count: number }>>()
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    const findUnique = vi.fn().mockResolvedValueOnce({ id: USER_ID });
    const prisma = { user: { updateMany, findUnique } } as unknown as PrismaService;

    await activateUser(prisma, USER_ID, EXPECTED);
    const call = expectDefined(updateMany.mock.calls[0]?.[0]);
    expect(call.where).toEqual({ id: USER_ID, updatedAt: EXPECTED });
    expect(call.data.isActive).toBe(true);
    expectNewerUpdatedAt(call.data.updatedAt);

    await expect(activateUser(prisma, USER_ID, EXPECTED)).rejects.toBeInstanceOf(
      AdminRecordChangedError,
    );
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: USER_ID },
      select: { id: true },
    });
  });
});

const GROUP_ROW = {
  id: GROUP_ID,
  name: "Renamed Group",
  description: null,
  archived: false,
  headUserId: null,
  updatedAt: new Date("2026-07-15T10:00:00.000Z"),
};

function groupSaveTransaction(count: number) {
  const tx = {
    reportingGroup: {
      updateMany: vi.fn().mockResolvedValue({ count }),
      findUniqueOrThrow: vi.fn().mockResolvedValue(GROUP_ROW),
      upsert: vi.fn().mockResolvedValue(GROUP_ROW),
    },
  };
  return { prisma: transactionPrisma(tx), tx };
}

describe("saveReportingGroup — expectedUpdatedAt", () => {
  it("refuses a stale group edit and returns the fresh row on a match", async () => {
    const stale = groupSaveTransaction(0);

    await expect(
      saveReportingGroup(stale.prisma, {
        id: GROUP_ID,
        name: "Renamed Group",
        archived: false,
        expectedUpdatedAt: EXPECTED,
      }),
    ).rejects.toBeInstanceOf(AdminRecordChangedError);
    expect(stale.tx.reportingGroup.upsert).not.toHaveBeenCalled();

    const fresh = groupSaveTransaction(1);
    const saved = await saveReportingGroup(fresh.prisma, {
      id: GROUP_ID,
      name: "Renamed Group",
      archived: false,
      expectedUpdatedAt: EXPECTED,
    });

    expect(saved.name).toBe("Renamed Group");
    const call = fresh.tx.reportingGroup.updateMany.mock.calls[0]?.[0] as {
      where: { id: string; updatedAt: Date };
      data: { updatedAt: Date; name: string };
    };
    expect(call.where).toEqual({ id: GROUP_ID, updatedAt: EXPECTED });
    expect(call.data.name).toBe("Renamed Group");
    expectNewerUpdatedAt(call.data.updatedAt);
    expect(fresh.tx.reportingGroup.upsert).not.toHaveBeenCalled();
  });
});

function groupArchiveTransaction(count: number, exists: "present" | "absent") {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([]),
    reportingGroup: {
      findMany: vi.fn().mockResolvedValue([{ id: GROUP_ID }, { id: "other-group" }]),
      updateMany: vi.fn().mockResolvedValue({ count }),
      findUnique: vi.fn().mockResolvedValue(exists === "present" ? { id: GROUP_ID } : null),
      findUniqueOrThrow: vi.fn().mockResolvedValue({ ...GROUP_ROW, archived: true }),
      update: vi.fn().mockResolvedValue({ ...GROUP_ROW, archived: true }),
    },
  };
  return { prisma: transactionPrisma(tx), tx };
}

describe("archiveReportingGroup — expectedUpdatedAt", () => {
  it("refuses a stale archive, reports a missing group, and accepts a match", async () => {
    const stale = groupArchiveTransaction(0, "present");
    await expect(archiveReportingGroup(stale.prisma, GROUP_ID, EXPECTED)).rejects.toBeInstanceOf(
      AdminRecordChangedError,
    );

    const missing = groupArchiveTransaction(0, "absent");
    await expect(archiveReportingGroup(missing.prisma, GROUP_ID, EXPECTED)).rejects.toBeInstanceOf(
      AdminReportingGroupNotFoundError,
    );

    const fresh = groupArchiveTransaction(1, "present");
    const archived = await archiveReportingGroup(fresh.prisma, GROUP_ID, EXPECTED);
    expect(archived.archived).toBe(true);
    const call = fresh.tx.reportingGroup.updateMany.mock.calls[0]?.[0] as {
      where: { id: string; updatedAt: Date };
      data: { archived: boolean; updatedAt: Date };
    };
    expect(call.where).toEqual({ id: GROUP_ID, updatedAt: EXPECTED });
    expect(call.data.archived).toBe(true);
    expectNewerUpdatedAt(call.data.updatedAt);
  });
});

function projectTransaction(count: number) {
  const tx = {
    $executeRaw: vi.fn().mockResolvedValue(0),
    $queryRaw: vi.fn().mockResolvedValue([{ id: LEAD_ID }]),
    report: { findMany: vi.fn().mockResolvedValue([]) },
    project: {
      findUnique: vi.fn().mockResolvedValue({ groupId: GROUP_ID, leads: [{ leadId: LEAD_ID }] }),
      updateMany: vi.fn().mockResolvedValue({ count }),
      upsert: vi.fn().mockResolvedValue({}),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue({
        role: "lead",
        reportingGroupId: GROUP_ID,
        isActive: true,
      }),
    },
    projectLead: { create: vi.fn(), delete: vi.fn() },
  };
  return { prisma: transactionPrisma(tx), tx };
}

const PROJECT_BASE = {
  id: PROJECT_ID,
  name: "Fresh Product",
  archived: false,
  leadId: LEAD_ID,
  leadName: "Lead Name",
};

describe("upsertProject — expectedUpdatedAt", () => {
  it.each([0, 1])(
    "keeps all assignments during a versioned rename (%i matching rows)",
    async (count) => {
      const { prisma, tx } = projectTransaction(count);
      const edit = upsertProject(prisma, {
        id: PROJECT_ID,
        name: "New title",
        archived: false,
        keepLeads: true,
        expectedUpdatedAt: EXPECTED,
      });
      if (count === 0) await expect(edit).rejects.toBeInstanceOf(AdminRecordChangedError);
      else await expect(edit).resolves.toBeUndefined();
      expect(tx.project.updateMany).toHaveBeenCalledWith({
        where: { id: PROJECT_ID, updatedAt: EXPECTED },
        data: { name: "New title", archived: false, updatedAt: expect.any(Date) as unknown },
      });
      expect(tx.project.upsert).not.toHaveBeenCalled();
      expect(tx.projectLead.create).not.toHaveBeenCalled();
      expect(tx.projectLead.delete).not.toHaveBeenCalled();
      expect(tx.report.findMany).not.toHaveBeenCalled();
    },
  );

  it("refuses a stale product edit and writes nothing", async () => {
    const { prisma, tx } = projectTransaction(0);

    await expect(
      upsertProject(prisma, { ...PROJECT_BASE, expectedUpdatedAt: EXPECTED }),
    ).rejects.toBeInstanceOf(AdminRecordChangedError);

    const call = tx.project.updateMany.mock.calls[0]?.[0] as {
      where: { id: string; updatedAt: Date };
      data: Record<string, unknown>;
    };
    expect(call.where).toEqual({ id: PROJECT_ID, updatedAt: EXPECTED });
    expect(call.data).not.toHaveProperty("leadName");
    expectNewerUpdatedAt(call.data.updatedAt);
    expect(tx.project.upsert).not.toHaveBeenCalled();
    expect(tx.projectLead.create).not.toHaveBeenCalled();
    expect(tx.projectLead.delete).not.toHaveBeenCalled();
  });

  it("changes just the previous lead after the version matches", async () => {
    const { prisma, tx } = projectTransaction(1);
    const leadId = crypto.randomUUID();
    await upsertProject(prisma, { ...PROJECT_BASE, leadId, expectedUpdatedAt: EXPECTED });
    expect(tx.projectLead.delete).toHaveBeenCalledWith({
      where: { projectId_leadId: { projectId: PROJECT_ID, leadId: LEAD_ID } },
    });
    expect(tx.projectLead.create).toHaveBeenCalledWith({ data: { projectId: PROJECT_ID, leadId } });
  });

  it("writes the product on a matching updatedAt", async () => {
    const { prisma, tx } = projectTransaction(1);

    await upsertProject(prisma, { ...PROJECT_BASE, expectedUpdatedAt: EXPECTED });

    expect(tx.project.updateMany).toHaveBeenCalledOnce();
    expect(tx.project.upsert).not.toHaveBeenCalled();
    expect(tx.projectLead.create).not.toHaveBeenCalled();
    expect(tx.projectLead.delete).not.toHaveBeenCalled();
  });
});

describe("removeProject — expectedUpdatedAt", () => {
  interface ArchiveCall {
    readonly where: { readonly id: string; readonly updatedAt: Date };
    readonly data: { readonly archived: boolean; readonly updatedAt: Date };
  }

  function archivePrisma(count: number, exists: boolean) {
    const updateMany = vi
      .fn<(arg: ArchiveCall) => Promise<{ count: number }>>()
      .mockResolvedValue({ count });
    const prisma = {
      project: {
        updateMany,
        findUnique: vi.fn().mockResolvedValue(exists ? { id: PROJECT_ID } : null),
        update: vi.fn().mockResolvedValue({}),
      },
    } as unknown as PrismaService;
    return { prisma, updateMany };
  }

  it("refuses a stale archive and reports a missing product", async () => {
    await expect(
      removeProject(archivePrisma(0, true).prisma, PROJECT_ID, EXPECTED),
    ).rejects.toBeInstanceOf(AdminRecordChangedError);
    await expect(
      removeProject(archivePrisma(0, false).prisma, PROJECT_ID, EXPECTED),
    ).rejects.toBeInstanceOf(AdminProjectNotFoundError);
  });

  it("archives on a matching updatedAt in one conditional update", async () => {
    const { prisma, updateMany } = archivePrisma(1, true);

    await removeProject(prisma, PROJECT_ID, EXPECTED);

    const call = expectDefined(updateMany.mock.calls[0]?.[0]);
    expect(call.where).toEqual({ id: PROJECT_ID, updatedAt: EXPECTED });
    expect(call.data.archived).toBe(true);
    expectNewerUpdatedAt(call.data.updatedAt);
  });
});
