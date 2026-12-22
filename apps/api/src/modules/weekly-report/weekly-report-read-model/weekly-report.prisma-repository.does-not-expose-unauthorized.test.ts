import { type UserSession } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { WeeklyReportPrismaRepository } from "../weekly-report/weekly-report.prisma-repository";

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

  it("does not expose an unauthorized published report envelope", async () => {
    const findUnique = vi.fn().mockResolvedValue(makePublishedReportRow());
    const findFirst = vi.fn().mockResolvedValue(null);
    const repository = new WeeklyReportPrismaRepository(
      interactivePrisma({
        report: { findUnique, findFirst },
      }),
    );
    const headSession: UserSession = {
      userId: "00000000-0000-4000-8000-000000000002",
      email: "head@example.test",
      name: "Head",
      role: "head",
      reportingGroupId: "00000000-0000-4000-8000-000000000099",
    };

    await expect(repository.getWeeklyReport(REPORT_ID, headSession)).resolves.toBeNull();
    expect(findFirst).toHaveBeenCalledWith({
      where: {
        id: REPORT_ID,
        publishedSectionScopes: {
          some: {
            groupId: { in: [headSession.reportingGroupId] },
          },
        },
      },
      select: { id: true },
    });
  });

  it("fails closed when an admitted published report has no scoped snapshot sections", async () => {
    const findUnique = vi.fn().mockResolvedValue(makePublishedReportRow());
    const findFirst = vi.fn().mockResolvedValue({ id: REPORT_ID });
    const repository = new WeeklyReportPrismaRepository(
      interactivePrisma({
        report: { findUnique, findFirst },
      }),
    );
    const headSession: UserSession = {
      userId: "00000000-0000-4000-8000-000000000002",
      email: "head@example.test",
      name: "Head",
      role: "head",
      reportingGroupId: "00000000-0000-4000-8000-000000000099",
    };

    await expect(repository.getWeeklyReport(REPORT_ID, headSession)).rejects.toThrow(
      "Published snapshot integrity failure",
    );
  });

  it("fails closed when a live read races with an unauthorized republish", async () => {
    const findUnique = vi
      .fn()
      .mockResolvedValueOnce(makeReportRow())
      .mockResolvedValueOnce(makePublishedReportRow());
    const findFirst = vi.fn().mockResolvedValue(null);
    const repository = new WeeklyReportPrismaRepository(
      interactivePrisma({
        report: { findUnique, findFirst },
      }),
    );
    const headSession: UserSession = {
      userId: "00000000-0000-4000-8000-000000000002",
      email: "head@example.test",
      name: "Head",
      role: "head",
      reportingGroupId: "00000000-0000-4000-8000-000000000099",
    };

    await expect(repository.getWeeklyReport(REPORT_ID, headSession)).resolves.toBeNull();
    expect(findUnique).toHaveBeenCalledTimes(2);
    expect(findFirst).toHaveBeenCalledOnce();
  });

  it("requires a fresh request after an admitted republish race", async () => {
    const findUnique = vi
      .fn()
      .mockResolvedValueOnce(makeReportRow())
      .mockResolvedValueOnce(makePublishedReportRow());
    const findFirst = vi.fn().mockResolvedValue({ id: REPORT_ID });
    const repository = new WeeklyReportPrismaRepository(
      interactivePrisma({
        report: { findUnique, findFirst },
      }),
    );
    const headSession: UserSession = {
      userId: "00000000-0000-4000-8000-000000000002",
      email: "head@example.test",
      name: "Head",
      role: "head",
      reportingGroupId: "00000000-0000-4000-8000-000000000001",
    };

    await expect(repository.getWeeklyReport(REPORT_ID, headSession)).resolves.toBeNull();
    expect(findFirst).toHaveBeenCalledOnce();
  });

  it("batches live group metadata and stamps the section with its name", async () => {
    const report = makeReportRow(GROUP_ID);
    const groupFindMany = vi.fn().mockResolvedValue([{ id: GROUP_ID, name: "Finance Platforms" }]);
    const prisma = interactivePrisma({
      report: { findUnique: vi.fn().mockResolvedValue(report) },
      user: { findMany: vi.fn().mockResolvedValue([{ id: AUTHOR_ID }]) },
      reportSection: { findMany: vi.fn().mockResolvedValue([]) },
      project: { findMany: vi.fn().mockResolvedValue([]) },
      reminderRule: { findFirst: vi.fn().mockResolvedValue(null) },
      reportingGroup: { findMany: groupFindMany },
    });

    const result = await new WeeklyReportPrismaRepository(prisma).getWeeklyReport(
      REPORT_ID,
      adminSession,
    );

    expect(result?.readModel.leadSections[0]?.groupName).toBe("Finance Platforms");
    expect(groupFindMany).toHaveBeenCalledWith({
      where: { id: { in: [GROUP_ID] } },
      select: { id: true, name: true },
    });
  });

  it("counts active leads org-wide for a group-scoped head but keeps a lead in its group", async () => {
    const GROUP = "00000000-0000-4000-8000-000000000099";
    const leadIds = Array.from(
      { length: 10 },
      (_, index) => `00000000-0000-4000-8000-0000000001${index}0`,
    );
    const progressOf = async (session: UserSession) => {
      const userFindMany = vi.fn().mockResolvedValue(leadIds.map((id) => ({ id })));
      const sectionFindMany = vi.fn().mockResolvedValue(
        leadIds.slice(0, 3).map((authorId) => ({
          authorId,
          status: "submitted",
          version: 1,
          sectionReviews: [],
          reopenRequests: [],
        })),
      );
      const prisma = interactivePrisma({
        report: { findUnique: vi.fn().mockResolvedValue(makeReportRow()) },
        user: { findMany: userFindMany },
        reportSection: { findMany: sectionFindMany },
        project: { findMany: vi.fn().mockResolvedValue([]) },
        reminderRule: { findFirst: vi.fn().mockResolvedValue(null) },
        reportingGroup: { findMany: vi.fn().mockResolvedValue([]) },
        viewerGroupAccess: { findMany: vi.fn().mockResolvedValue([]) },
      });
      const result = await new WeeklyReportPrismaRepository(prisma).getWeeklyReport(
        REPORT_ID,
        session,
      );
      return {
        userFindMany,
        sectionFindMany,
        progress: [result?.readModel.submissionCount, result?.readModel.totalLeads],
      };
    };
    const base = { userId: adminSession.userId, email: "x@example.test" };

    const head = await progressOf({
      ...base,
      name: "Head",
      role: "head",
      reportingGroupId: GROUP,
    });
    expect(head.progress).toEqual([3, 10]);
    const admin = await progressOf({ ...adminSession });
    expect(admin.progress).toEqual([3, 10]);
    expect(head.userFindMany).toHaveBeenCalledWith({
      where: { role: "lead", isActive: true },
      select: { id: true },
    });
    expect(head.sectionFindMany).toHaveBeenCalledWith({
      where: { reportId: REPORT_ID },
      select: { authorId: true, status: true },
    });

    const lead = await progressOf({
      ...base,
      name: "Lead",
      role: "lead",
      reportingGroupId: GROUP,
    });
    expect(lead.userFindMany).toHaveBeenCalledWith({
      where: {
        role: "lead",
        isActive: true,
        reportingGroupId: { in: [GROUP] },
      },
      select: { id: true },
    });
  });

  it("dispatches leadUsers, projects, and the deadline-rule lookup concurrently", async () => {
    const { promise: usersPending, resolve: releaseUsers } =
      Promise.withResolvers<{ id: string }[]>();
    const userFindMany = vi.fn().mockReturnValue(usersPending);
    const projectFindMany = vi.fn().mockResolvedValue([]);
    const reminderRuleFindFirst = vi.fn().mockResolvedValue(null);
    const prisma = interactivePrisma({
      report: { findUnique: vi.fn().mockResolvedValue(makeReportRow()) },
      user: { findMany: userFindMany },
      reportSection: { findMany: vi.fn().mockResolvedValue([]) },
      project: { findMany: projectFindMany },
      reminderRule: { findFirst: reminderRuleFindFirst },
    });
    const repository = new WeeklyReportPrismaRepository(prisma);

    const pending = repository.getWeeklyReport(REPORT_ID, adminSession);
    // Flush pending microtasks so the findUnique await resolves and the
    // Promise.all dispatch runs, without resolving the leadUsers query.
    await new Promise((resolve) => setTimeout(resolve, 0));

    // All three reads dispatched while leadUsers is unresolved — proving
    // Promise.all, not a sequential await chain; the rule lookup must be in
    // the batch, not a later serial await.
    expect(userFindMany).toHaveBeenCalledOnce();
    expect(projectFindMany).toHaveBeenCalledOnce();
    expect(reminderRuleFindFirst).toHaveBeenCalledOnce();

    releaseUsers([{ id: AUTHOR_ID }]);
    await pending;
  });

  it("performs a second report read and returns the live model", async () => {
    let secondReadObserved = false;
    const report = makeReportRow();
    const findUnique = vi
      .fn()
      .mockResolvedValueOnce(report)
      .mockImplementationOnce(() => {
        secondReadObserved = true;
        return report;
      });
    const userFindMany = vi.fn().mockResolvedValue([{ id: AUTHOR_ID }]);
    const projectFindMany = vi.fn().mockResolvedValue([]);
    const reminderRuleFindFirst = vi.fn().mockResolvedValue(null);
    const tx = {
      report: { findUnique, findFirst: vi.fn() },
      user: { findMany: userFindMany },
      reportSection: { findMany: vi.fn().mockResolvedValue([]) },
      project: { findMany: projectFindMany },
      reminderRule: { findFirst: reminderRuleFindFirst },
      reportingGroup: { findMany: vi.fn().mockResolvedValue([]) },
      viewerGroupAccess: { findMany: vi.fn().mockResolvedValue([]) },
    };
    const prisma = interactivePrisma(tx);

    const result = await new WeeklyReportPrismaRepository(prisma).getWeeklyReport(
      REPORT_ID,
      adminSession,
    );

    expect(secondReadObserved).toBe(true);
    expect(result?.readModel.leadSections).toHaveLength(1);
    expect(result?.readModel.periodStatus).toBe("open");
    expect(userFindMany).toHaveBeenCalledOnce();
    expect(projectFindMany).toHaveBeenCalledOnce();
    expect(reminderRuleFindFirst).toHaveBeenCalledOnce();
  });
});
