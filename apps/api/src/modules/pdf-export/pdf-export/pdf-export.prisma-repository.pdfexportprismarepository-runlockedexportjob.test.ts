import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { expectDefined } from "../../../test-utils/expect-defined.js";
import { PdfExportDomainError, PdfExportStateConflictError } from "./pdf-export.job-state.js";
import { PdfExportPrismaRepository } from "./pdf-export.prisma-repository";
import {
  AUTHOR_ID,
  expectMaskedInternal,
  EXPORT_ARTIFACT_URL,
  EXPORT_JOB_ID,
  exportRow,
  matchesCasWhere,
  type PdfExportRow,
  REPORT_ID,
} from "./pdf-export.prisma-repository.fixtures.js";

// The fake transaction models the two properties the row lock relies on:
// every write runs on the tx client, and a rejected callback restores the
// pre-transaction row (the mock stands in for PostgreSQL's rollback; the real
// FOR UPDATE wait is covered by the integration suite).
describe("PdfExportPrismaRepository runLockedExportJob", () => {
  function createLockedPrisma(initial: PdfExportRow | null) {
    let current = initial ? structuredClone(initial) : null;
    const updateMany = vi.fn(
      (input: {
        where: {
          id: string;
          status: string | { in: string[] };
          generation?: number;
        };
        data: Partial<PdfExportRow>;
      }) => {
        if (current === null || !matchesCasWhere(current, input.where)) {
          return Promise.resolve({ count: 0 });
        }
        current = {
          ...current,
          ...input.data,
          updatedAt: new Date("2026-06-09T00:00:01Z"),
        };
        return Promise.resolve({ count: 1 });
      },
    );
    const findUnique = vi.fn(() => Promise.resolve(current ? structuredClone(current) : null));
    const queryRaw = vi.fn(() => Promise.resolve(current ? [structuredClone(current)] : []));
    const tx = {
      $queryRaw: queryRaw,
      pdfExportJob: { updateMany, findUnique },
    };
    const transaction = vi.fn(async (run: (tx: unknown) => unknown) => {
      const before = current ? structuredClone(current) : null;
      try {
        return await run(tx);
      } catch (error) {
        current = before;
        throw error;
      }
    });
    return {
      prisma: { $transaction: transaction },
      tx,
      readCurrent: () => current,
    };
  }

  it("locks the export row FOR UPDATE inside one transaction before the callback", async () => {
    const { prisma, tx } = createLockedPrisma(
      exportRow({ status: "failed", locale: "en", error: "browser crashed" }),
    );
    const repo = new PdfExportPrismaRepository(prisma as unknown as PrismaService);

    const seen: string[] = [];
    await repo.runLockedExportJob(EXPORT_JOB_ID, (job) => {
      expect(job).toMatchObject({
        jobId: EXPORT_JOB_ID,
        reportId: REPORT_ID,
        status: "failed",
        generation: 1,
        locale: "en",
        requestedBy: AUTHOR_ID,
      });
      seen.push("callback");
      return Promise.resolve();
    });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    const [strings] = expectDefined(tx.$queryRaw.mock.calls[0]) as unknown as [readonly string[]];
    expect(strings.join("")).toContain('FROM "PdfExportJob"');
    expect(strings.join("")).toContain('"generation"');
    expect(strings.join("")).toContain('"locale"');
    expect(strings.join("")).toContain("FOR UPDATE");
    expect(seen).toEqual(["callback"]);
  });

  it("hands a null job to the callback when no export row exists", async () => {
    const { prisma } = createLockedPrisma(null);
    const repo = new PdfExportPrismaRepository(prisma as unknown as PrismaService);

    await repo.runLockedExportJob(EXPORT_JOB_ID, (job) => {
      expect(job).toBeNull();
      return Promise.resolve();
    });
  });

  it.each(["failed", "recovery_required"] as const)(
    "advances a %s row to pending at generation+1, clearing terminal fields, on the tx client",
    async (status) => {
      const { prisma, tx, readCurrent } = createLockedPrisma(
        exportRow({
          status,
          filePath: EXPORT_ARTIFACT_URL,
          checksum: "checksum-a",
          error: "browser crashed",
        }),
      );
      const repo = new PdfExportPrismaRepository(prisma as unknown as PrismaService);

      // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
      await repo.runLockedExportJob(EXPORT_JOB_ID, async (_job, writes) => {
        await writes.advanceGeneration(1);
      });

      expect(tx.pdfExportJob.updateMany).toHaveBeenCalledWith({
        where: {
          id: EXPORT_JOB_ID,
          status: { in: ["failed", "recovery_required"] },
          generation: 1,
        },
        data: {
          status: "pending",
          generation: 2,
          filePath: null,
          checksum: null,
          error: null,
        },
      });
      expect(readCurrent()).toMatchObject({
        status: "pending",
        generation: 2,
        filePath: null,
        checksum: null,
        error: null,
        // Immutable identity columns are untouched by the advance.
        reportId: REPORT_ID,
        requestedBy: AUTHOR_ID,
        templateVersion: "phase-2-pdf-v1",
      });
    },
  );

  it("fails loud when the locked row is not at the expected generation", async () => {
    const { prisma, readCurrent } = createLockedPrisma(
      exportRow({ status: "failed", generation: 2, error: "crashed" }),
    );
    const repo = new PdfExportPrismaRepository(prisma as unknown as PrismaService);

    await expectMaskedInternal(() =>
      // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
      repo.runLockedExportJob(EXPORT_JOB_ID, async (_job, writes) => {
        await writes.advanceGeneration(1);
      }),
    );
    expect(readCurrent()).toMatchObject({ status: "failed", generation: 2 });
  });

  it("fails loud when the locked row is not retryable", async () => {
    const { prisma, readCurrent } = createLockedPrisma(exportRow());
    const repo = new PdfExportPrismaRepository(prisma as unknown as PrismaService);

    await expectMaskedInternal(() =>
      // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
      repo.runLockedExportJob(EXPORT_JOB_ID, async (_job, writes) => {
        await writes.advanceGeneration(1);
      }),
    );
    expect(readCurrent()).toMatchObject({ status: "pending", generation: 1 });
  });

  it("rolls the generation advance back when the locked callback rejects", async () => {
    const { prisma, readCurrent } = createLockedPrisma(
      exportRow({ status: "failed", error: "browser crashed" }),
    );
    const repo = new PdfExportPrismaRepository(prisma as unknown as PrismaService);

    await expect(
      // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
      repo.runLockedExportJob(EXPORT_JOB_ID, async (_job, writes) => {
        await writes.advanceGeneration(1);
        throw new Error("queue.add acknowledgement lost");
      }),
    ).rejects.toThrow("queue.add acknowledgement lost");

    expect(readCurrent()).toMatchObject({
      status: "failed",
      generation: 1,
      error: "browser crashed",
    });
  });

  it("quarantines a pending row as recovery_required at its generation", async () => {
    const { prisma, tx, readCurrent } = createLockedPrisma(exportRow({ generation: 2 }));
    const repo = new PdfExportPrismaRepository(prisma as unknown as PrismaService);

    // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
    await repo.runLockedExportJob(EXPORT_JOB_ID, async (_job, writes) => {
      await writes.markRecoveryRequired(2);
    });

    expect(tx.pdfExportJob.updateMany).toHaveBeenCalledWith({
      where: { id: EXPORT_JOB_ID, status: "pending", generation: 2 },
      data: { status: "recovery_required" },
    });
    expect(readCurrent()).toMatchObject({
      status: "recovery_required",
      generation: 2,
    });
  });

  it("refuses to quarantine a row at another generation", async () => {
    const { prisma, readCurrent } = createLockedPrisma(exportRow());
    const repo = new PdfExportPrismaRepository(prisma as unknown as PrismaService);

    await expectMaskedInternal(() =>
      // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
      repo.runLockedExportJob(EXPORT_JOB_ID, async (_job, writes) => {
        await writes.markRecoveryRequired(2);
      }),
    );
    expect(readCurrent()).toMatchObject({ status: "pending", generation: 1 });
  });

  it.each(["completed", "failed", "recovery_required"] as const)(
    "refuses to quarantine a %s row",
    async (status) => {
      const { prisma, readCurrent } = createLockedPrisma(exportRow({ status }));
      const repo = new PdfExportPrismaRepository(prisma as unknown as PrismaService);

      await expectMaskedInternal(() =>
        // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
        repo.runLockedExportJob(EXPORT_JOB_ID, async (_job, writes) => {
          await writes.markRecoveryRequired(1);
        }),
      );
      expect(readCurrent()).toMatchObject({ status });
    },
  );

  it("keeps failure-after-completion a no-op inside the lock", async () => {
    const { prisma, readCurrent } = createLockedPrisma(
      exportRow({
        status: "completed",
        filePath: EXPORT_ARTIFACT_URL,
        checksum: "checksum-a",
      }),
    );
    const repo = new PdfExportPrismaRepository(prisma as unknown as PrismaService);

    // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
    await repo.runLockedExportJob(EXPORT_JOB_ID, async (_job, writes) => {
      await writes.markFailed(1, "late failure");
    });

    expect(readCurrent()).toMatchObject({
      status: "completed",
      filePath: EXPORT_ARTIFACT_URL,
      checksum: "checksum-a",
      error: null,
    });
  });

  it("leaves a pending row unchanged when the locked failure names another generation", async () => {
    const { prisma, readCurrent } = createLockedPrisma(exportRow({ generation: 2 }));
    const repo = new PdfExportPrismaRepository(prisma as unknown as PrismaService);

    // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
    await repo.runLockedExportJob(EXPORT_JOB_ID, async (_job, writes) => {
      await writes.markFailed(1, "stale failure");
    });

    expect(readCurrent()).toMatchObject({
      status: "pending",
      generation: 2,
      error: null,
    });
  });

  it("adopts only the canonical artifact through the locked completion CAS", async () => {
    const { prisma, readCurrent } = createLockedPrisma(exportRow());
    const repo = new PdfExportPrismaRepository(prisma as unknown as PrismaService);

    // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
    await repo.runLockedExportJob(EXPORT_JOB_ID, async (_job, writes) => {
      await expect(
        writes.markCompleted(1, "/exports/other.pdf", "sha-foreign"),
      ).rejects.toBeInstanceOf(PdfExportDomainError);
      const completed = await writes.markCompleted(1, EXPORT_ARTIFACT_URL, "checksum-a");
      expect(completed).toMatchObject({ status: "completed" });
    });

    expect(readCurrent()).toMatchObject({
      status: "completed",
      filePath: EXPORT_ARTIFACT_URL,
      checksum: "checksum-a",
    });
  });

  it("rejects a locked completion that names another generation", async () => {
    const { prisma, readCurrent } = createLockedPrisma(exportRow({ generation: 2 }));
    const repo = new PdfExportPrismaRepository(prisma as unknown as PrismaService);

    await expect(
      // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
      repo.runLockedExportJob(EXPORT_JOB_ID, async (_job, writes) => {
        await writes.markCompleted(1, EXPORT_ARTIFACT_URL, "checksum-a");
      }),
    ).rejects.toBeInstanceOf(PdfExportStateConflictError);

    expect(readCurrent()).toMatchObject({
      status: "pending",
      generation: 2,
      filePath: null,
      checksum: null,
    });
  });
});

describe("PdfExportPrismaRepository listPendingExportCandidates", () => {
  interface ListingWhere {
    status: string;
    createdAt: { lte: Date };
    OR?: [{ createdAt: { gt: Date } }, { createdAt: Date; id: { gt: string } }];
  }

  function isPastKeyset(row: PdfExportRow, keyset: ListingWhere["OR"]): boolean {
    if (keyset === undefined) return true;
    const [afterCreatedAt, tieBreak] = keyset;
    const past = row.createdAt > afterCreatedAt.createdAt.gt;
    const tied =
      row.createdAt.getTime() === new Date(tieBreak.createdAt).getTime() && row.id > tieBreak.id.gt;
    return past || tied;
  }

  function matchesListingWhere(row: PdfExportRow, where: ListingWhere): boolean {
    if (row.status !== where.status) return false;
    if (row.createdAt > where.createdAt.lte) return false;
    return isPastKeyset(row, where.OR);
  }

  // Applies the real where/orderBy/take semantics to an in-memory row set so
  // the tests exercise keyset behavior, not just emitted argument shapes.
  function createListingPrisma(rows: PdfExportRow[]) {
    const findMany = vi.fn(
      (args: {
        where: ListingWhere;
        orderBy: [{ createdAt: "asc" }, { id: "asc" }];
        take: number;
        select: Record<string, true>;
      }) => {
        const matched = rows
          .filter((row) => matchesListingWhere(row, args.where))
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id))
          .slice(0, args.take);
        return Promise.resolve(
          matched.map((row) => ({
            id: row.id,
            generation: row.generation,
            createdAt: row.createdAt,
          })),
        );
      },
    );
    return {
      prisma: { pdfExportJob: { findMany } },
      findMany,
    };
  }

  const BOUND = new Date("2026-06-09T01:00:00Z");

  function listingRows(): PdfExportRow[] {
    return [
      exportRow({
        id: "aaaaaaaa-0000-4000-8000-000000000002",
        createdAt: new Date("2026-06-09T00:10:00Z"),
        generation: 2,
      }),
      exportRow({
        id: "aaaaaaaa-0000-4000-8000-000000000001",
        createdAt: new Date("2026-06-09T00:10:00Z"),
      }),
      exportRow({
        id: "bbbbbbbb-0000-4000-8000-000000000001",
        status: "failed",
        createdAt: new Date("2026-06-09T00:05:00Z"),
      }),
      exportRow({
        id: "bbbbbbbb-0000-4000-8000-000000000002",
        status: "recovery_required",
        createdAt: new Date("2026-06-09T00:05:00Z"),
      }),
      exportRow({
        id: "cccccccc-0000-4000-8000-000000000001",
        createdAt: new Date("2026-06-09T00:20:00Z"),
      }),
      // Created after the bound: a pass must never chase it.
      exportRow({
        id: "dddddddd-0000-4000-8000-000000000001",
        createdAt: new Date("2026-06-09T01:05:00Z"),
      }),
    ];
  }

  it("returns pending rows at or below the bound in (createdAt, id) order", async () => {
    const { prisma, findMany } = createListingPrisma(listingRows());
    const repo = new PdfExportPrismaRepository(prisma as unknown as PrismaService);

    const page = await repo.listPendingExportCandidates(BOUND, null, 10);

    expect(page.map((row) => row.jobId)).toEqual([
      "aaaaaaaa-0000-4000-8000-000000000001",
      "aaaaaaaa-0000-4000-8000-000000000002",
      "cccccccc-0000-4000-8000-000000000001",
    ]);
    expect(page[0]).toMatchObject({ generation: 1 });
    expect(page[1]).toMatchObject({ generation: 2 });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: "pending", createdAt: { lte: BOUND } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: 10,
      }),
    );
  });

  it("advances the (createdAt, id) keyset past every inspected row", async () => {
    const { prisma } = createListingPrisma(listingRows());
    const repo = new PdfExportPrismaRepository(prisma as unknown as PrismaService);

    const first = await repo.listPendingExportCandidates(BOUND, null, 2);
    expect(first.map((row) => row.jobId)).toEqual([
      "aaaaaaaa-0000-4000-8000-000000000001",
      "aaaaaaaa-0000-4000-8000-000000000002",
    ]);

    const second = await repo.listPendingExportCandidates(
      BOUND,
      {
        createdAt: expectDefined(first[1]).createdAt,
        jobId: expectDefined(first[1]).jobId,
      },
      2,
    );
    expect(second.map((row) => row.jobId)).toEqual(["cccccccc-0000-4000-8000-000000000001"]);

    const third = await repo.listPendingExportCandidates(
      BOUND,
      {
        createdAt: expectDefined(second[0]).createdAt,
        jobId: expectDefined(second[0]).jobId,
      },
      2,
    );
    expect(third).toEqual([]);
  });
});
