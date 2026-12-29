import {
  buildAssembledReportFromPrismaRow,
  requirePublishedSnapshot,
  toPublishedSnapshotJson,
} from "@weeklyreport/report-persistence";
import {
  buildEscalationsFromReadSections,
  buildPortfolioProductsFromSnapshotSections,
} from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import { publishedSnapshotFixture } from "../../../../test-utils/prisma-test-helper/prisma-test-helper";
import {
  AUTHOR_ID,
  makeSection,
  OWNED_PRODUCT,
  OWNED_STAGE_ID,
  OWNED_STAGE_NAME,
  REPORT_ID,
  SECOND_STAGE_ID,
  SECTION_ID,
} from "../tests/published-section-fixture";

const SECOND_PRODUCT = "65064b76-3bec-428d-b2f6-7bf30476909a";

// OWNED stage covered by the author's own at-risk/blocked risk must
// floor product status via effectiveProjectStatus (not raw trafficLight).
describe("buildPortfolioProductsFromSnapshotSections — own-risk floor", () => {
  it.each([null, "yellow"] as const)(
    "attributes only valued contributions when the second status is %s",
    (status) => {
      const secondAuthor = "7faa772b-dbd6-4a17-a4eb-85f006fcd0e1";
      const stageSet = [{ stageId: OWNED_STAGE_ID, stageName: OWNED_STAGE_NAME, sortOrder: 0 }];
      const sections = [
        makeSection({
          projects: [
            {
              projectId: OWNED_PRODUCT,
              projectName: "CRM Portal",
              trafficLight: null,
              ownedStages: [],
              stageSet,
            },
          ],
        }),
        makeSection({
          reportSectionId: "3b334e9c-d5c3-484d-9b8c-26fdd63206d8",
          authorId: secondAuthor,
          authorName: "Bob Lead",
          projects: [
            {
              projectId: OWNED_PRODUCT,
              projectName: "Other occurrence",
              trafficLight: status,
              ownedStages: [],
              stageSet,
            },
          ],
        }),
      ];
      expect(buildPortfolioProductsFromSnapshotSections(sections)).toEqual([
        {
          productId: OWNED_PRODUCT,
          productName: "CRM Portal",
          worstStatus: status,
          stageCount: 1,
          leadIds: status === null ? [] : [secondAuthor],
          leadNames: status === null ? [] : ["Bob Lead"],
        },
      ]);
    },
  );

  it("1.1 floors red for a blocked own risk on the owned stage", () => {
    const products = buildPortfolioProductsFromSnapshotSections([
      makeSection({
        projects: [
          {
            projectId: OWNED_PRODUCT,
            projectName: "CRM Portal",
            trafficLight: "green",
            ownedStages: [
              {
                stageId: OWNED_STAGE_ID,
                stageName: OWNED_STAGE_NAME,
                sortOrder: 0,
                status: null,
              },
            ],
          },
        ],
        risks: [
          {
            id: "0aa1b1c2-d3e4-45f6-8a90-1b2c3d4e5f60",
            projectId: OWNED_PRODUCT,
            risk: "Vendor outage",
            impact: "High",
            mitigation: "Failover",
            severity: "blocked",
            stageNames: [OWNED_STAGE_NAME],
          },
        ],
      }),
    ]);

    expect(products[0]?.worstStatus).toBe("red");
  });

  it("1.2 floors yellow for an at-risk own risk on the owned stage", () => {
    const products = buildPortfolioProductsFromSnapshotSections([
      makeSection({
        projects: [
          {
            projectId: OWNED_PRODUCT,
            projectName: "CRM Portal",
            trafficLight: "green",
            ownedStages: [
              {
                stageId: OWNED_STAGE_ID,
                stageName: OWNED_STAGE_NAME,
                sortOrder: 0,
                status: null,
              },
            ],
          },
        ],
        risks: [
          {
            id: "1bb2c2d3-e4f5-46a7-9b01-2c3d4e5f6071",
            projectId: OWNED_PRODUCT,
            risk: "Schedule slip",
            impact: "Medium",
            mitigation: "Re-plan",
            severity: "at-risk",
            stageNames: [OWNED_STAGE_NAME],
          },
        ],
      }),
    ]);

    expect(products[0]?.worstStatus).toBe("yellow");
  });

  it("1.4 follows the milder own risk when the stage is marked red", () => {
    const products = buildPortfolioProductsFromSnapshotSections([
      makeSection({
        projects: [
          {
            projectId: OWNED_PRODUCT,
            projectName: "CRM Portal",
            trafficLight: "red",
            ownedStages: [
              {
                stageId: OWNED_STAGE_ID,
                stageName: OWNED_STAGE_NAME,
                sortOrder: 0,
                status: "red",
              },
            ],
          },
        ],
        risks: [
          {
            id: "3dd4e4f5-0617-4829-bd23-4e5f60718293",
            projectId: OWNED_PRODUCT,
            risk: "Minor concern",
            impact: "Low",
            mitigation: "Monitor",
            severity: "at-risk",
            stageNames: [OWNED_STAGE_NAME],
          },
        ],
      }),
    ]);

    expect(products[0]?.worstStatus).toBe("yellow");
  });

  it("1.5 scopes a blocked own risk to its own product only", () => {
    const products = buildPortfolioProductsFromSnapshotSections([
      makeSection({
        projects: [
          {
            projectId: OWNED_PRODUCT,
            projectName: "CRM Portal",
            trafficLight: "green",
            ownedStages: [
              {
                stageId: OWNED_STAGE_ID,
                stageName: OWNED_STAGE_NAME,
                sortOrder: 0,
                status: null,
              },
            ],
          },
          {
            projectId: SECOND_PRODUCT,
            projectName: "Billing Service",
            trafficLight: "green",
            ownedStages: [
              {
                stageId: SECOND_STAGE_ID,
                stageName: OWNED_STAGE_NAME,
                sortOrder: 0,
                status: null,
              },
            ],
          },
        ],
        risks: [
          {
            id: "162a4afd-e02f-4109-bbc0-2515723246bd",
            projectId: OWNED_PRODUCT,
            risk: "Critical defect",
            impact: "High",
            mitigation: "Hotfix",
            severity: "blocked",
            stageNames: [OWNED_STAGE_NAME],
          },
        ],
      }),
    ]);

    const productA = products.find((p) => p.productId === OWNED_PRODUCT);
    const productB = products.find((p) => p.productId === SECOND_PRODUCT);
    expect(productA?.worstStatus).toBe("red");
    expect(productB?.worstStatus).toBeNull();
  });
});

// A status raised by a recorded risk is already explained: only the risk
// escalates, with no second signal for the product.
describe("buildEscalationsFromReadSections — a status its risk explains", () => {
  it("emits only blocked for a blocked own risk on the owned stage", () => {
    const escalations = buildEscalationsFromReadSections([
      makeSection({
        projects: [
          {
            projectId: OWNED_PRODUCT,
            projectName: "CRM Portal",
            trafficLight: "green",
            ownedStages: [
              {
                stageId: OWNED_STAGE_ID,
                stageName: OWNED_STAGE_NAME,
                sortOrder: 0,
                status: null,
              },
            ],
          },
        ],
        risks: [
          {
            id: "698863f9-98a7-4cd7-857a-a26e714a82b2",
            projectId: OWNED_PRODUCT,
            risk: "Vendor outage",
            impact: "High",
            mitigation: "Failover",
            severity: "blocked",
            stageNames: [OWNED_STAGE_NAME],
          },
        ],
      }),
    ]);

    expect(escalations).toMatchObject([{ type: "blocked", productName: "CRM Portal" }]);
  });

  it("gives no mark signal when the product has no owned stages", () => {
    const escalations = buildEscalationsFromReadSections([
      makeSection({
        risks: [
          {
            id: "bf68ca41-95a9-4a50-a2b2-7f1dc07a65dc",
            projectId: OWNED_PRODUCT,
            risk: "Schedule slip",
            impact: "Medium",
            mitigation: "Re-plan",
            severity: "blocked",
            stageNames: [OWNED_STAGE_NAME],
          },
        ],
      }),
    ]);

    expect(escalations.filter((e) => e.type === "unbacked_mark")).toHaveLength(0);
  });
});

// Published top-line portfolio totals (Shape B) come from the floored
// `trafficLight` of the mapped sections, NOT raw `projectStatuses`, so the
// top-line totals agree with the per-product cards in the same snapshot.
describe("buildAssembledReportFromPrismaRow — portfolio totals floor (Shape B)", () => {
  const STAGE_NAME = "Development";
  const AUTHOR_GROUP_ID = "abababab-abab-4aba-8aba-abababababab";
  const ACTIVITY_PROJECT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const FIXED_TIMESTAMP = new Date("2026-01-01T00:00:00.000Z");

  // Report-object shapes exactly as `reportSectionFullInclude` selects them.
  // The former leadId column and GroupProduct row collapsed onto the Project:
  // `groupId` plus the author's stageAssignments carry ownership today.
  function assignedProject(name: string) {
    return {
      id: OWNED_PRODUCT,
      name,
      archived: false,
      groupId: AUTHOR_GROUP_ID,
      stageAssignments: [{ stageId: OWNED_STAGE_ID, stage: { name: STAGE_NAME, sortOrder: 4 } }],
    };
  }

  function markedProject(name: string) {
    return {
      name,
      groupId: AUTHOR_GROUP_ID,
      jiraAccounts: [],
      outgoingLinks: [],
    };
  }

  const fullPublishedBy = {
    id: AUTHOR_ID,
    createdAt: FIXED_TIMESTAMP,
    updatedAt: FIXED_TIMESTAMP,
    email: "head@weeklyreport.local",
    name: "Head",
    lastName: "Head",
    firstName: "Head",
    middleName: null,
    position: null,
    role: "head" as const,
    samlId: "head-saml-id",
    reportingGroupId: null,
    notificationOptOut: false,
    isActive: true,
  };

  function reportRow(severity: "blocked" | "at-risk") {
    return {
      id: REPORT_ID,
      periodStart: new Date("2026-06-01T00:00:00Z"),
      periodEnd: new Date("2026-06-07T00:00:00Z"),
      deadline: new Date("2026-06-08T00:00:00Z"),
      status: "published" as const,
      publishedAt: new Date("2026-06-09T00:00:00Z"),
      publishedById: AUTHOR_ID,
      createdAt: FIXED_TIMESTAMP,
      updatedAt: FIXED_TIMESTAMP,
      periodStatus: "published" as const,
      reopenedAt: null,
      weekLabel: null,
      archived: false,
      autoPublished: false,
      autoArchived: false,
      periodState: "published" as const,
      publishedSnapshot: null,
      publishedBy: fullPublishedBy,
      sections: [
        {
          id: SECTION_ID,
          reportId: REPORT_ID,
          authorId: AUTHOR_ID,
          status: "submitted" as const,
          submittedAt: null,
          late: false,
          version: 1,
          createdAt: FIXED_TIMESTAMP,
          updatedAt: FIXED_TIMESTAMP,
          revokedAt: null,
          revokedBy: null,
          author: {
            name: "Alice Lead",
            role: "lead" as const,
            id: AUTHOR_ID,
            reportingGroupId: AUTHOR_GROUP_ID,
            reportingGroup: {
              id: AUTHOR_GROUP_ID,
              name: "Finance Platforms",
            },
            stageAssignments: [
              {
                projectId: OWNED_PRODUCT,
                stageId: OWNED_STAGE_ID,
                stage: {
                  name: STAGE_NAME,
                  sortOrder: 4,
                },
                project: assignedProject("CRM Portal"),
              },
            ],
          },
          // Stale green ProjectStatus, no StageStatus row (owned stage has no
          // submitted status), one own risk on the owned stage.
          projectStatuses: [
            {
              projectId: OWNED_PRODUCT,
              status: "green" as const,
              updatedAt: FIXED_TIMESTAMP,
              titleOverride: null,
              note: null,
              project: markedProject("CRM Portal"),
            },
          ],
          stageStatuses: [],
          items: [],
          risks: [
            {
              id: "e421b0e4-caac-4218-9f40-d062f523b86b",
              stableId: "e421b0e4-caac-4218-9f40-d062f523b86b",
              reportSectionId: SECTION_ID,
              createdAt: FIXED_TIMESTAMP,
              updatedAt: FIXED_TIMESTAMP,
              projectId: OWNED_PRODUCT,
              risk: "Vendor outage",
              impact: "High",
              mitigation: "Failover",
              severity,
              stageNames: [STAGE_NAME],
              project: { name: "CRM Portal" },
              recordComments: [],
            },
          ],
          decisions: [],
          sectionReviews: [],
          itemOutcomeEvents: [],
        },
      ],
    };
  }

  it("counts the product red (not green) for a blocked own risk", () => {
    const report = buildAssembledReportFromPrismaRow(reportRow("blocked"));

    expect(report.portfolioOverview.status).toBe("red");
    expect(report.portfolioOverview.totals).toMatchObject({ red: 1, green: 0 });
    expect(report.sections[0]).toMatchObject({
      groupId: AUTHOR_GROUP_ID,
      groupName: "Finance Platforms",
    });
  });

  it("counts the product yellow for an at-risk own risk", () => {
    const report = buildAssembledReportFromPrismaRow(reportRow("at-risk"));

    expect(report.portfolioOverview.status).toBe("yellow");
    expect(report.portfolioOverview.totals).toMatchObject({
      yellow: 1,
      green: 0,
    });
  });

  it("freezes the effective Activity title and note independently of live rows", () => {
    const row = reportRow("at-risk");
    const sourceSection = row.sections[0];
    if (!sourceSection) throw new Error("missing section fixture");
    // The former ActivityStatus row is a ProjectStatus on a Project without
    // stage assignments; the weekly title and note live on the contribution.
    const sourceContribution = {
      projectId: ACTIVITY_PROJECT,
      status: "green" as const,
      updatedAt: FIXED_TIMESTAMP,
      titleOverride: "Weekly customer duty",
      note: "Frozen weekly context",
      project: {
        name: "Catalogue customer duty",
        groupId: AUTHOR_GROUP_ID,
        jiraAccounts: [],
        outgoingLinks: [],
      },
    };
    const report = buildAssembledReportFromPrismaRow({
      ...row,
      sections: [
        {
          ...sourceSection,
          projectStatuses: [...sourceSection.projectStatuses, sourceContribution],
        },
      ],
    });
    const snapshot = toPublishedSnapshotJson(report);

    sourceContribution.titleOverride = "Changed draft title";
    sourceContribution.note = "Changed draft note";
    sourceContribution.project.name = "Renamed catalogue title";

    const publishedSection = requirePublishedSnapshot(snapshot, row.id).sections[0];
    // The frozen title replaced the catalogue name, the note survived, and a
    // fresh publication stores the contribution in `projects`, not the legacy
    // `activities` field.
    expect(publishedSection?.activities).toEqual([]);
    expect(publishedSection?.projects).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          projectId: ACTIVITY_PROJECT,
          projectName: "Weekly customer duty",
          titleOverride: "Weekly customer duty",
          note: "Frozen weekly context",
          reportedStatus: "green",
          trafficLight: "green",
          alarmFloor: null,
          jiraAccounts: [],
          linkedProducts: [],
        }),
      ]),
    );
  });

  it("keeps a legacy snapshot's stored Activity label without override metadata", () => {
    const snapshot = publishedSnapshotFixture({
      reportId: REPORT_ID,
      periodStart: new Date("2026-06-01T00:00:00Z"),
      periodEnd: new Date("2026-06-07T00:00:00Z"),
      publishedAt: new Date("2026-06-09T00:00:00Z"),
      sectionOwners: [
        {
          reportSectionId: SECTION_ID,
          authorId: AUTHOR_ID,
          authorName: "Alice Lead",
          groupId: AUTHOR_GROUP_ID,
          groupName: "Finance Platforms",
        },
      ],
    });
    const { sections } = snapshot as unknown as {
      sections: Record<string, unknown>[];
    };
    sections[0] = {
      ...sections[0],
      activities: [
        {
          activityId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          activityName: "Legacy frozen title",
          status: "green",
          note: "Legacy frozen note",
          jiraAccounts: [],
          linkedProducts: [],
          derivedStatus: "green",
          alarmFloor: null,
        },
      ],
    };

    const normalized = requirePublishedSnapshot(snapshot, REPORT_ID);
    expect(normalized.schemaVersion).toBe(2);
    expect(normalized.sections[0]?.activities).toEqual([]);
    expect(normalized.sections[0]?.projects).toContainEqual(
      expect.objectContaining({
        projectId: ACTIVITY_PROJECT,
        projectName: "Legacy frozen title",
        note: "Legacy frozen note",
        trafficLight: "green",
      }),
    );
  });

  it("refuses to build a snapshot section without an author group anchor", () => {
    const row = reportRow("blocked");
    const section = row.sections[0];
    if (!section) throw new Error("missing section fixture");
    const malformed = {
      ...row,
      sections: [
        {
          ...section,
          author: {
            ...section.author,
            reportingGroupId: null,
            reportingGroup: null,
          },
        },
      ],
    };

    expect(() => buildAssembledReportFromPrismaRow(malformed)).toThrow(
      /has no consistent reporting-group ownership/,
    );
  });
});
