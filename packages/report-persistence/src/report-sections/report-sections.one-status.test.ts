import {
  buildPortfolioProductsFromSnapshotSections,
  publishedReportSectionReadModelSchema,
} from "@weeklyreport/shared";
import {
  STATUS_RULE_CASES,
  STATUS_RULE_STAGE,
  statusRuleProductId,
  statusRuleSection,
} from "@weeklyreport/shared/test-utils";
import { describe, expect, it } from "vitest";

import {
  buildAssembledReportFromPrismaRow,
  computePortfolioOverviewFromReadSections,
  toPublishedSnapshotJson,
} from "../published-report-snapshot.js";
import { requirePublishedSnapshot } from "../published-snapshot.js";
import { mapPrismaToReportSection } from "../report-sections.mappers.js";

type Row = Parameters<typeof mapPrismaToReportSection>[0];

const GROUP_ID = "90000000-0000-4000-8000-000000000001";
const source = statusRuleSection();

// The stored rows behind the data set: a missing detail is null in the database.
const row = {
  id: source.reportSectionId,
  reportId: source.reportId,
  authorId: source.authorId,
  version: 1,
  status: "submitted",
  submittedAt: null,
  late: false,
  author: {
    name: source.authorName,
    role: "lead",
    reportingGroupId: null,
    stageAssignments: source.projects.map((project) => ({
      projectId: project.projectId,
      stageId: project.ownedStages[0]?.stageId,
      stage: { name: STATUS_RULE_STAGE, sortOrder: 1 },
      project: {
        id: project.projectId,
        name: project.projectName,
        archived: false,
        stageAssignments: [],
        groupProducts: [],
      },
    })),
  },
  items: [],
  risks: source.risks.map((risk) => ({
    ...risk,
    mitigation: risk.mitigation === "" ? null : risk.mitigation,
    project: { name: "Product" },
    recordComments: [],
  })),
  decisions: [],
  activityStatuses: [],
  sectionReviews: [],
  itemOutcomeEvents: [],
  projectStatuses: source.projects.map(({ projectId, trafficLight }) => ({
    projectId,
    status: trafficLight,
  })),
  stageStatuses: source.projects.map(({ projectId, ownedStages }) => ({
    projectId,
    stageId: ownedStages[0]?.stageId,
    status: ownedStages[0]?.status,
  })),
} as unknown as Row;

const expected = Object.fromEntries(STATUS_RULE_CASES.map(({ name, status }) => [name, status]));

describe("stage statuses of a publication", () => {
  it("stores the answer of the rule beside the author's mark", () => {
    const report = buildAssembledReportFromPrismaRow({
      id: source.reportId,
      periodStart: new Date("2026-05-04T00:00:00Z"),
      periodEnd: new Date("2026-05-10T00:00:00Z"),
      deadline: null,
      status: "published",
      publishedAt: new Date("2026-05-10T00:00:00Z"),
      publishedById: null,
      publishedBy: null,
      sections: [
        {
          ...row,
          author: {
            ...row.author,
            reportingGroupId: GROUP_ID,
            reportingGroup: { id: GROUP_ID, name: "Group" },
          },
        },
      ],
    } as unknown as Parameters<typeof buildAssembledReportFromPrismaRow>[0]);
    const [section] = requirePublishedSnapshot(toPublishedSnapshotJson(report)).sections;

    expect(
      Object.fromEntries(
        (section?.projects ?? []).map(({ projectName, ownedStages }) => [
          projectName,
          [ownedStages[0]?.status, ownedStages[0]?.frozenStatus],
        ]),
      ),
    ).toEqual(
      Object.fromEntries(STATUS_RULE_CASES.map(({ name, mark, status }) => [name, [mark, status]])),
    );
  });
});

describe("one product status on the server", () => {
  it("maps stored rows to the statuses of the rule", () => {
    const { projects } = mapPrismaToReportSection(row);

    expect(
      Object.fromEntries(projects.map((project) => [project.projectName, project.trafficLight])),
    ).toEqual(expected);
  });

  it("gives the portfolio the same statuses and totals", () => {
    const sections = [mapPrismaToReportSection(row)];

    expect(
      Object.fromEntries(
        buildPortfolioProductsFromSnapshotSections(sections).map((product) => [
          product.productName,
          product.worstStatus,
        ]),
      ),
    ).toEqual(expected);
    expect(computePortfolioOverviewFromReadSections(sections).totals).toEqual({
      // Products with an old mark and no risk have no status to count.
      green: 1,
      yellow: 1,
      red: 2,
    });
  });

  it("keeps the statuses a publication froze under an earlier rule", () => {
    const frozen = publishedReportSectionReadModelSchema.parse({
      ...source,
      risks: source.risks.filter((risk) => risk.mitigation !== ""),
      groupId: GROUP_ID,
      groupName: "Group",
    });

    expect(
      buildPortfolioProductsFromSnapshotSections([frozen]).map(({ worstStatus }) => worstStatus),
    ).toEqual(STATUS_RULE_CASES.map(() => "red"));
    expect(statusRuleProductId(0)).toBe(frozen.projects[0]?.projectId);
  });
});
