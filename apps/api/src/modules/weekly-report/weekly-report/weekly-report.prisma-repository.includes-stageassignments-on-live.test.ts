import { publishedReportSnapshotSchema, type UserSession } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { makeReportSectionReadModel } from "../../../test-utils/prisma-test-helper/report-section-fixtures.js";
import { WeeklyReportPrismaRepository } from "./weekly-report.prisma-repository";

const adminSession: UserSession = {
  userId: "00000000-0000-4000-8000-000000000001",
  email: "admin@example.test",
  name: "Admin",
  role: "admin",
};

// A Head or admin read also counts the report's unfinished records for the
// publication confirmation; these fixtures hold none.
function interactivePrisma<T extends object>(given: T): T & PrismaService {
  const tx = {
    risk: { findMany: vi.fn().mockResolvedValue([]) },
    appSettings: {
      findUniqueOrThrow: vi.fn().mockResolvedValue({ defaultTimezone: "Europe/Moscow" }),
    },
    decision: { findMany: vi.fn().mockResolvedValue([]) },
    ...given,
  };
  return {
    ...tx,
    $transaction: vi.fn((callback: (client: T) => unknown, options: unknown) => {
      expect(options).toEqual({ isolationLevel: "RepeatableRead" });
      return callback(tx);
    }),
  } as unknown as T & PrismaService;
}

// Live portfolioOverview must floor by the author's covering risks like
// leadSections — raw projectStatuses can ship green cards with red sections.
describe("WeeklyReportPrismaRepository.getWeeklyReport live portfolio floor", () => {
  const REPORT_ID = "a1111111-1111-4111-8111-111111111111";
  const SECTION_ID = "a2222222-2222-4222-8222-222222222222";
  const AUTHOR_ID = "a3333333-3333-4333-8333-333333333333";
  const OWNED_PRODUCT = "a4444444-4444-4444-8444-444444444444";
  const STAGE_DEV = "a6666666-6666-4666-8666-666666666666";
  const GROUP_ID = "a7777777-7777-4777-8777-777777777777";

  function makeReportRow(reportingGroupId: string | null = null) {
    return {
      id: REPORT_ID,
      periodStart: new Date("2026-04-14"),
      periodEnd: new Date("2026-04-18"),
      deadline: new Date("2026-04-17T15:00:00.000Z"),
      status: "draft",
      periodState: "open",
      periodStatus: "open",
      archived: false,
      weekLabel: "W16-2026",
      publishedSnapshot: null,
      sections: [
        {
          id: SECTION_ID,
          reportId: REPORT_ID,
          authorId: AUTHOR_ID,
          status: "submitted",
          submittedAt: null,
          late: false,
          version: 1,
          author: {
            id: AUTHOR_ID,
            name: "Alice Lead",
            role: "lead",
            reportingGroupId,
            stageAssignments: [
              {
                userId: AUTHOR_ID,
                stageId: STAGE_DEV,
                projectId: OWNED_PRODUCT,
                project: {
                  id: OWNED_PRODUCT,
                  name: "CRM Portal",
                  archived: false,
                  stageAssignments: [],
                  groupProducts: [{ groupId: GROUP_ID }],
                  lead: { reportingGroupId: null },
                },
                stage: { id: STAGE_DEV, name: "Development", sortOrder: 0 },
              },
            ],
          },
          // Stale green ProjectStatus with no stage status — floor must override.
          projectStatuses: [
            {
              projectId: OWNED_PRODUCT,
              status: "green",
              project: {
                id: OWNED_PRODUCT,
                name: "CRM Portal",
                archived: false,
              },
            },
          ],
          stageStatuses: [],
          items: [],
          // A blocked risk on the owned stage floors the product to red.
          risks: [
            {
              id: "a7777777-7777-4777-8777-777777777777",
              projectId: OWNED_PRODUCT,
              risk: "Vendor outage",
              impact: "High",
              mitigation: "Escalate",
              severity: "blocked",
              stageNames: ["Development"],
              project: { name: "CRM Portal" },
              recordComments: [],
            },
          ],
          decisions: [],
          // The generated payload always carries these as real (possibly
          // empty) arrays — the mapper no longer defends against
          // `undefined` here.
          activityStatuses: [],
          sectionReviews: [],
          itemOutcomeEvents: [],
        },
      ],
    };
  }

  // A published report row carrying a valid (parseable) snapshot, so
  // getWeeklyReport takes the snapshot render path — the branch that reads
  // nothing from the live project rows.
  function makePublishedReportRow() {
    const publishedAt = new Date("2026-04-18T18:00:00.000Z");
    return {
      ...makeReportRow(),
      status: "published",
      periodState: "published",
      periodStatus: "published",
      archived: false,
      autoPublished: false,
      autoArchived: false,
      publishedAt,
      publishedById: adminSession.userId,
      publishedSnapshot: {
        reportId: REPORT_ID,
        periodStart: "2026-04-14T00:00:00.000Z",
        periodEnd: "2026-04-18T00:00:00.000Z",
        deadline: "2026-04-17T15:00:00.000Z",
        status: "published",
        publishedAt: publishedAt.toISOString(),
        publishedById: adminSession.userId,
        publishedByName: adminSession.name,
        portfolioOverview: {
          status: "green",
          totals: { green: 0, yellow: 0, red: 0 },
        },
        sections: [],
      },
      sections: [],
    };
  }

  it("includes stageAssignments on the live path and skips the projects query entirely on the published-snapshot path", async () => {
    const projectFindManyLive = vi.fn().mockResolvedValue([]);
    const livePrisma = interactivePrisma({
      report: { findUnique: vi.fn().mockResolvedValue(makeReportRow()) },
      user: { findMany: vi.fn().mockResolvedValue([]) },
      reportSection: { findMany: vi.fn().mockResolvedValue([]) },
      project: { findMany: projectFindManyLive },
      reminderRule: { findFirst: vi.fn().mockResolvedValue(null) },
    });
    await new WeeklyReportPrismaRepository(livePrisma).getWeeklyReport(REPORT_ID, adminSession);

    const liveInclude = projectFindManyLive.mock.calls[0]?.[0] as {
      include: { stageAssignments?: unknown; lead: unknown };
    };
    // The live (non-published) path feeds buildPortfolioOverview, so it must
    // fetch the (relatively heavy) stageAssignments join.
    expect(liveInclude.include.stageAssignments).toBe(true);

    const projectFindManyPublished = vi.fn().mockResolvedValue([]);
    const publishedPrisma = interactivePrisma({
      report: {
        findUnique: vi.fn().mockResolvedValue(makePublishedReportRow()),
      },
      user: { findMany: vi.fn().mockResolvedValue([]) },
      reportSection: { findMany: vi.fn().mockResolvedValue([]) },
      project: { findMany: projectFindManyPublished },
      reminderRule: { findFirst: vi.fn().mockResolvedValue(null) },
    });
    await new WeeklyReportPrismaRepository(publishedPrisma).getWeeklyReport(
      REPORT_ID,
      adminSession,
    );

    // The published-snapshot path reads nothing from the live project rows,
    // so the query must not run at all — every signal (cross-group audit,
    // portfolio, escalations) comes from the frozen snapshot.
    expect(projectFindManyPublished).not.toHaveBeenCalled();
    expect(publishedPrisma.report.findUnique).toHaveBeenCalledOnce();
    expect(publishedPrisma.report.findUnique).toHaveBeenCalledWith({
      where: { id: REPORT_ID },
    });
  });
});

// Status-target resolution for /reports/latest — exact editable id or newest published.
describe("WeeklyReportPrismaRepository.getVisibleReportId / getLatestPublishedVisibleId", () => {
  const GROUP_A = "a1111111-1111-4111-8111-111111111111";
  const CURRENT_ID = "b2222222-2222-4222-8222-222222222222";
  const LEAD_ID = "d4444444-4444-4444-8444-444444444444";

  function createLookupRepository(reportQueries: {
    readonly findFirst?: ReturnType<typeof vi.fn>;
  }) {
    const prisma = { report: reportQueries } as unknown as PrismaService;
    return new WeeklyReportPrismaRepository(prisma);
  }

  function publishedLookupRow(groupId = GROUP_A, authorId = LEAD_ID) {
    const publishedAt = new Date("2026-04-18T18:00:00.000Z");
    return {
      id: "f6666666-6666-4666-8666-666666666666",
      publishedSnapshot: publishedReportSnapshotSchema.parse({
        reportId: "f6666666-6666-4666-8666-666666666666",
        periodStart: new Date("2026-04-14T00:00:00.000Z"),
        periodEnd: new Date("2026-04-18T00:00:00.000Z"),
        deadline: null,
        status: "published",
        publishedAt,
        publishedById: null,
        publishedByName: "system",
        portfolioOverview: {
          status: "green",
          totals: { green: 0, yellow: 0, red: 0 },
        },
        sections: [
          {
            ...makeReportSectionReadModel({
              reportSectionId: "e5555555-5555-4555-8555-555555555555",
              reportId: "f6666666-6666-4666-8666-666666666666",
              authorId,
            }),
            groupId,
            groupName: "Frozen Group",
          },
        ],
      }),
    };
  }

  const viewerSession: UserSession = {
    userId: "c3333333-3333-4333-8333-333333333333",
    email: "viewer@example.test",
    name: "Viewer",
    role: "viewer" as const,
    viewerGroupAccess: [GROUP_A],
  };

  it("getVisibleReportId checks the exact id, group-scoped", async () => {
    const findFirst = vi.fn<(args: unknown) => Promise<{ id: string }>>(() =>
      Promise.resolve({ id: CURRENT_ID }),
    );
    const repository = createLookupRepository({ findFirst });

    const result = await repository.getVisibleReportId(CURRENT_ID, viewerSession);

    expect(result).toBe(CURRENT_ID);
    const lookupQuery = findFirst.mock.calls[0]?.[0] as {
      where: Record<string, unknown>;
      select: Record<string, unknown>;
    };
    expect(lookupQuery.where).toMatchObject({
      id: CURRENT_ID,
      sections: {
        some: { author: { reportingGroupId: { in: [GROUP_A] } } },
      },
    });
    expect(lookupQuery.select).toEqual({ id: true });
  });

  it("getLatestPublishedVisibleId resolves the newest visible published report from frozen scope", async () => {
    const PUBLISHED_ID = "f6666666-6666-4666-8666-666666666666";
    const findFirst = vi.fn(() => Promise.resolve(publishedLookupRow()));
    const repository = createLookupRepository({ findFirst });

    const result = await repository.getLatestPublishedVisibleId(viewerSession);

    expect(result).toBe(PUBLISHED_ID);
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          periodStatus: "published",
          archived: false,
          publishedSectionScopes: {
            some: { groupId: { in: [GROUP_A] } },
          },
        },
        orderBy: [{ periodStart: "desc" }, { id: "desc" }],
        select: { id: true, publishedSnapshot: true },
      }),
    );
  });

  it("a viewer with no granted groups rejects every frozen candidate", async () => {
    const findFirst = vi.fn(() => Promise.resolve(null));
    const repository = createLookupRepository({ findFirst });

    await expect(
      repository.getLatestPublishedVisibleId({
        ...viewerSession,
        viewerGroupAccess: [],
      }),
    ).resolves.toBeNull();

    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          periodStatus: "published",
          archived: false,
          publishedSectionScopes: {
            some: { reportId: { in: [] } },
          },
        },
      }),
    );
  });

  it("a lead resolves their own frozen authored section", async () => {
    const findFirst = vi.fn(() => Promise.resolve(publishedLookupRow(GROUP_A, LEAD_ID)));
    const repository = createLookupRepository({ findFirst });

    await expect(
      repository.getLatestPublishedVisibleId({
        userId: LEAD_ID,
        email: "lead@example.test",
        name: "Lead",
        role: "lead" as const,
        reportingGroupId: GROUP_A,
        viewerGroupAccess: [],
      }),
    ).resolves.toBe("f6666666-6666-4666-8666-666666666666");

    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          periodStatus: "published",
          archived: false,
          publishedSectionScopes: { some: { authorId: LEAD_ID } },
        },
      }),
    );
  });
});
