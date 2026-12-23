import type { UserSession } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { LeadFormConstraintError } from "../../report-sections/index.js";
import { AdminReopenRequestNotFoundError } from "../admin-reopen-request-lifecycle/admin-shared";
import { AdminPrismaRepository } from "./admin.prisma-repository";

describe("AdminPrismaRepository — reopen-request lifecycle", () => {
  const editableGate = () =>
    vi.fn(() =>
      Promise.resolve([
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
    );
  const headSession: UserSession = {
    userId: "head-1",
    email: "head@test.local",
    name: "Head",
    role: "head",
    reportingGroupId: "group-1",
    viewerGroupAccess: ["group-1"],
    activeReportId: null,
    activeReportSectionId: null,
  };
  const adminSession: UserSession = { ...headSession, role: "admin" };

  it("listReopenRequests scopes a head to its own group", async () => {
    const findMany = vi.fn<(args: unknown) => Promise<unknown[]>>(() => Promise.resolve([]));
    const repo = new AdminPrismaRepository({
      reopenRequest: { findMany },
    } as unknown as PrismaService);

    await repo.listReopenRequests({
      status: "pending",
      limit: 50,
      session: headSession,
    });

    const call = findMany.mock.calls[0]?.[0] as { where?: unknown };
    expect(call.where).toEqual({
      status: "pending",
      reportSection: { author: { reportingGroupId: { in: ["group-1"] } } },
    });
  });

  it("listReopenRequests is global ({} scope) for admin", async () => {
    const findMany = vi.fn<(args: unknown) => Promise<unknown[]>>(() => Promise.resolve([]));
    const repo = new AdminPrismaRepository({
      reopenRequest: { findMany },
    } as unknown as PrismaService);

    await repo.listReopenRequests({
      status: "pending",
      limit: 50,
      session: adminSession,
    });

    const call = findMany.mock.calls[0]?.[0] as { where?: unknown };
    expect(call.where).toEqual({
      status: "pending",
      reportSection: {},
    });
  });

  it("listReopenRequests: status='all' drops the status filter", async () => {
    const findMany = vi.fn<(args: unknown) => Promise<unknown[]>>(() => Promise.resolve([]));
    const repo = new AdminPrismaRepository({
      reopenRequest: { findMany },
    } as unknown as PrismaService);

    await repo.listReopenRequests({
      status: "all",
      limit: 50,
      session: adminSession,
    });

    const call = findMany.mock.calls[0]?.[0] as { where?: unknown };
    expect(call.where).toEqual({ reportSection: {} });
  });

  it("continues below a compound cursor without looking up its anchor row", async () => {
    const findMany = vi.fn<(args: unknown) => Promise<unknown[]>>(() => Promise.resolve([]));
    const repo = new AdminPrismaRepository({
      reopenRequest: { findMany },
    } as unknown as PrismaService);
    const cursor = {
      id: "11111111-1111-4111-8111-111111111111",
      createdAt: "2026-09-06T08:30:00.000Z",
    };

    await repo.listReopenRequests({
      status: "approved",
      limit: 25,
      cursor,
      session: adminSession,
    });

    const call = findMany.mock.calls[0]?.[0] as {
      where?: unknown;
      orderBy?: unknown;
      take?: unknown;
    };
    const cursorDate = new Date(cursor.createdAt);
    expect(call).toMatchObject({
      where: {
        status: "approved",
        reportSection: {},
        AND: [
          {
            OR: [
              { createdAt: { lt: cursorDate } },
              { createdAt: cursorDate, id: { lt: cursor.id } },
            ],
          },
        ],
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 26,
    });
    expect(findMany).toHaveBeenCalledTimes(1);
  });

  it("applies case-insensitive rendered-field search in where before the probe take", async () => {
    const findMany = vi.fn<(args: unknown) => Promise<unknown[]>>(() => Promise.resolve([]));
    const repo = new AdminPrismaRepository({
      reopenRequest: { findMany },
    } as unknown as PrismaService);

    await repo.listReopenRequests({
      status: "all",
      limit: 2,
      search: "Weekly 36",
      session: adminSession,
    });

    const call = findMany.mock.calls[0]?.[0] as {
      where?: unknown;
      take?: unknown;
    };
    expect(call.where).toEqual({
      reportSection: {},
      AND: [
        {
          OR: [
            {
              requestedBy: {
                name: { contains: "Weekly 36", mode: "insensitive" },
              },
            },
            {
              requestedBy: {
                email: { contains: "Weekly 36", mode: "insensitive" },
              },
            },
            {
              reportSection: {
                report: {
                  weekLabel: {
                    contains: "Weekly 36",
                    mode: "insensitive",
                  },
                },
              },
            },
            {
              reason: { contains: "Weekly 36", mode: "insensitive" },
            },
            {
              reviewNote: { contains: "Weekly 36", mode: "insensitive" },
            },
          ],
        },
      ],
    });
    expect(call.take).toBe(3);
  });

  it("countPendingReopenRequests scopes a head to its own group", async () => {
    const count = vi.fn(() => Promise.resolve(2));
    const repo = new AdminPrismaRepository({
      reopenRequest: { count },
    } as unknown as PrismaService);

    await expect(repo.countPendingReopenRequests(headSession)).resolves.toBe(2);
    expect(count).toHaveBeenCalledWith({
      where: {
        status: "pending",
        reportSection: { author: { reportingGroupId: { in: ["group-1"] } } },
      },
    });
  });

  it("decideReopenRequest re-checks group scope INSIDE the decision transaction", async () => {
    // An initially out-of-scope request is rejected before locks or writes.
    const tx = {
      user: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            isActive: true,
            role: "head",
            reportingGroupId: "group-1",
          }),
        ),
      },
      $queryRaw: editableGate(),
      reopenRequest: {
        findFirst: vi.fn(() => Promise.resolve(null)),
        updateMany: vi.fn(() => Promise.resolve({ count: 1 })),
      },
      reportSection: {
        updateMany: vi.fn(() => Promise.resolve({ count: 1 })),
      },
    };
    const $transaction = vi.fn((cb: (t: typeof tx) => unknown) => Promise.resolve(cb(tx)));
    const repo = new AdminPrismaRepository({
      $transaction,
    } as unknown as PrismaService);

    await expect(
      repo.decideReopenRequest({
        id: "req-1",
        decision: "approved",
        reviewNote: null,
        decidedBy: "head-1",
        session: headSession,
      }),
    ).rejects.toBeInstanceOf(AdminReopenRequestNotFoundError);

    expect($transaction).toHaveBeenCalledOnce();
    expect(tx.reopenRequest.findFirst).toHaveBeenCalledWith({
      where: {
        id: "req-1",
        reportSection: {
          author: { reportingGroupId: { in: ["group-1"] } },
        },
      },
      select: {
        id: true,
        reportSectionId: true,
        reportSection: { select: { authorId: true } },
      },
    });
    expect(tx.reopenRequest.updateMany).not.toHaveBeenCalled();
    expect(tx.reportSection.updateMany).not.toHaveBeenCalled();
  });

  it("decideReopenRequest: a loser of a concurrent decision reports already-processed", async () => {
    const tx = {
      user: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            isActive: true,
            role: "head",
            reportingGroupId: "group-1",
          }),
        ),
      },
      $queryRaw: editableGate(),
      reopenRequest: {
        findFirst: vi.fn(() =>
          Promise.resolve({
            id: "req-1",
            reportSectionId: "sec-1",
            reportSection: { authorId: "lead-1" },
          }),
        ),
        updateMany: vi.fn(() => Promise.resolve({ count: 0 })),
      },
    };
    const repo = new AdminPrismaRepository({
      $transaction: vi.fn((cb: (t: typeof tx) => unknown) => Promise.resolve(cb(tx))),
    } as unknown as PrismaService);

    await expect(
      repo.decideReopenRequest({
        id: "req-1",
        decision: "approved",
        reviewNote: null,
        decidedBy: "head-1",
        session: headSession,
      }),
    ).resolves.toEqual({ kind: "already-processed" });
  });

  it("decideReopenRequest: a winning approve flips the section", async () => {
    const tx = {
      user: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            isActive: true,
            role: "head",
            reportingGroupId: "group-1",
          }),
        ),
      },
      $queryRaw: editableGate(),
      reopenRequest: {
        findFirst: vi.fn(() =>
          Promise.resolve({
            id: "req-1",
            reportSectionId: "sec-1",
            reportSection: { authorId: "lead-1" },
          }),
        ),
        updateMany: vi.fn(() => Promise.resolve({ count: 1 })),
      },
      reportSection: {
        updateMany: vi.fn(() => Promise.resolve({ count: 1 })),
      },
    };
    const repo = new AdminPrismaRepository({
      $transaction: vi.fn((cb: (t: typeof tx) => unknown) => Promise.resolve(cb(tx))),
    } as unknown as PrismaService);

    await expect(
      repo.decideReopenRequest({
        id: "req-1",
        decision: "approved",
        reviewNote: null,
        decidedBy: "head-1",
        session: headSession,
      }),
    ).resolves.toEqual({ kind: "decided", decision: "approved" });
    expect(tx.reportSection.updateMany).toHaveBeenCalledWith({
      where: { id: "sec-1", status: "submitted" },
      data: expect.objectContaining({ status: "draft" }) as unknown,
    });
  });

  it("decideReopenRequest: publish wins before approval and no row changes", async () => {
    const tx = {
      user: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            isActive: true,
            role: "head",
            reportingGroupId: "group-1",
          }),
        ),
      },
      $queryRaw: vi.fn(() =>
        Promise.resolve([
          {
            id: "report-1",
            status: "published",
            periodState: "published",
            periodStatus: "published",
            archived: false,
            autoPublished: false,
            autoArchived: false,
            publishedAt: new Date("2026-08-31T08:00:00.000Z"),
            publishedById: "99999999-9999-4999-8999-999999999999",
            reopenedAt: null,
          },
        ]),
      ),
      reopenRequest: {
        findFirst: vi.fn(() =>
          Promise.resolve({
            id: "req-1",
            reportSectionId: "sec-1",
            reportSection: { authorId: "lead-1" },
          }),
        ),
        updateMany: vi.fn(() => Promise.resolve({ count: 1 })),
      },
      reportSection: {
        updateMany: vi.fn(() => Promise.resolve({ count: 1 })),
      },
    };
    const repo = new AdminPrismaRepository({
      $transaction: vi.fn((cb: (t: typeof tx) => unknown) => Promise.resolve(cb(tx))),
    } as unknown as PrismaService);

    await expect(
      repo.decideReopenRequest({
        id: "req-1",
        decision: "approved",
        reviewNote: null,
        decidedBy: "head-1",
        session: headSession,
      }),
    ).rejects.toBeInstanceOf(LeadFormConstraintError);
    expect(tx.reopenRequest.updateMany).not.toHaveBeenCalled();
    expect(tx.reportSection.updateMany).not.toHaveBeenCalled();
  });

  it("decideReopenRequest: a stale approve auto-closes to rejected", async () => {
    const tx = {
      user: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            isActive: true,
            role: "head",
            reportingGroupId: "group-1",
          }),
        ),
      },
      $queryRaw: editableGate(),
      reopenRequest: {
        findFirst: vi.fn(() =>
          Promise.resolve({
            id: "req-1",
            reportSectionId: "sec-1",
            reportSection: { authorId: "lead-1" },
          }),
        ),
        updateMany: vi.fn(() => Promise.resolve({ count: 1 })),
        update: vi.fn(() => Promise.resolve({})),
      },
      reportSection: {
        updateMany: vi.fn(() => Promise.resolve({ count: 0 })),
      },
    };
    const repo = new AdminPrismaRepository({
      $transaction: vi.fn((cb: (t: typeof tx) => unknown) => Promise.resolve(cb(tx))),
    } as unknown as PrismaService);

    await expect(
      repo.decideReopenRequest({
        id: "req-1",
        decision: "approved",
        reviewNote: null,
        decidedBy: "head-1",
        session: headSession,
      }),
    ).resolves.toEqual({ kind: "stale" });
    expect(tx.reopenRequest.update).toHaveBeenCalledTimes(1);
  });

  it("decideReopenRequest: a reject skips the section flip entirely", async () => {
    const tx = {
      user: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            isActive: true,
            role: "head",
            reportingGroupId: "group-1",
          }),
        ),
      },
      $queryRaw: editableGate(),
      reopenRequest: {
        findFirst: vi.fn(() =>
          Promise.resolve({
            id: "req-1",
            reportSectionId: "sec-1",
            reportSection: { authorId: "lead-1" },
          }),
        ),
        updateMany: vi.fn(() => Promise.resolve({ count: 1 })),
      },
      reportSection: {
        updateMany: vi.fn(() => Promise.resolve({ count: 1 })),
      },
    };
    const repo = new AdminPrismaRepository({
      $transaction: vi.fn((cb: (t: typeof tx) => unknown) => Promise.resolve(cb(tx))),
    } as unknown as PrismaService);

    await expect(
      repo.decideReopenRequest({
        id: "req-1",
        decision: "rejected",
        reviewNote: null,
        decidedBy: "head-1",
        session: headSession,
      }),
    ).resolves.toEqual({ kind: "decided", decision: "rejected" });
    expect(tx.reportSection.updateMany).not.toHaveBeenCalled();
  });
});
