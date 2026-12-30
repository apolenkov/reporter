import { Prisma } from "@prisma/client";
import { rejectWith } from "@weeklyreport/shared/test-utils";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { AdminStageAssignmentNotFoundError } from "../admin-errors";
import { AdminPrismaRepository } from "./admin.prisma-repository";

// StageAssignment DML joins the save/carry-over serialization lane: the
// status-graph advisory lock, then every editable Report row in stable id
// order, then the mutation. A compound-key P2002 recovery must reopen that
// whole sequence in a fresh transaction — never write inside the aborted one.
describe("AdminPrismaRepository — stage-assignment write serialization", () => {
  const ASSIGNMENT_ID = "a0000000-0000-4000-a000-000000000401";
  const INPUT = {
    userId: "a0000000-0000-4000-a000-000000000101",
    stageId: "a0000000-0000-4000-a000-000000000701",
    projectId: "a0000000-0000-4000-a000-000000000201",
  };
  const ROW = {
    id: ASSIGNMENT_ID,
    userId: INPUT.userId,
    stageId: INPUT.stageId,
    projectId: INPUT.projectId,
    stage: { name: "Development" },
    user: { name: "Test Lead 1" },
  };
  const PARSED = {
    id: ASSIGNMENT_ID,
    userId: INPUT.userId,
    stageId: INPUT.stageId,
    projectId: INPUT.projectId,
    stageName: "Development",
    userName: "Test Lead 1",
  };
  const COMPOUND_WHERE = {
    stageId_projectId: { stageId: INPUT.stageId, projectId: INPUT.projectId },
  };
  const RELATIONS = {
    stage: { select: { name: true } },
    user: { select: { name: true } },
  };
  const editableRow = (id: string) => ({
    id,
    status: "draft",
    periodState: "open",
    periodStatus: "open",
    archived: false,
    autoPublished: false,
    autoArchived: false,
    publishedAt: null,
    publishedById: null,
    reopenedAt: null,
  });

  interface TxStubs {
    readonly stageAssignment: Record<string, ReturnType<typeof vi.fn>>;
    readonly reportGate?: Promise<unknown[]>;
  }

  function lockedTx(
    events: string[],
    candidateIds: readonly string[],
    { stageAssignment, reportGate }: TxStubs,
  ) {
    return {
      // lockStatusGraph's advisory xact lock runs through $executeRaw.
      $executeRaw: vi.fn(() => {
        events.push("status-graph-lock");
        return Promise.resolve(0);
      }),
      report: {
        findMany: vi.fn(() => {
          events.push("editable-scan");
          return Promise.resolve(candidateIds.map((id) => ({ id })));
        }),
      },
      $queryRaw: vi.fn((sql: TemplateStringsArray, id: string) => {
        if (id === INPUT.userId || id === INPUT.projectId) {
          events.push(sql.join("?").includes("FOR SHARE") ? `share:${id}` : `read:${id}`);
          return id === INPUT.userId
            ? Promise.resolve([{ role: "lead", isActive: true, reportingGroupId: "group" }])
            : Promise.resolve([{ groupId: "group" }]);
        }
        events.push(`report-lock:${id}`);
        return reportGate ?? Promise.resolve([editableRow(id)]);
      }),
      reportSection: {
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      projectStatus: { createMany: vi.fn() },
      stageAssignment,
    };
  }

  function prismaForTransactions(txs: readonly ReturnType<typeof lockedTx>[]) {
    const queue = [...txs];
    const $transaction = vi.fn((run: (client: unknown) => Promise<unknown>) => {
      const tx = queue.shift();
      if (tx === undefined) {
        return Promise.reject(new Error("unexpected extra transaction"));
      }
      return run(tx);
    });
    return {
      prisma: {
        $transaction,
        // The pre-serialization code path writes through the bare client;
        // sharing the primary spies keeps the RED signal on the ordering
        // assertions instead of an early TypeError.
        stageAssignment: txs[0]?.stageAssignment,
      } as unknown as PrismaService,
      $transaction,
    };
  }

  const flushResolvedLocks = () => new Promise<void>((resolve) => setImmediate(resolve));

  it("saveStageAssignment holds the upsert until the editable-report locks resolve", async () => {
    const events: string[] = [];
    const upsert = vi.fn(() => {
      events.push("upsert");
      return Promise.resolve(ROW);
    });
    const gate = Promise.withResolvers<unknown[]>();
    const tx = lockedTx(events, ["report-1"], {
      stageAssignment: { upsert },
      reportGate: gate.promise,
    });
    const { prisma, $transaction } = prismaForTransactions([tx]);
    const repo = new AdminPrismaRepository(prisma);

    const pending = repo.saveStageAssignment(INPUT);
    // Observe settlement up front so a failing ordering assertion cannot
    // leave the call's rejection unhandled.
    void pending.catch(() => undefined);
    try {
      await flushResolvedLocks();

      expect(events).toEqual(["status-graph-lock", "editable-scan", "report-lock:report-1"]);
      expect(upsert).not.toHaveBeenCalled();
    } finally {
      gate.resolve([editableRow("report-1")]);
    }

    await expect(pending).resolves.toEqual(PARSED);
    expect(events).toEqual([
      "status-graph-lock",
      "editable-scan",
      "report-lock:report-1",
      `share:${INPUT.userId}`,
      `share:${INPUT.projectId}`,
      "upsert",
    ]);
    expect(upsert).toHaveBeenCalledWith({
      where: COMPOUND_WHERE,
      create: INPUT,
      update: { userId: INPUT.userId },
      include: RELATIONS,
    });
    expect($transaction).toHaveBeenCalledTimes(1);
  });

  it("saveStageAssignment locks every editable report in the stable scan order", async () => {
    const events: string[] = [];
    const upsert = vi.fn(() => {
      events.push("upsert");
      return Promise.resolve(ROW);
    });
    const tx = lockedTx(events, ["report-a", "report-b"], { stageAssignment: { upsert } });
    const repo = new AdminPrismaRepository(prismaForTransactions([tx]).prisma);

    await expect(repo.saveStageAssignment(INPUT)).resolves.toEqual(PARSED);

    expect(events).toEqual([
      "status-graph-lock",
      "editable-scan",
      "report-lock:report-a",
      "report-lock:report-b",
      `share:${INPUT.userId}`,
      `share:${INPUT.projectId}`,
      "upsert",
    ]);
  });

  it("deleteStageAssignment holds the delete until the editable-report locks resolve", async () => {
    const events: string[] = [];
    const deleteRow = vi.fn(() => {
      events.push("delete");
      return Promise.resolve(ROW);
    });
    const gate = Promise.withResolvers<unknown[]>();
    const tx = lockedTx(events, ["report-1"], {
      stageAssignment: { delete: deleteRow },
      reportGate: gate.promise,
    });
    const repo = new AdminPrismaRepository(prismaForTransactions([tx]).prisma);

    const pending = repo.deleteStageAssignment(ASSIGNMENT_ID);
    void pending.catch(() => undefined);
    try {
      await flushResolvedLocks();

      expect(deleteRow).not.toHaveBeenCalled();
    } finally {
      gate.resolve([editableRow("report-1")]);
    }

    await expect(pending).resolves.toBeUndefined();
    expect(deleteRow).toHaveBeenCalledWith({ where: { id: ASSIGNMENT_ID } });
    expect(events).toEqual([
      "status-graph-lock",
      "editable-scan",
      "report-lock:report-1",
      "delete",
    ]);
  });

  it("restores missing weekly marks for explicit leads only after the last stage", async () => {
    const tx = lockedTx([], ["editable"], {
      stageAssignment: { delete: vi.fn().mockResolvedValue(ROW) },
    });
    const draft = { id: "lead-draft", version: 7 };
    tx.reportSection.findMany.mockResolvedValue([{ ...draft, projectStatuses: [] }]);
    tx.reportSection.updateMany.mockResolvedValue({ count: 1 });
    const repo = new AdminPrismaRepository(prismaForTransactions([tx]).prisma);

    await repo.deleteStageAssignment(ASSIGNMENT_ID);

    const projectId = INPUT.projectId;
    const project = { archived: false, stageAssignments: { none: {} } };
    expect(tx.reportSection.findMany).toHaveBeenCalledWith({
      where: {
        reportId: { in: ["editable"] },
        status: "draft",
        author: { ledProjects: { some: { projectId, project } } },
        OR: [
          { projectStatuses: { none: { projectId } } },
          { stageStatuses: { some: { projectId } } },
        ],
      },
      select: {
        id: true,
        version: true,
        projectStatuses: { where: { projectId }, select: { projectId: true } },
      },
    });
    expect(tx.reportSection.updateMany).toHaveBeenCalledWith({
      where: { status: "draft", OR: [draft] },
      data: { version: { increment: 1 } },
    });
    expect(tx.projectStatus.createMany).toHaveBeenCalledWith({
      data: [{ reportSectionId: draft.id, projectId }],
    });
  });

  it("aborts removal before creating marks when a lead saved or submitted meanwhile", async () => {
    const tx = lockedTx([], ["editable"], {
      stageAssignment: { delete: vi.fn().mockResolvedValue(ROW) },
    });
    tx.reportSection.findMany.mockResolvedValue([
      { id: "lead-draft", version: 7, projectStatuses: [] },
    ]);
    const repo = new AdminPrismaRepository(prismaForTransactions([tx]).prisma);

    await expect(repo.deleteStageAssignment(ASSIGNMENT_ID)).rejects.toThrow(
      "Report section changed during project assignment.",
    );
    expect(tx.projectStatus.createMany).not.toHaveBeenCalled();
  });

  it("deleteStageAssignment maps a missing row to a typed NOT_FOUND", async () => {
    const missing = { code: "P2025" };
    const tx = lockedTx([], ["report-1"], {
      stageAssignment: {
        delete: vi.fn(() => rejectWith(missing)),
      },
    });
    const { prisma, $transaction } = prismaForTransactions([tx]);
    const repo = new AdminPrismaRepository(prisma);

    await expect(repo.deleteStageAssignment(ASSIGNMENT_ID)).rejects.toThrow(
      AdminStageAssignmentNotFoundError,
    );
    // The failure still flows through the locked transaction, not around it.
    expect($transaction).toHaveBeenCalledTimes(1);
  });

  it("deleteStageAssignment propagates a non-P2025 failure unchanged", async () => {
    const boom = new Error("connection reset");
    const tx = lockedTx([], ["report-1"], {
      stageAssignment: {
        delete: vi.fn(() => Promise.reject(boom)),
      },
    });
    const { prisma } = prismaForTransactions([tx]);
    const repo = new AdminPrismaRepository(prisma);

    await expect(repo.deleteStageAssignment(ASSIGNMENT_ID)).rejects.toBe(boom);
  });

  it("saveStageAssignment retries a compound-key P2002 in a second fully-locked transaction", async () => {
    const conflict = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
      code: "P2002",
      clientVersion: "test",
      meta: { target: "StageAssignment_stageId_projectId_key" },
    });
    const events1: string[] = [];
    const events2: string[] = [];
    const tx1 = lockedTx(events1, ["report-1"], {
      stageAssignment: {
        upsert: vi.fn(() => {
          events1.push("upsert");
          return Promise.reject(conflict);
        }),
        // Resolves a real row so a baseline run reaches the forbidden
        // aborted-client reuse assertion instead of an incidental TypeError.
        update: vi.fn(() => Promise.resolve(ROW)),
      },
    });
    const update = vi.fn(() => {
      events2.push("update");
      return Promise.resolve(ROW);
    });
    const tx2 = lockedTx(events2, ["report-1"], { stageAssignment: { update } });
    const { prisma, $transaction } = prismaForTransactions([tx1, tx2]);
    const repo = new AdminPrismaRepository(prisma);

    await expect(repo.saveStageAssignment(INPUT)).resolves.toEqual(PARSED);

    // The aborted transaction's client is never reused for the recovery write.
    expect(tx1.stageAssignment.update).not.toHaveBeenCalled();
    expect($transaction).toHaveBeenCalledTimes(2);
    expect(events1).toEqual([
      "status-graph-lock",
      "editable-scan",
      "report-lock:report-1",
      `share:${INPUT.userId}`,
      `share:${INPUT.projectId}`,
      "upsert",
    ]);
    expect(events2).toEqual([
      "status-graph-lock",
      "editable-scan",
      "report-lock:report-1",
      `share:${INPUT.userId}`,
      `share:${INPUT.projectId}`,
      "update",
    ]);
    expect(update).toHaveBeenCalledWith({
      where: COMPOUND_WHERE,
      data: { userId: INPUT.userId },
      include: RELATIONS,
    });
  });

  it("saveStageAssignment re-throws a non-P2002 failure without a recovery transaction", async () => {
    const original = new Error("connection reset");
    const tx = lockedTx([], ["report-1"], {
      stageAssignment: {
        upsert: vi.fn(() => Promise.reject(original)),
        update: vi.fn(),
      },
    });
    const { prisma, $transaction } = prismaForTransactions([tx]);
    const repo = new AdminPrismaRepository(prisma);

    await expect(repo.saveStageAssignment(INPUT)).rejects.toBe(original);
    expect($transaction).toHaveBeenCalledTimes(1);
    expect(tx.stageAssignment.update).not.toHaveBeenCalled();
  });

  it("saveStageAssignment re-throws a P2002 outside the stage+project scope", async () => {
    const unrelated = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
      code: "P2002",
      clientVersion: "test",
      meta: { target: "StageAssignment_userId_key" },
    });
    const tx = lockedTx([], ["report-1"], {
      stageAssignment: {
        upsert: vi.fn(() => Promise.reject(unrelated)),
        update: vi.fn(),
      },
    });
    const { prisma, $transaction } = prismaForTransactions([tx]);
    const repo = new AdminPrismaRepository(prisma);

    await expect(repo.saveStageAssignment(INPUT)).rejects.toBe(unrelated);
    expect($transaction).toHaveBeenCalledTimes(1);
    expect(tx.stageAssignment.update).not.toHaveBeenCalled();
  });

  it("listStageAssignments stays a plain ordered read outside any transaction", async () => {
    const findMany = vi.fn(() => Promise.resolve([ROW]));
    const prisma = {
      stageAssignment: { findMany },
    } as unknown as PrismaService;
    const repo = new AdminPrismaRepository(prisma);

    await expect(repo.listStageAssignments(INPUT.projectId)).resolves.toEqual([PARSED]);
    expect(findMany).toHaveBeenCalledWith({
      where: { projectId: INPUT.projectId },
      include: RELATIONS,
      orderBy: { createdAt: "asc" },
    });
  });
});
