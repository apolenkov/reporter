import type { Prisma } from "@prisma/client";

// SQL gives a deterministic input. The mapper applies compareReportRecords
// for priority and legacy IDs before UUIDv7 across all three collections.
const recordWithCommentsInclude = {
  orderBy: { stableId: "asc" },
  include: {
    project: { select: { name: true } },
    recordComments: {
      orderBy: [{ createdAt: "asc" }, { id: "asc" }] as [{ createdAt: "asc" }, { id: "asc" }],
      include: { reviewer: { select: { name: true } } },
    },
  },
} as const;

// Single include contract for every report-section read; type is derived from it.
export const reportSectionFullInclude = {
  author: {
    select: {
      name: true,
      role: true,
      id: true,
      // Live read stamps group for reviewer affordances / Acknowledge gating.
      reportingGroupId: true,
      // Only what the section mapper reads: no whole Project/Stage rows.
      stageAssignments: {
        select: {
          projectId: true,
          stageId: true,
          stage: { select: { name: true, sortOrder: true } },
          project: {
            select: {
              id: true,
              name: true,
              archived: true,
              // Full cross-lead stageSet (display); ownedStages stays author-only.
              stageAssignments: {
                select: {
                  stageId: true,
                  stage: { select: { name: true, sortOrder: true } },
                },
              },
              groupProducts: { select: { groupId: true } },
            },
          },
        },
      },
    },
  },
  projectStatuses: {
    select: { projectId: true, status: true, updatedAt: true },
  },
  stageStatuses: {
    select: { projectId: true, stageId: true, status: true, updatedAt: true },
  },
  // Activity statuses + name + linkedProducts in one query.
  activityStatuses: {
    include: {
      activity: {
        select: {
          name: true,
          jiraAccounts: true,
          activityProducts: {
            select: { product: { select: { id: true, name: true } } },
          },
        },
      },
    },
  },
  // Comments/reviews ride the aggregate; isCurrent derived in mapper.
  items: recordWithCommentsInclude,
  risks: recordWithCommentsInclude,
  decisions: recordWithCommentsInclude,
  sectionReviews: {
    orderBy: [{ createdAt: "asc" }, { reviewerId: "asc" }],
    include: { reviewer: { select: { name: true } } },
  },
  itemOutcomeEvents: {
    orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
  },
} as const satisfies Prisma.ReportSectionInclude;

export type PrismaReportSectionWithRelations = Prisma.ReportSectionGetPayload<{
  include: typeof reportSectionFullInclude;
}>;

// Comment/review row shapes derived by indexed access from the generated
// payload — never hand-mirrored, so they can't drift from the include above.
export type RecordCommentRow =
  PrismaReportSectionWithRelations["items"][number]["recordComments"][number];
export type SectionReviewRow = PrismaReportSectionWithRelations["sectionReviews"][number];
