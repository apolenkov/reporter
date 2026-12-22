import type { UserSession } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { WeeklyReportPrismaRepository } from "./weekly-report.prisma-repository";

const REPORT_ID = "b1111111-1111-4111-8111-111111111111";
const STAGE_ID = "b2222222-2222-4222-8222-222222222222";
const OWN_GROUP = "b3333333-3333-4333-8333-333333333333";
const OTHER_GROUP = "b4444444-4444-4444-8444-444444444444";
const OWN_PRODUCT = "b5555555-5555-4555-8555-555555555555";
const SHARED_FOREIGN_PRODUCT = "b6666666-6666-4666-8666-666666666666";
const UNSEEN_FOREIGN_PRODUCT = "b7777777-7777-4777-8777-777777777777";

const headSession: UserSession = {
  userId: "b8888888-8888-4888-8888-888888888888",
  email: "head@example.test",
  name: "Head",
  role: "head",
  reportingGroupId: OWN_GROUP,
};

interface ProductSeed {
  readonly id: string;
  readonly name: string;
  readonly ownerGroupId: string;
}

const PRODUCTS: readonly ProductSeed[] = [
  { id: OWN_PRODUCT, name: "Own product", ownerGroupId: OWN_GROUP },
  { id: SHARED_FOREIGN_PRODUCT, name: "Shared foreign product", ownerGroupId: OTHER_GROUP },
  { id: UNSEEN_FOREIGN_PRODUCT, name: "Unseen foreign product", ownerGroupId: OTHER_GROUP },
];

function sectionRow(seed: {
  readonly id: string;
  readonly authorId: string;
  readonly authorName: string;
  readonly groupId: string;
  readonly productId: string;
}) {
  const product = PRODUCTS.find(({ id }) => id === seed.productId);
  if (!product) throw new Error(`Unknown product ${seed.productId}`);
  return {
    id: seed.id,
    reportId: REPORT_ID,
    authorId: seed.authorId,
    status: "submitted",
    submittedAt: new Date("2026-04-16T10:00:00.000Z"),
    late: false,
    version: 1,
    author: {
      id: seed.authorId,
      name: seed.authorName,
      role: "lead",
      reportingGroupId: seed.groupId,
      stageAssignments: [
        {
          stageId: STAGE_ID,
          projectId: product.id,
          stage: { name: "Development", sortOrder: 0 },
          project: {
            id: product.id,
            name: product.name,
            archived: false,
            stageAssignments: [{ stageId: STAGE_ID, stage: { name: "Development", sortOrder: 0 } }],
            groupProducts: [{ groupId: product.ownerGroupId }],
          },
        },
      ],
    },
    projectStatuses: [],
    stageStatuses: [{ projectId: product.id, stageId: STAGE_ID, status: "green" }],
    items: [],
    risks: [
      {
        id: seed.id,
        projectId: product.id,
        risk: "Vendor outage",
        impact: "High",
        mitigation: "Escalate",
        severity: "blocked",
        stageNames: ["Development"],
        project: { name: product.name },
        recordComments: [],
      },
    ],
    decisions: [],
    activityStatuses: [],
    sectionReviews: [],
    itemOutcomeEvents: [],
  };
}

const SECTIONS = [
  sectionRow({
    id: "b9999999-9999-4999-8999-999999999991",
    authorId: "c1111111-1111-4111-8111-111111111111",
    authorName: "Own Lead",
    groupId: OWN_GROUP,
    productId: SHARED_FOREIGN_PRODUCT,
  }),
  sectionRow({
    id: "b9999999-9999-4999-8999-999999999992",
    authorId: "c2222222-2222-4222-8222-222222222222",
    authorName: "Foreign Lead",
    groupId: OTHER_GROUP,
    productId: UNSEEN_FOREIGN_PRODUCT,
  }),
];

interface SectionQuery {
  readonly include?: {
    readonly sections: {
      readonly where: { readonly author: { readonly reportingGroupId: { readonly in: string[] } } };
    };
  };
}
interface ProductQuery {
  readonly where: {
    readonly groupProducts: { readonly some: { readonly groupId: { readonly in: string[] } } };
  };
}

// The fake applies the group filters it receives, as PostgreSQL would, so a
// dropped or widened filter lets the foreign rows through and fails the test.
function scopedPrisma() {
  const report = {
    id: REPORT_ID,
    periodStart: new Date("2026-04-14"),
    periodEnd: new Date("2026-04-18"),
    deadline: null,
    status: "draft",
    periodState: "open",
    periodStatus: "open",
    archived: false,
    weekLabel: "W16-2026",
    publishedSnapshot: null,
  };
  const findProjects = vi.fn(({ where }: ProductQuery) =>
    Promise.resolve(
      PRODUCTS.filter(({ ownerGroupId }) =>
        where.groupProducts.some.groupId.in.includes(ownerGroupId),
      ).map(({ id, name, ownerGroupId }) => ({
        id,
        name,
        lead: { reportingGroupId: ownerGroupId },
        stageAssignments: [],
      })),
    ),
  );
  const tx = {
    report: {
      findUnique: vi.fn(({ include }: SectionQuery) =>
        Promise.resolve(
          include
            ? {
                ...report,
                sections: SECTIONS.filter(({ author }) =>
                  include.sections.where.author.reportingGroupId.in.includes(
                    author.reportingGroupId,
                  ),
                ),
              }
            : report,
        ),
      ),
    },
    user: { findMany: vi.fn().mockResolvedValue([]) },
    reportSection: { findMany: vi.fn().mockResolvedValue([]) },
    project: { findMany: findProjects },
    reportingGroup: {
      findMany: vi.fn().mockResolvedValue([{ id: OWN_GROUP, name: "Own group" }]),
    },
    risk: { findMany: vi.fn().mockResolvedValue([]) },
    appSettings: {
      findUniqueOrThrow: vi.fn().mockResolvedValue({ defaultTimezone: "Europe/Moscow" }),
    },
    decision: { findMany: vi.fn().mockResolvedValue([]) },
  };
  const prisma = {
    ...tx,
    $transaction: vi.fn((callback: (client: typeof tx) => unknown) => callback(tx)),
  } as unknown as PrismaService;
  return { prisma, findProjects };
}

describe("WeeklyReportPrismaRepository.getWeeklyReport live overview membership", () => {
  it("lists a delivered section's product that another group owns", async () => {
    const { prisma } = scopedPrisma();

    const result = await new WeeklyReportPrismaRepository(prisma).getWeeklyReport(
      REPORT_ID,
      headSession,
    );

    expect(
      result?.readModel.portfolioOverview.map(({ productId, worstStatus, leadNames }) => ({
        productId,
        worstStatus,
        leadNames,
      })),
    ).toEqual([
      { productId: OWN_PRODUCT, worstStatus: null, leadNames: [] },
      { productId: SHARED_FOREIGN_PRODUCT, worstStatus: "red", leadNames: ["Own Lead"] },
    ]);
  });

  it("keeps a foreign group's section and product out without another product read", async () => {
    const { prisma, findProjects } = scopedPrisma();

    const result = await new WeeklyReportPrismaRepository(prisma).getWeeklyReport(
      REPORT_ID,
      headSession,
    );

    expect(result?.readModel.leadSections.map(({ authorName }) => authorName)).toEqual([
      "Own Lead",
    ]);
    expect(JSON.stringify(result?.readModel)).not.toContain(UNSEEN_FOREIGN_PRODUCT);
    expect(findProjects).toHaveBeenCalledOnce();
  });
});
