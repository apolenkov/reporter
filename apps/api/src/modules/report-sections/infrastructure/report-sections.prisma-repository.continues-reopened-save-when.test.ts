import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { PeriodLifecycleIntegrityError } from "../../period/index.js";
import {
  ReportSectionDomainError,
  ReportSectionNotFoundError,
} from "../application/report-sections.service";
import {
  baseRow,
  fullItem,
  mapRow,
  OWNED_PROJECT,
} from "./__tests__/report-sections-prisma-harness";
import {
  type LifecycleGateRow,
  makeSaveTx as makeTx,
  OPEN_LIFECYCLE_ROW,
} from "./__tests__/save-section-tx";
import { ReportSectionsPrismaRepository } from "./report-sections.prisma-repository";

describe("ReportSectionsPrismaRepository.saveSection — version compare-and-set", () => {
  function buildRepo(
    updateCount: number,
    reReadVersion = 1,
    lifecycleRows?: LifecycleGateRow[],
  ) {
    const tx = makeTx(
      updateCount,
      baseRow({ version: reReadVersion }),
      lifecycleRows,
    );
    const prisma = {
      $transaction: vi.fn((cb: (t: typeof tx) => unknown) => cb(tx)),
    };
    const repo = new ReportSectionsPrismaRepository(
      prisma as unknown as PrismaService,
    );
    return { repo, tx };
  }

  // A read model to write; saveSection takes the EXPECTED version separately,
  // so this object's own version is irrelevant to the compare-and-set.
  const section = mapRow(baseRow());

  it("continues a reopened save when the final section preserves published lineage", async () => {
    const publishedItem = fullItem({
      projectId: OWNED_PROJECT,
      project: { name: "Owned Project" },
      stageNames: ["Development"],
    });
    const preservedSection = mapRow(baseRow({ items: [publishedItem] }));
    const tx = makeTx(1, baseRow({ items: [publishedItem], version: 2 }), [
      {
        ...OPEN_LIFECYCLE_ROW,
        status: "published",
        periodStatus: "reopened",
        publishedAt: new Date("2026-09-04T18:00:00.000Z"),
        reopenedAt: new Date("2026-09-04T19:00:00.000Z"),
      },
    ]);
    tx.item.findMany = vi.fn().mockResolvedValue([publishedItem]);
    tx.publishedSearchDocument.findMany.mockResolvedValue([
      { recordType: "item", stableId: publishedItem.stableId },
    ]);
    const prisma = {
      $transaction: vi.fn((callback: (client: typeof tx) => unknown) =>
        callback(tx),
      ),
    };
    const repo = new ReportSectionsPrismaRepository(
      prisma as unknown as PrismaService,
    );

    await expect(repo.saveSection(preservedSection, 1)).resolves.toMatchObject({
      version: 2,
    });
    expect(tx.reportSection.updateMany).toHaveBeenCalledOnce();
    expect(tx.item.deleteMany).toHaveBeenCalledOnce();
    expect(tx.item.createMany).toHaveBeenCalled();
  });

  it("allows deleting never-published draft lineage after reopen", async () => {
    const tx = makeTx(1, baseRow({ version: 2 }), [
      {
        ...OPEN_LIFECYCLE_ROW,
        status: "published",
        periodStatus: "reopened",
        publishedAt: new Date("2026-09-04T18:00:00.000Z"),
        reopenedAt: new Date("2026-09-04T19:00:00.000Z"),
      },
    ]);
    tx.item.findMany = vi
      .fn()
      .mockResolvedValue([
        { stableId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" },
      ]);
    const prisma = {
      $transaction: vi.fn((callback: (client: typeof tx) => unknown) =>
        callback(tx),
      ),
    };
    const repo = new ReportSectionsPrismaRepository(
      prisma as unknown as PrismaService,
    );

    await expect(repo.saveSection(section, 1)).resolves.toMatchObject({
      version: 2,
    });
    expect(tx.reportSection.updateMany).toHaveBeenCalledOnce();
    expect(tx.item.deleteMany).toHaveBeenCalledOnce();
  });

  describe.each([
    { write: "saveDraft", candidate: section },
    {
      write: "submitSection",
      candidate: {
        ...section,
        status: "submitted" as const,
        submittedAt: new Date("2026-08-01T12:00:00.000Z"),
      },
    },
  ])("$write in-transaction lifecycle gate", ({ candidate }) => {
    it.each([
      {
        state: "deleted",
        rows: [],
        expectedError: ReportSectionNotFoundError,
      },
      {
        state: "published",
        rows: [
          {
            ...OPEN_LIFECYCLE_ROW,
            status: "published",
            periodState: "published",
            periodStatus: "published",
            publishedAt: new Date("2026-07-31T18:00:00.000Z"),
          },
        ],
        expectedError: ReportSectionDomainError,
      },
      {
        state: "archived",
        rows: [
          {
            ...OPEN_LIFECYCLE_ROW,
            periodState: "archived",
            archived: true,
          },
        ],
        expectedError: ReportSectionDomainError,
      },
      {
        state: "contradictory",
        rows: [
          {
            ...OPEN_LIFECYCLE_ROW,
            status: "published",
            periodStatus: "published",
          },
        ],
        expectedError: PeriodLifecycleIntegrityError,
      },
    ])(
      "rejects a concurrently $state report before child writes",
      async ({ rows, expectedError }) => {
        const { repo, tx } = buildRepo(1, 2, rows);

        await expect(repo.saveSection(candidate, 1)).rejects.toBeInstanceOf(
          expectedError,
        );
        expect(tx.$executeRaw).toHaveBeenCalledOnce();
        expect(tx.reportSection.updateMany).not.toHaveBeenCalled();
        expect(tx.item.deleteMany).not.toHaveBeenCalled();
      },
    );

    it("accepts a complete reopened lifecycle field set", async () => {
      const reopened = {
        ...OPEN_LIFECYCLE_ROW,
        status: "published",
        periodStatus: "reopened",
        publishedAt: new Date("2026-07-31T18:00:00.000Z"),
        reopenedAt: new Date("2026-08-01T09:00:00.000Z"),
      };
      const { repo } = buildRepo(1, 2, [reopened]);

      await expect(repo.saveSection(candidate, 1)).resolves.toMatchObject({
        version: 2,
      });
    });
  });

  it("a report deleted inside the precheck window is NOT_FOUND, not a period constraint", async () => {
    // An empty gate result means the parent Report row is gone (deleted between
    // the service precheck and this tx). The resource no longer exists, so the
    // caller gets the NOT_FOUND-class error, not the period-state rejection.
    const tx = makeTx(1, baseRow({ version: 1 }));
    tx.$queryRaw = vi.fn(() => Promise.resolve([]));
    const prisma = {
      $transaction: vi.fn((cb: (t: typeof tx) => unknown) => cb(tx)),
    };
    const repo = new ReportSectionsPrismaRepository(
      prisma as unknown as PrismaService,
    );

    await expect(repo.saveSection(section, 3)).rejects.toBeInstanceOf(
      ReportSectionNotFoundError,
    );
    // NOT_FOUND maps from its own class; the BAD_REQUEST period-state class
    // must not be what surfaces here.
    await expect(repo.saveSection(section, 3)).rejects.not.toBeInstanceOf(
      ReportSectionDomainError,
    );
    // Failed closed before any child row was touched.
    expect(tx.item.deleteMany).not.toHaveBeenCalled();
    expect(tx.reportSection.updateMany).not.toHaveBeenCalled();
  });

  describe("saveSection — unique-violation classification", () => {
    function buildRejectingRepo(error: Error) {
      const prisma = {
        $transaction: vi.fn(() => Promise.reject(error)),
      };
      return new ReportSectionsPrismaRepository(
        prisma as unknown as PrismaService,
      );
    }

    const childViolation = Object.assign(
      new Error(
        "Unique constraint failed on the fields: (`reportSectionId`,`projectId`)",
      ),
      { code: "P2002" },
    );

    it("maps a child-table P2002 (reportSectionId + projectId) to DUPLICATE_CHILD_ROW", async () => {
      const repo = buildRejectingRepo(childViolation);

      await expect(repo.saveSection(section, 3)).rejects.toBeInstanceOf(
        ReportSectionDomainError,
      );
      await expect(repo.saveSection(section, 3)).rejects.toThrow(
        /duplicate row/u,
      );
    });

    it("re-throws a P2002 outside the child-constraint set instead of masking it as a duplicate", async () => {
      const unrelatedViolation = Object.assign(
        new Error("Unique constraint failed on the fields: (`sessionToken`)"),
        { code: "P2002" },
      );
      const repo = buildRejectingRepo(unrelatedViolation);

      const error = await repo.saveSection(section, 3).then(
        () => null,
        (error_: unknown) => error_,
      );
      expect(error).toBe(unrelatedViolation);
      expect(error).not.toBeInstanceOf(ReportSectionDomainError);
    });

    it("re-throws a non-P2002 error unchanged", async () => {
      const generic = new Error("db is on fire");
      const repo = buildRejectingRepo(generic);

      const error = await repo.saveSection(section, 3).then(
        () => null,
        (error_: unknown) => error_,
      );
      expect(error).toBe(generic);
    });
  });
});
