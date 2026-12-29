import {
  type AuthorReportSectionReadModel,
  type DraftSaveInput,
  draftSaveSchema,
  type ReportSectionReadModel,
} from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../../infrastructure/prisma/prisma.service";
import { SectionVersionConflictError } from "../../application/report-sections/report-sections.service";
import { mergeSection } from "../../domain/report-section-merge/report-section-merge";
import type { FabricatedRow } from "../tests/report-sections-prisma-harness";
import {
  AUTHOR_ID,
  baseRow,
  FIXED_TIMESTAMP,
  fullProjectStatus,
  mapRow,
  SECTION_ID,
} from "../tests/report-sections-prisma-harness";
import {
  type LifecycleGateRow,
  makeSaveTx as makeTx,
  OPEN_LIFECYCLE_ROW,
} from "../tests/save-section-tx";
import { ReportSectionsPrismaRepository } from "./report-sections.prisma-repository";

describe("ReportSectionsPrismaRepository.getReportPeriodWriteGateForSection", () => {
  it("returns periodStatus and archived from the owning report", async () => {
    const findUnique = vi.fn(() =>
      Promise.resolve({
        report: { periodStatus: "reopened" as const, archived: true },
      }),
    );
    const prisma = { reportSection: { findUnique } };
    const repo = new ReportSectionsPrismaRepository(prisma as unknown as PrismaService);

    await expect(repo.getReportPeriodWriteGateForSection("section-1")).resolves.toEqual({
      periodStatus: "reopened",
      archived: true,
    });
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: "section-1" },
      select: {
        report: { select: { periodStatus: true, archived: true } },
      },
    });
  });
});

describe("ReportSectionsPrismaRepository.saveSection — version compare-and-set", () => {
  const UNSTAGED_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const CATALOGUE_NAME = "Catalogue duty";

  function buildRepo(updateCount: number, reReadVersion = 1, lifecycleRows?: LifecycleGateRow[]) {
    const tx = makeTx(updateCount, baseRow({ version: reReadVersion }), lifecycleRows);
    const prisma = {
      $transaction: vi.fn((cb: (t: typeof tx) => unknown) => cb(tx)),
    };
    const repo = new ReportSectionsPrismaRepository(prisma as unknown as PrismaService);
    return { repo, tx };
  }

  function buildProjectStore(input: { sectionId: string; reportId: string; authorId: string }) {
    interface ProjectWriteRow {
      reportSectionId: string;
      projectId: string;
      status: "green" | "red" | null;
      titleOverride: string | null;
      note: string | null;
    }

    let version = 1;
    let projectStatuses = [
      toProjectStatusRow({
        reportSectionId: input.sectionId,
        projectId: UNSTAGED_ID,
        status: "green",
        titleOverride: null,
        note: null,
      }),
    ];
    const currentRow = () =>
      baseRow({
        id: input.sectionId,
        reportId: input.reportId,
        authorId: input.authorId,
        version,
        author: { ...baseRow().author, stageAssignments: [] },
        projectStatuses,
      });
    const tx = makeTx(1, null);
    tx.reportSection.updateMany.mockImplementation((...args: unknown[]) => {
      const update = args[0] as { where: { version: number } };
      if (update.where.version !== version) {
        return Promise.resolve({ count: 0 });
      }
      version += 1;
      return Promise.resolve({ count: 1 });
    });
    tx.projectStatus.deleteMany.mockImplementation(() => {
      projectStatuses = [];
      return Promise.resolve({ count: 1 });
    });
    tx.projectStatus.createMany.mockImplementation((...args: unknown[]) => {
      const create = args[0] as { data: ProjectWriteRow[] };
      projectStatuses = create.data.map(toProjectStatusRow);
      return Promise.resolve({ count: projectStatuses.length });
    });
    tx.reportSection.findUnique.mockImplementation(() => Promise.resolve(currentRow()));
    const prisma = {
      $transaction: vi.fn((callback: (client: typeof tx) => unknown) => callback(tx)),
    };
    const repo = new ReportSectionsPrismaRepository(prisma as unknown as PrismaService);

    function read(): ReportSectionReadModel {
      return mapRow(currentRow());
    }

    async function save(
      projectInput: DraftSaveInput["projectStatuses"],
      expectedVersion = version,
    ): Promise<AuthorReportSectionReadModel> {
      const current = read();
      const parsed = draftSaveSchema.parse({
        reportSectionId: current.reportSectionId,
        version: current.version,
        status: "draft",

        stageStatuses: [],
        projectStatuses: projectInput,
        items: [],
        risks: [],
        decisions: [],
      });
      return repo.saveSection(
        mergeSection(current, parsed, { nextStatus: "draft", now: FIXED_TIMESTAMP }),
        expectedVersion,
      );
    }

    return { read, repo, save, tx };

    function toProjectStatusRow(row: ProjectWriteRow): FabricatedRow["projectStatuses"][number] {
      return {
        ...fullProjectStatus({
          projectId: row.projectId,
          status: row.status,
          project: { name: CATALOGUE_NAME },
        }),
        titleOverride: row.titleOverride,
        note: row.note,
      };
    }
  }

  // A read model to write; saveSection takes the EXPECTED version separately,
  // so this object's own version is irrelevant to the compare-and-set.
  const section = mapRow(baseRow());

  it("matching version: updates with {id, version} + increment, then runs the child writes", async () => {
    // Input section carries version 1; the in-transaction re-read yields 4. The
    // returned model must report 4 (from the fresh fetch), proving the new
    // version round-trips to the client rather than echoing the stale input.
    const { repo, tx } = buildRepo(1, 4);

    const saved = await repo.saveSection(section, 3);

    expect(tx.reportSection.updateMany.mock.calls).toMatchObject([
      [
        {
          where: { id: section.reportSectionId, version: 3 },
          data: { version: { increment: 1 } },
        },
      ],
    ]);
    // The compare-and-set matched, so the delete-then-recreate ran.
    expect(tx.item.deleteMany).toHaveBeenCalled();
    expect(tx.item.findMany).toHaveBeenCalledWith({
      where: { reportSectionId: section.reportSectionId },
      select: expect.anything() as unknown,
    });
    expect(tx.$executeRaw).toHaveBeenCalledOnce();
    // The re-read happened on `tx` (inside the transaction), never on a
    // separate outer client.
    expect(tx.reportSection.findUnique).toHaveBeenCalledWith({
      where: { id: section.reportSectionId },
      relationLoadStrategy: "join",
      include: expect.anything() as unknown,
    });
    // The returned read model reflects the post-increment re-read.
    expect(saved.version).toBe(4);
  });

  it("stale version: zero-row match throws SectionVersionConflictError and deletes nothing", async () => {
    const { repo, tx } = buildRepo(0);

    await expect(repo.saveSection(section, 3)).rejects.toBeInstanceOf(SectionVersionConflictError);
    // Conflict aborts BEFORE any deleteMany — no child rows touched.
    expect(tx.item.deleteMany).not.toHaveBeenCalled();
    expect(tx.projectStatus.deleteMany).not.toHaveBeenCalled();
    expect(tx.projectStatus.createMany).not.toHaveBeenCalled();
  });

  it("round-trips Project presentation through merge, captured writes, and mapper reread", async () => {
    const store = buildProjectStore({
      sectionId: SECTION_ID,
      reportId: "22222222-2222-4222-8222-222222222222",
      authorId: AUTHOR_ID,
    });

    let saved = await store.save([
      {
        projectId: UNSTAGED_ID,
        status: "green",
        titleOverride: "  Weekly duty  ",
        note: "Weekly context",
      },
    ]);
    expect(saved.projects[0]).toMatchObject({
      projectName: CATALOGUE_NAME,
      titleOverride: "Weekly duty",
      note: "Weekly context",
    });

    saved = await store.save([{ projectId: UNSTAGED_ID, status: "red" }]);
    expect(saved.projects[0]).toMatchObject({
      reportedStatus: "red",
      trafficLight: null,
      titleOverride: "Weekly duty",
      note: "Weekly context",
    });

    saved = await store.save([{ projectId: UNSTAGED_ID, note: null }]);
    expect(saved.projects[0]).toMatchObject({
      titleOverride: "Weekly duty",
      note: null,
    });

    saved = await store.save([{ projectId: UNSTAGED_ID, note: "Restored context" }]);
    expect(saved.projects[0]).toMatchObject({
      titleOverride: "Weekly duty",
      note: "Restored context",
    });

    saved = await store.save([{ projectId: UNSTAGED_ID, titleOverride: null }]);
    expect(saved.projects[0]).toMatchObject({
      titleOverride: null,
      note: "Restored context",
    });

    const writesBeforeStaleSave = store.tx.projectStatus.createMany.mock.calls.length;
    await expect(store.save([], saved.version - 1)).rejects.toBeInstanceOf(
      SectionVersionConflictError,
    );
    expect(store.tx.projectStatus.createMany).toHaveBeenCalledTimes(writesBeforeStaleSave);
  });

  it("persists one lead-week Project edit without changing the other three sections", async () => {
    const WEEK_1 = "11111111-1111-4111-8111-111111111111";
    const WEEK_2 = "22222222-2222-4222-8222-222222222222";
    const LEAD_A = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
    const LEAD_B = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";
    const stores = [
      buildProjectStore({
        sectionId: "10000000-0000-4000-8000-000000000001",
        reportId: WEEK_1,
        authorId: LEAD_A,
      }),
      buildProjectStore({
        sectionId: "10000000-0000-4000-8000-000000000002",
        reportId: WEEK_1,
        authorId: LEAD_B,
      }),
      buildProjectStore({
        sectionId: "10000000-0000-4000-8000-000000000003",
        reportId: WEEK_2,
        authorId: LEAD_A,
      }),
      buildProjectStore({
        sectionId: "10000000-0000-4000-8000-000000000004",
        reportId: WEEK_2,
        authorId: LEAD_B,
      }),
    ];

    await stores[0]?.save([
      {
        projectId: UNSTAGED_ID,
        titleOverride: "Lead A week one",
        note: "Only A/W1",
      },
    ]);

    expect(
      stores.map((store) => ({
        reportId: store.read().reportId,
        authorId: store.read().authorId,
        project: store.read().projects[0],
      })),
    ).toMatchObject([
      {
        reportId: WEEK_1,
        authorId: LEAD_A,
        project: {
          projectName: CATALOGUE_NAME,
          titleOverride: "Lead A week one",
          note: "Only A/W1",
        },
      },
      {
        reportId: WEEK_1,
        authorId: LEAD_B,
        project: {
          projectName: CATALOGUE_NAME,
          titleOverride: null,
          note: null,
        },
      },
      {
        reportId: WEEK_2,
        authorId: LEAD_A,
        project: {
          projectName: CATALOGUE_NAME,
          titleOverride: null,
          note: null,
        },
      },
      {
        reportId: WEEK_2,
        authorId: LEAD_B,
        project: {
          projectName: CATALOGUE_NAME,
          titleOverride: null,
          note: null,
        },
      },
    ]);
  });

  it("concurrent deletion: an empty in-transaction re-read throws SectionVersionConflictError, not a crash", async () => {
    // Structurally unreachable on real Postgres (the delete cascade would block
    // on this tx's locks), but the defensive guard must still convert a `null`
    // re-read into the same clean conflict error the client retries on.
    const tx = makeTx(1, null);
    const prisma = {
      $transaction: vi.fn((cb: (t: typeof tx) => unknown) => cb(tx)),
    };
    const repo = new ReportSectionsPrismaRepository(prisma as unknown as PrismaService);

    await expect(repo.saveSection(section, 3)).rejects.toBeInstanceOf(SectionVersionConflictError);
  });

  it("rejects a save whose report was archived inside the precheck window", async () => {
    // Archiving leaves periodStatus alone, so a gate reading only that status
    // sees "open" and lets the write through. The archive here commits between
    // the service precheck and this transaction — the in-tx gate's case.
    const tx = makeTx(1, baseRow({ version: 1 }));
    tx.$queryRaw = vi.fn(() =>
      Promise.resolve([
        {
          ...OPEN_LIFECYCLE_ROW,
          periodState: "archived",
          archived: true,
        },
      ]),
    );
    const prisma = {
      $transaction: vi.fn((cb: (t: typeof tx) => unknown) => cb(tx)),
    };
    const repo = new ReportSectionsPrismaRepository(prisma as unknown as PrismaService);

    await expect(repo.saveSection(section, 3)).rejects.toThrow(/published report/i);
    // Failed closed before any child row was touched.
    expect(tx.item.deleteMany).not.toHaveBeenCalled();
    expect(tx.reportSection.updateMany).not.toHaveBeenCalled();
  });

  it("rejects a published report inside the transaction", async () => {
    const tx = makeTx(1, baseRow({ version: 1 }));
    tx.$queryRaw = vi.fn(() =>
      Promise.resolve([
        {
          ...OPEN_LIFECYCLE_ROW,
          status: "published",
          periodState: "published",
          periodStatus: "published",
          publishedAt: new Date("2026-07-31T18:00:00.000Z"),
        },
      ]),
    );
    const prisma = {
      $transaction: vi.fn((cb: (t: typeof tx) => unknown) => cb(tx)),
    };
    const repo = new ReportSectionsPrismaRepository(prisma as unknown as PrismaService);

    await expect(repo.saveSection(section, 3)).rejects.toThrow(/published report/i);
    expect(tx.item.deleteMany).not.toHaveBeenCalled();
  });

  it("rejects contradictory lifecycle fields inside the transaction", async () => {
    const tx = makeTx(1, baseRow({ version: 1 }));
    tx.$queryRaw = vi.fn(() =>
      Promise.resolve([
        {
          ...OPEN_LIFECYCLE_ROW,
          status: "published",
          periodStatus: "published",
        },
      ]),
    );
    const prisma = {
      $transaction: vi.fn((cb: (t: typeof tx) => unknown) => cb(tx)),
    };
    const repo = new ReportSectionsPrismaRepository(prisma as unknown as PrismaService);

    await expect(repo.saveSection(section, 3)).rejects.toMatchObject({
      name: "PeriodLifecycleIntegrityError",
    });
    expect(tx.item.deleteMany).not.toHaveBeenCalled();
  });

  it("allows a complete reopened lifecycle field set", async () => {
    const tx = makeTx(1, baseRow({ version: 2 }));
    tx.$queryRaw = vi.fn(() =>
      Promise.resolve([
        {
          ...OPEN_LIFECYCLE_ROW,
          status: "published",
          periodStatus: "reopened",
          publishedAt: new Date("2026-07-31T18:00:00.000Z"),
          reopenedAt: new Date("2026-08-01T09:00:00.000Z"),
        },
      ]),
    );
    const prisma = {
      $transaction: vi.fn((cb: (t: typeof tx) => unknown) => cb(tx)),
    };
    const repo = new ReportSectionsPrismaRepository(prisma as unknown as PrismaService);

    await expect(repo.saveSection(section, 1)).resolves.toMatchObject({
      version: 2,
    });
  });

  it.each([
    ["item", "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"],
    ["decision", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"],
  ] as const)(
    "rejects a save after the locked transaction observes newly published %s lineage",
    async (recordType, stableId) => {
      const tx = makeTx(1, baseRow({ version: 2 }), [
        {
          ...OPEN_LIFECYCLE_ROW,
          status: "published",
          periodStatus: "reopened",
          publishedAt: new Date("2026-09-04T18:00:00.000Z"),
          reopenedAt: new Date("2026-09-04T19:00:00.000Z"),
        },
      ]);
      tx.item.findMany = vi.fn().mockResolvedValue(recordType === "item" ? [{ stableId }] : []);
      tx.decision.findMany = vi
        .fn()
        .mockResolvedValue(recordType === "decision" ? [{ stableId }] : []);
      tx.publishedSearchDocument.findMany.mockResolvedValue([{ recordType, stableId }]);
      const prisma = {
        $transaction: vi.fn((callback: (client: typeof tx) => unknown) => callback(tx)),
      };
      const repo = new ReportSectionsPrismaRepository(prisma as unknown as PrismaService);

      await expect(repo.saveSection(section, 1)).rejects.toMatchObject({
        code: "PUBLISHED_RECORD_LOCKED",
      });
      expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
        (recordType === "item" ? tx.item.findMany : tx.decision.findMany).mock
          .invocationCallOrder[0] ?? Number.POSITIVE_INFINITY,
      );
      expect(tx.reportSection.updateMany).not.toHaveBeenCalled();
      expect(tx.item.deleteMany).not.toHaveBeenCalled();
    },
  );
});
