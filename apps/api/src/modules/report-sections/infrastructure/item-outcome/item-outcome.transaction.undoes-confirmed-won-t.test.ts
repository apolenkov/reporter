import { Prisma } from "@prisma/client";
import {
  type ItemOutcomeResult,
  omitProperties,
  type ReportSectionReadModel,
  type ResolvePlanInput,
  type RestorePlanInput,
} from "@weeklyreport/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { withDomainErrorMapping } from "../../../../infrastructure/trpc/trpc/trpc.error-mapper.js";
import { LeadFormConstraintError } from "../../domain/lead-form-shared";
import { resolvePlanTx, restorePlanTx } from "./item-outcome.transaction";

const mocked = vi.hoisted(() => ({
  loadOutcomeTarget: vi.fn(),
  readOutcomeResult: vi.fn(),
  resolveOutcomeSource: vi.fn(),
}));

vi.mock("../item-outcome-source-freshness/item-outcome-source.js", () => ({
  resolveOutcomeSource: mocked.resolveOutcomeSource,
}));
vi.mock("../item-outcome-source-freshness/item-outcome-target.js", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../item-outcome-source-freshness/item-outcome-target.js")
  >()),
  loadOutcomeTarget: mocked.loadOutcomeTarget,
  readOutcomeResult: mocked.readOutcomeResult,
}));

const SECTION_ID = "11111111-1111-4111-8111-111111111111";
const AUTHOR_ID = "22222222-2222-4222-8222-222222222222";
const PROJECT_ID = "33333333-3333-4333-8333-333333333333";
const ACTIVITY_ID = "44444444-4444-4444-8444-444444444444";
const RECORD_ID = "55555555-5555-4555-8555-555555555555";
const STABLE_ID = "66666666-6666-4666-8666-666666666666";
const COMMAND_ID = "77777777-7777-4777-8777-777777777777";
const PRIOR_REPORT_ID = "88888888-8888-4888-8888-888888888888";

type Item = ReportSectionReadModel["items"][number];

function item(overrides: Partial<Item> = {}): Item {
  return {
    id: RECORD_ID,
    stableId: STABLE_ID,
    projectId: PROJECT_ID,
    activityId: null,
    type: "current",
    text: "Current delivery result",
    tag: "delivery",
    workflowStatus: "in_progress",
    carriedOver: true,
    priorityRank: 2,
    pausedReason: null,
    nextStepText: null,
    stageNames: ["Development"],
    comments: [],
    ...overrides,
  };
}

function section(items: readonly Item[] = []): ReportSectionReadModel {
  return {
    reportSectionId: SECTION_ID,
    reportId: "99999999-9999-4999-8999-999999999999",
    authorId: AUTHOR_ID,
    authorName: "Lead",
    authorRole: "lead",
    version: 1,
    status: "draft",
    submittedAt: null,
    late: false,
    projects: [
      {
        projectId: PROJECT_ID,
        projectName: "Payments",
        trafficLight: null,
        ownedStages: [
          {
            stageId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            stageName: "Development",
            sortOrder: 1,
            status: null,
          },
        ],
        stageSet: [],
        ownerGroupId: null,
      },
    ],
    referencedProjects: [],
    items,
    risks: [],
    decisions: [],
    activities: [],
    reviews: [],
  };
}

function target(targetSection: ReportSectionReadModel, replay: ItemOutcomeResult | null = null) {
  return {
    section: targetSection,
    actor: { id: AUTHOR_ID, name: "Lead", isActive: true },
    requestHash: "a".repeat(64),
    replay,
  };
}

function transaction() {
  return {
    reportSection: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    item: {
      create: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    itemOutcomeEvent: { create: vi.fn(), findUniqueOrThrow: vi.fn() },
  };
}

function prisma(tx: ReturnType<typeof transaction>) {
  return {
    $transaction: vi.fn((callback: (transaction_: typeof tx) => Promise<ItemOutcomeResult>) =>
      callback(tx),
    ),
  };
}

function commandSource(kind: "prior" | "current"): ResolvePlanInput["source"] {
  return kind === "prior"
    ? { kind, recordId: RECORD_ID, reportId: PRIOR_REPORT_ID }
    : { kind, recordId: RECORD_ID };
}

function resolveCommand(overrides: Partial<ResolvePlanInput> = {}): ResolvePlanInput {
  return {
    reportSectionId: SECTION_ID,
    version: 1,
    commandId: COMMAND_ID,
    source: { kind: "current", recordId: RECORD_ID },
    outcome: "done",
    ...overrides,
  };
}

function restoreCommand(overrides: Partial<RestorePlanInput> = {}): RestorePlanInput {
  return {
    reportSectionId: SECTION_ID,
    version: 1,
    commandId: COMMAND_ID,
    recordId: RECORD_ID,
    ...overrides,
  };
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe("item outcome transactions", () => {
  it.each(["prior", "current"] as const)(
    "undoes a confirmed Won’t do from a %s occurrence",
    async (kind) => {
      const original = item({
        workflowStatus: "paused",
        pausedReason: "Waiting",
      });
      const tx = transaction();
      const client = prisma(tx);
      mocked.loadOutcomeTarget.mockResolvedValue(
        target(section(kind === "prior" ? [] : [original])),
      );
      mocked.resolveOutcomeSource.mockResolvedValue(original);
      tx.itemOutcomeEvent.create.mockResolvedValue({
        id: COMMAND_ID,
        actorId: AUTHOR_ID,
        actorName: "Lead",
        occurredAt: new Date(),
      });
      await resolvePlanTx(
        client as never,
        resolveCommand({
          source: commandSource(kind),
          outcome: "wont_do",
          reason: "Dropped",
        }),
        AUTHOR_ID,
      );

      const write = kind === "prior" ? tx.item.create : tx.item.update;
      const saved = write.mock.calls[0]?.[0] as { data: Partial<Item> };
      const cancelled = item(saved.data);
      mocked.loadOutcomeTarget.mockResolvedValue(target(section([cancelled])));
      tx.itemOutcomeEvent.findUniqueOrThrow.mockResolvedValue({
        sourceReportId: kind === "prior" ? PRIOR_REPORT_ID : null,
      });
      tx.item.update.mockClear();

      await restorePlanTx(
        client as never,
        restoreCommand({
          commandId: crypto.randomUUID(),
          undoEventId: COMMAND_ID,
        }),
        AUTHOR_ID,
      );

      expect(tx.itemOutcomeEvent.create.mock.lastCall).toMatchObject([
        {
          data: { outcome: "restore", reversesEventId: COMMAND_ID },
        },
      ]);
      if (kind === "prior") {
        expect(tx.item.deleteMany).toHaveBeenCalledExactlyOnceWith({
          where: { id: RECORD_ID, recordComments: { none: {} } },
        });
        expect(tx.item.update).not.toHaveBeenCalled();
      } else {
        expect(tx.item.deleteMany).not.toHaveBeenCalled();
        expect(tx.item.update.mock.calls).toMatchObject([
          [
            {
              data: {
                carriedOver: original.carriedOver,
                workflowStatus: original.workflowStatus,
                pausedReason: original.pausedReason,
                resolution: Prisma.DbNull,
              },
            },
          ],
        ]);
      }
    },
  );

  it("returns a replay without item or event writes", async () => {
    const replay: ItemOutcomeResult = {
      section: section(),
      stableId: STABLE_ID,
      replayed: true,
    };
    const tx = transaction();
    const client = prisma(tx);
    mocked.loadOutcomeTarget.mockResolvedValue(target(section(), replay));

    await expect(resolvePlanTx(client as never, resolveCommand(), AUTHOR_ID)).resolves.toEqual(
      replay,
    );
    expect(mocked.resolveOutcomeSource).not.toHaveBeenCalled();
    expect(tx.item.create).not.toHaveBeenCalled();
    expect(tx.item.update).not.toHaveBeenCalled();
    expect(tx.itemOutcomeEvent.create).not.toHaveBeenCalled();
  });

  it("propagates a duplicate-source rejection before item or event writes", async () => {
    const tx = transaction();
    const client = prisma(tx);
    mocked.loadOutcomeTarget.mockResolvedValue(target(section()));
    mocked.resolveOutcomeSource.mockRejectedValue(
      new LeadFormConstraintError("This plan already has a current occurrence."),
    );

    await expect(
      resolvePlanTx(
        client as never,
        resolveCommand({
          source: {
            kind: "prior",
            reportId: PRIOR_REPORT_ID,
            recordId: RECORD_ID,
          },
        }),
        AUTHOR_ID,
      ),
    ).rejects.toBeInstanceOf(LeadFormConstraintError);
    expect(tx.item.create).not.toHaveBeenCalled();
    expect(tx.itemOutcomeEvent.create).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: "unowned stage",
      source: item({ stageNames: ["Unowned"] }),
      command: resolveCommand(),
    },
    {
      name: "invalid dual parent",
      source: item({ activityId: ACTIVITY_ID }),
      command: resolveCommand(),
    },
  ])("rejects $name before creating an event", async ({ source, command }) => {
    const tx = transaction();
    const client = prisma(tx);
    mocked.loadOutcomeTarget.mockResolvedValue(target(section()));
    mocked.resolveOutcomeSource.mockResolvedValue(source);

    await expect(resolvePlanTx(client as never, command, AUTHOR_ID)).rejects.toBeInstanceOf(Error);
    expect(tx.item.create).not.toHaveBeenCalled();
    expect(tx.item.update).not.toHaveBeenCalled();
    expect(tx.itemOutcomeEvent.create).not.toHaveBeenCalled();
  });

  it("resolves a stored item whose stage the author no longer owns", async () => {
    const source = item({ stageNames: ["Unowned"] });
    const tx = transaction();
    const client = prisma(tx);
    mocked.loadOutcomeTarget.mockResolvedValue(target(section([source])));
    mocked.resolveOutcomeSource.mockResolvedValue(source);
    mocked.readOutcomeResult.mockResolvedValue({
      section: section([source]),
      stableId: STABLE_ID,
      replayed: false,
    });
    tx.itemOutcomeEvent.create.mockResolvedValue({
      id: COMMAND_ID,
      actorId: AUTHOR_ID,
      actorName: "Lead",
      occurredAt: new Date("2026-09-05T12:00:00.000Z"),
    });
    tx.item.update.mockResolvedValue({});

    await resolvePlanTx(
      client as never,
      resolveCommand({ outcome: "plan_next", text: "Verify metrics" }),
      AUTHOR_ID,
    );

    expect(tx.item.update).toHaveBeenCalledTimes(1);
  });

  // the moved item is a server copy of a stored row, so its
  // stored text and stage names are read as stored, not re-validated.
  it.each(["done", "continue"] as const)(
    "resolves %s on a stored item whose text the write rule now rejects, keeping it",
    async (outcome) => {
      const LEGACY = "⁠";
      const source = item({
        text: LEGACY,
        tag: LEGACY,
        stageNames: [LEGACY],
      });
      const tx = transaction();
      const client = prisma(tx);
      mocked.loadOutcomeTarget.mockResolvedValue(target(section([source])));
      mocked.resolveOutcomeSource.mockResolvedValue(source);
      mocked.readOutcomeResult.mockResolvedValue({
        section: section([source]),
        stableId: STABLE_ID,
        replayed: false,
      });
      tx.itemOutcomeEvent.create.mockResolvedValue({
        id: COMMAND_ID,
        actorId: AUTHOR_ID,
        actorName: "Lead",
        occurredAt: new Date("2026-09-05T12:00:00.000Z"),
      });
      tx.item.update.mockResolvedValue({});

      await resolvePlanTx(client as never, resolveCommand({ outcome }), AUTHOR_ID);

      expect(tx.item.update.mock.calls).toMatchObject([
        [{ data: { text: LEGACY, tag: LEGACY, stageNames: [LEGACY] } }],
      ]);
    },
  );

  it("rejects an outcome whose item gains an unowned stage over the stored one", async () => {
    const tx = transaction();
    const client = prisma(tx);
    mocked.loadOutcomeTarget.mockResolvedValue(target(section([item()])));
    mocked.resolveOutcomeSource.mockResolvedValue(item({ stageNames: ["Development", "Unowned"] }));

    await expect(resolvePlanTx(client as never, resolveCommand(), AUTHOR_ID)).rejects.toMatchObject(
      { code: "STAGE_NOT_OWNED" },
    );
    expect(tx.item.update).not.toHaveBeenCalled();
    expect(tx.itemOutcomeEvent.create).not.toHaveBeenCalled();
  });

  // the source resolver guards the identity and the column
  // is non-null, so this is a broken invariant, never a row-removed NOT_FOUND.
  it("reports a source without a durable identity as an internal fault", async () => {
    const tx = transaction();
    const client = prisma(tx);
    mocked.loadOutcomeTarget.mockResolvedValue(target(section([item()])));
    mocked.resolveOutcomeSource.mockResolvedValue(omitProperties(item(), ["stableId"]));

    await expect(
      withDomainErrorMapping(() => resolvePlanTx(client as never, resolveCommand(), AUTHOR_ID)),
    ).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
      message: "Unexpected error",
    });
    expect(tx.item.update).not.toHaveBeenCalled();
    expect(tx.itemOutcomeEvent.create).not.toHaveBeenCalled();
  });

  it("propagates a transaction callback failure without claiming a rollback", async () => {
    const source = item();
    const tx = transaction();
    const client = prisma(tx);
    const failure = new Error("item write failed");
    mocked.loadOutcomeTarget.mockResolvedValue(target(section([source])));
    mocked.resolveOutcomeSource.mockResolvedValue(source);
    tx.itemOutcomeEvent.create.mockResolvedValue({
      id: COMMAND_ID,
      actorId: AUTHOR_ID,
      actorName: "Lead",
      occurredAt: new Date("2026-09-05T12:00:00.000Z"),
    });
    tx.item.update.mockRejectedValue(failure);

    await expect(resolvePlanTx(client as never, resolveCommand(), AUTHOR_ID)).rejects.toBe(failure);
    expect(mocked.readOutcomeResult).not.toHaveBeenCalled();
    expect(client.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      timeout: 15_000,
    });
  });
});
