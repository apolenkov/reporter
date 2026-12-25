// Characterization pins for the cross-author derive helpers behind
// getCrossAuthors / getCrossAuthorContent: grouping, display forms, risk-derived
// stage precedence, shared-product scoping, and severity narrowing.
import { requirePublishedSnapshot } from "@weeklyreport/report-persistence";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../../infrastructure/prisma/prisma.service";
import {
  buildCrossAuthorStatusRows,
  foreignCoveringRisks,
  indexForeignSections,
} from "./lead-form-cross-author.derive";
import { fetchForeignContentSections } from "./lead-form-cross-author.fetch";
import {
  getPublishedCrossAuthorContent,
  getPublishedCrossAuthors,
  getPublishedSharedNonArchivedProductIds,
} from "./lead-form-cross-author.query";
import {
  buildCrossAuthorContentRows,
  groupCrossAuthorAuthors,
} from "./lead-form-cross-author-content.derive";

const AUTHOR_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const AUTHOR_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PROJECT_1 = "11111111-1111-4111-8111-111111111111";
const PROJECT_2 = "22222222-2222-4222-8222-222222222222";
const STAGE_DEV = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const STAGE_TEST = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

interface ForeignStageMarks {
  readonly status: "red" | "yellow" | "green" | null;
  readonly frozenStatus?: "red" | "yellow" | "green" | null;
}

function frozenCrossAuthorSnapshot(
  foreign: {
    readonly projectId?: string;
    readonly groupId?: string;
    readonly stage?: ForeignStageMarks;
  } = {},
) {
  const groupOf = (authorId: string) =>
    (authorId === AUTHOR_B ? foreign.groupId : undefined) ?? "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const section = (authorId: string, projectId: string) => ({
    reportSectionId: `${authorId.slice(0, 8)}-0000-4000-8000-000000000001`,
    reportId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    authorId,
    authorName: authorId === AUTHOR_A ? "Viewer" : "Foreign",
    authorRole: "lead" as const,
    version: 1,
    status: "submitted" as const,
    submittedAt: null,
    late: false,
    projects: [
      {
        projectId,
        projectName: "Frozen product",
        trafficLight: null,
        ownedStages: [
          authorId === AUTHOR_A
            ? { stageId: STAGE_TEST, stageName: "Test", sortOrder: 2 }
            : { stageId: STAGE_DEV, stageName: "Dev", sortOrder: 1, ...foreign.stage },
        ],
        stageSet: [
          { stageId: STAGE_DEV, stageName: "Dev", sortOrder: 1 },
          { stageId: STAGE_TEST, stageName: "Test", sortOrder: 2 },
        ],
        ownerGroupId: groupOf(authorId),
      },
    ],
    referencedProjects: [],
    items: [],
    risks: [],
    decisions: [],
    activities: [],
    reviews: [],
    groupId: groupOf(authorId),
    groupName: "Frozen group",
  });
  return requirePublishedSnapshot({
    reportId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    periodStart: "2026-05-04T00:00:00.000Z",
    periodEnd: "2026-05-10T00:00:00.000Z",
    deadline: null,
    status: "published" as const,
    publishedAt: "2026-05-10T00:00:00.000Z",
    publishedById: null,
    publishedByName: null,
    portfolioOverview: {
      status: "green" as const,
      totals: { green: 0, yellow: 0, red: 0 },
    },
    sections: [section(AUTHOR_A, PROJECT_1), section(AUTHOR_B, foreign.projectId ?? PROJECT_1)],
  });
}

describe("fetchForeignContentSections", () => {
  it("orders every nested record collection by durable identity", async () => {
    interface ForeignContentQueryArgs {
      readonly select: {
        readonly items: { readonly orderBy?: unknown };
        readonly risks: { readonly orderBy?: unknown };
        readonly decisions: { readonly orderBy?: unknown };
      };
    }
    const findMany = vi.fn<(args: ForeignContentQueryArgs) => Promise<readonly unknown[]>>(() =>
      Promise.resolve([]),
    );
    const prisma = {
      reportSection: { findMany },
    } as unknown as PrismaService;

    await fetchForeignContentSections(prisma, "report-id", ["author-id"]);

    const query = findMany.mock.calls[0]?.[0];
    expect(query?.select.items.orderBy).toEqual({ stableId: "asc" });
    expect(query?.select.risks.orderBy).toEqual({ stableId: "asc" });
    expect(query?.select.decisions.orderBy).toEqual({ stableId: "asc" });
  });
});

describe("published stage statuses of a co-author", () => {
  const shownStages = (stage: ForeignStageMarks) => {
    const snapshot = frozenCrossAuthorSnapshot({ stage });
    return [
      getPublishedCrossAuthors(snapshot, AUTHOR_A)[0]?.stages[0]?.status,
      getPublishedCrossAuthorContent(snapshot, AUTHOR_A).rows[0]?.stages[0]?.status,
    ];
  };

  it("are the ones of the publication, not of today's rule", () => {
    // Without a risk the rule answers "green" for any mark and null for none.
    expect(shownStages({ status: "green", frozenStatus: "red" })).toEqual(["red", "red"]);
    expect(shownStages({ status: "green", frozenStatus: null })).toEqual([null, null]);
  });

  it("follow the rule in a snapshot stored before the publication kept them", () => {
    expect(shownStages({ status: "red" })).toEqual(["green", "green"]);
    expect(shownStages({ status: null })).toEqual([null, null]);
  });

  it("stay hidden from a lead who shares no product with the author", () => {
    const snapshot = frozenCrossAuthorSnapshot({
      projectId: PROJECT_2,
      stage: { status: "green", frozenStatus: "red" },
    });

    expect(getPublishedCrossAuthors(snapshot, AUTHOR_A)).toEqual([]);
    expect(getPublishedCrossAuthorContent(snapshot, AUTHOR_A)).toEqual({
      coOwnsShared: false,
      rows: [],
    });
  });

  it("stay hidden from a lead of another group with a product of its own", () => {
    const snapshot = frozenCrossAuthorSnapshot({
      projectId: PROJECT_2,
      groupId: "99999999-9999-4999-8999-999999999999",
      stage: { status: "green", frozenStatus: "red" },
    });

    expect(getPublishedCrossAuthors(snapshot, AUTHOR_A)).toEqual([]);
    expect(getPublishedCrossAuthorContent(snapshot, AUTHOR_A).rows).toEqual([]);
    expect(getPublishedCrossAuthors(snapshot, AUTHOR_B)).toEqual([]);
    expect(getPublishedCrossAuthorContent(snapshot, AUTHOR_B).rows).toEqual([]);
  });

  it("stay hidden from a user without a section in the publication", () => {
    const snapshot = frozenCrossAuthorSnapshot({
      stage: { status: "green", frozenStatus: "red" },
    });

    expect(getPublishedCrossAuthors(snapshot, "ffffffff-ffff-4fff-8fff-ffffffffffff")).toEqual([]);
  });
});

describe("published cross-author frozen projections", () => {
  it("repeated shared-product projection uses the same frozen input", () => {
    const snapshot = frozenCrossAuthorSnapshot();
    const firstIds = getPublishedSharedNonArchivedProductIds(snapshot, AUTHOR_A, AUTHOR_B);
    // This projection receives the frozen snapshot, with no live query seam.
    const secondIds = getPublishedSharedNonArchivedProductIds(snapshot, AUTHOR_A, AUTHOR_B);
    expect(secondIds).toEqual(firstIds);
    expect(getPublishedCrossAuthorContent(snapshot, AUTHOR_A).rows).toHaveLength(1);
  });

  it("repeated content projection is stable for the same frozen input", () => {
    const snapshot = frozenCrossAuthorSnapshot();
    const firstContent = getPublishedCrossAuthorContent(snapshot, AUTHOR_A);
    // Repeating a pure projection checks result stability, not concurrent writes.
    const secondContent = getPublishedCrossAuthorContent(snapshot, AUTHOR_A);
    expect(secondContent).toEqual(firstContent);
    expect(secondContent.coOwnsShared).toBe(true);
  });

  it("shared product identifiers agree with the content projection", () => {
    const snapshot = frozenCrossAuthorSnapshot();
    const frozenIds = getPublishedSharedNonArchivedProductIds(snapshot, AUTHOR_A, AUTHOR_B);
    const result = getPublishedCrossAuthorContent(snapshot, AUTHOR_A);
    expect(frozenIds).toEqual([PROJECT_1]);
    expect(result.rows[0]?.sharedProductIds).toEqual(frozenIds);
  });
});

describe("foreignCoveringRisks", () => {
  const dev = "Development";
  const risk = { projectId: PROJECT_1, severity: "blocked", stageNames: [dev] };

  it("selects the risks that name the stage of the product", () => {
    const atRisk = { ...risk, severity: "at-risk" };
    expect(foreignCoveringRisks(dev, PROJECT_1, [risk, atRisk])).toEqual([risk, atRisk]);
  });

  it.each([
    ["an empty stage set", { ...risk, stageNames: [] }],
    ["another stage", { ...risk, stageNames: ["Testing"] }],
    ["another product", { ...risk, projectId: PROJECT_2 }],
    // Tuple order.
  ])("leaves out a risk with %s", (_reason, other) => {
    expect(foreignCoveringRisks(dev, PROJECT_1, [other])).toEqual([]);
  });

  it("rejects an unknown severity instead of classifying it as at-risk", () => {
    expect(() =>
      foreignCoveringRisks(dev, PROJECT_1, [{ ...risk, severity: "unknown" }]),
    ).toThrow();
  });
});

describe("indexForeignSections", () => {
  it("keys non-null stage statuses by authorId::projectId::stageId and drops nulls", () => {
    const { statusMap, risksByAuthor } = indexForeignSections([
      {
        authorId: AUTHOR_A,
        risks: [
          {
            projectId: PROJECT_1,
            severity: "at-risk",
            stageNames: ["Development"],
          },
        ],
        stageStatuses: [
          { projectId: PROJECT_1, stageId: STAGE_DEV, status: "green" },
          { projectId: PROJECT_1, stageId: STAGE_TEST, status: null },
        ],
      },
    ]);

    expect(statusMap.get(`${AUTHOR_A}::${PROJECT_1}::${STAGE_DEV}`)).toBe("green");
    expect(statusMap.has(`${AUTHOR_A}::${PROJECT_1}::${STAGE_TEST}`)).toBe(false);
    expect(risksByAuthor.get(AUTHOR_A)).toEqual([
      {
        projectId: PROJECT_1,
        severity: "at-risk",
        stageNames: ["Development"],
      },
    ]);
  });
});

describe("buildCrossAuthorStatusRows", () => {
  it("groups by (projectId, authorId) preserving first-seen order and dedups stageNames", () => {
    const others = [
      {
        projectId: PROJECT_1,
        stageId: STAGE_DEV,
        project: { id: PROJECT_1, name: "Alpha", archived: false },
        stage: { name: "Development" },
        user: { id: AUTHOR_A, name: "Иванов Пётр Сергеевич" },
      },
      {
        projectId: PROJECT_1,
        stageId: STAGE_TEST,
        project: { id: PROJECT_1, name: "Alpha", archived: false },
        stage: { name: "Testing" },
        user: { id: AUTHOR_A, name: "Иванов Пётр Сергеевич" },
      },
    ];
    const rows = buildCrossAuthorStatusRows(others, new Map(), new Map());

    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual({
      projectId: PROJECT_1,
      projectName: "Alpha",
      authorId: AUTHOR_A,
      authorInitials: "ИП",
      authorShortName: "Иванов П.С.",
      stageNames: ["Development", "Testing"],
      stages: [
        { stageName: "Development", status: null },
        { stageName: "Testing", status: null },
      ],
    });
  });

  it("drops archived-project rows entirely", () => {
    const rows = buildCrossAuthorStatusRows(
      [
        {
          projectId: PROJECT_1,
          stageId: STAGE_DEV,
          project: { id: PROJECT_1, name: "Alpha", archived: true },
          stage: { name: "Development" },
          user: { id: AUTHOR_A, name: "Иванов Пётр Сергеевич" },
        },
      ],
      new Map(),
      new Map(),
    );
    expect(rows).toEqual([]);
  });

  it("applies persisted status and covering risks per stage", () => {
    const { statusMap, risksByAuthor } = indexForeignSections([
      {
        authorId: AUTHOR_A,
        risks: [
          {
            projectId: PROJECT_1,
            severity: "blocked",
            stageNames: ["Testing"],
          },
        ],
        stageStatuses: [{ projectId: PROJECT_1, stageId: STAGE_DEV, status: "yellow" }],
      },
    ]);
    const others = [
      {
        projectId: PROJECT_1,
        stageId: STAGE_DEV,
        project: { id: PROJECT_1, name: "Alpha", archived: false },
        stage: { name: "Development" },
        user: { id: AUTHOR_A, name: "Иванов Пётр" },
      },
      {
        projectId: PROJECT_1,
        stageId: STAGE_TEST,
        project: { id: PROJECT_1, name: "Alpha", archived: false },
        stage: { name: "Testing" },
        user: { id: AUTHOR_A, name: "Иванов Пётр" },
      },
    ];
    const rows = buildCrossAuthorStatusRows(others, statusMap, risksByAuthor);

    // Development: no covering risk, persisted yellow -> green.
    // Testing: covering blocked risk -> red.
    expect(rows[0]?.stages).toEqual([
      { stageName: "Development", status: "green" },
      { stageName: "Testing", status: "red" },
    ]);
  });

  it("keeps distinct (projectId, authorId) groups in first-seen order", () => {
    const others = [
      {
        projectId: PROJECT_2,
        stageId: STAGE_DEV,
        project: { id: PROJECT_2, name: "Beta", archived: false },
        stage: { name: "Development" },
        user: { id: AUTHOR_B, name: "Петров Иван" },
      },
      {
        projectId: PROJECT_1,
        stageId: STAGE_DEV,
        project: { id: PROJECT_1, name: "Alpha", archived: false },
        stage: { name: "Development" },
        user: { id: AUTHOR_A, name: "Иванов Пётр" },
      },
    ];
    const rows = buildCrossAuthorStatusRows(others, new Map(), new Map());
    expect(rows.map((r) => `${r.projectId}:${r.authorId}`)).toEqual([
      `${PROJECT_2}:${AUTHOR_B}`,
      `${PROJECT_1}:${AUTHOR_A}`,
    ]);
  });
});

describe("groupCrossAuthorAuthors", () => {
  it("groups assignments per author preserving order, flags coOwnsShared", () => {
    const others = [
      {
        projectId: PROJECT_1,
        stageId: STAGE_DEV,
        stage: { name: "Development" },
        user: { id: AUTHOR_A, name: "Иванов Пётр", role: "lead" as const },
      },
      {
        projectId: PROJECT_2,
        stageId: STAGE_TEST,
        stage: { name: "Testing" },
        user: { id: AUTHOR_A, name: "Иванов Пётр", role: "lead" as const },
      },
    ];
    const { authorEntries, coOwnsShared, otherUserIds } = groupCrossAuthorAuthors(others);

    expect(coOwnsShared).toBe(true);
    expect(otherUserIds).toEqual([AUTHOR_A]);
    const entry = authorEntries.get(AUTHOR_A);
    expect([...(entry?.sharedProjectIds ?? [])]).toEqual([PROJECT_1, PROJECT_2]);
    expect(entry?.stageAssignments).toEqual([
      { projectId: PROJECT_1, stageId: STAGE_DEV, stageName: "Development" },
      { projectId: PROJECT_2, stageId: STAGE_TEST, stageName: "Testing" },
    ]);
  });

  it("reports coOwnsShared=false and empty ids for no assignments", () => {
    const { authorEntries, coOwnsShared, otherUserIds } = groupCrossAuthorAuthors([]);
    expect(coOwnsShared).toBe(false);
    expect(otherUserIds).toEqual([]);
    expect(authorEntries.size).toBe(0);
  });
});

describe("buildCrossAuthorContentRows", () => {
  const authorEntries = new Map([
    [
      AUTHOR_A,
      {
        authorId: AUTHOR_A,
        authorName: "Иванов Пётр",
        authorRole: "lead" as const,
        sharedProjectIds: new Set([PROJECT_1]),
        stageAssignments: [
          {
            projectId: PROJECT_1,
            stageId: STAGE_DEV,
            stageName: "Development",
          },
        ],
      },
    ],
  ]);

  it("scopes records to shared products, drops null-FK activity rows, narrows severity", () => {
    const rows = buildCrossAuthorContentRows(
      [
        {
          authorId: AUTHOR_A,
          items: [
            {
              id: "i1",
              projectId: PROJECT_1,
              type: "current",
              text: "shared item",
              tag: "feature",
              workflowStatus: "in_progress",
              carriedOver: false,
              priorityRank: null,
              stageNames: ["Development"],
            },
            {
              id: "i2",
              projectId: PROJECT_2,
              type: "current",
              text: "non-shared item",
              tag: "feature",
              workflowStatus: "in_progress",
              carriedOver: false,
              priorityRank: null,
              stageNames: ["Development"],
            },
            {
              id: "i3",
              projectId: null,
              type: "current",
              text: "activity item",
              tag: "feature",
              workflowStatus: "in_progress",
              carriedOver: false,
              priorityRank: null,
              stageNames: [],
            },
          ],
          risks: [
            {
              id: "r1",
              projectId: PROJECT_1,
              risk: "risk",
              impact: "impact",
              mitigation: "mit",
              severity: "blocked",
              stageNames: ["Development"],
            },
          ],
          decisions: [
            {
              id: "d1",
              productId: PROJECT_1,
              text: "dec",
              owner: "own",
              deadline: null,
              impact: "imp",
              resolvedAt: null,
              stageNames: ["Development"],
            },
            {
              id: "d2",
              productId: null,
              text: "activity decision",
              owner: "own",
              deadline: null,
              impact: "imp",
              resolvedAt: null,
              stageNames: [],
            },
          ],
          stageStatuses: [{ projectId: PROJECT_1, stageId: STAGE_DEV, status: "green" }],
        },
      ],
      authorEntries,
    );

    expect(rows).toHaveLength(1);
    const row = rows[0];
    expect(row?.sharedProductIds).toEqual([PROJECT_1]);
    expect(row?.items.map((i) => i.id)).toEqual(["i1"]);
    expect(row?.risks.map((r) => r.id)).toEqual(["r1"]);
    expect(row?.risks[0]?.severity).toBe("blocked");
    expect(row?.decisions.map((d) => d.id)).toEqual(["d1"]);
    // Risk-derived stage chip: blocked risk on Development -> red.
    expect(row?.stages).toEqual([
      { projectId: PROJECT_1, stageName: "Development", status: "red" },
    ]);
  });

  it("skips a section whose author is not a co-owner", () => {
    const rows = buildCrossAuthorContentRows(
      [
        {
          authorId: AUTHOR_B,
          items: [],
          risks: [],
          decisions: [],
          stageStatuses: [],
        },
      ],
      authorEntries,
    );
    expect(rows).toEqual([]);
  });

  it("rejects an unknown stored workflow status instead of coercing it", () => {
    expect(() =>
      buildCrossAuthorContentRows(
        [
          {
            authorId: AUTHOR_A,
            items: [
              {
                id: "i-invalid",
                projectId: PROJECT_1,
                type: "current",
                text: "invalid item",
                tag: "feature",
                workflowStatus: "unknown",
                carriedOver: false,
                priorityRank: null,
                stageNames: ["Development"],
              },
            ],
            risks: [],
            decisions: [],
            stageStatuses: [],
          },
        ],
        authorEntries,
      ),
    ).toThrow();
  });

  it("uses persisted status as the empty/non-empty base when no risk covers", () => {
    const rows = buildCrossAuthorContentRows(
      [
        {
          authorId: AUTHOR_A,
          items: [],
          risks: [],
          decisions: [],
          stageStatuses: [{ projectId: PROJECT_1, stageId: STAGE_DEV, status: "red" }],
        },
      ],
      authorEntries,
    );
    // Persisted red with no backing risk collapses to green.
    expect(rows[0]?.stages).toEqual([
      { projectId: PROJECT_1, stageName: "Development", status: "green" },
    ]);
  });
});
