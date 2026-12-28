import { reportSectionFullInclude } from "@weeklyreport/report-persistence";
import type { TrafficLightStatus } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import { expectDefined } from "../../../../test-utils/expect-defined.js";
import type { FabricatedRow } from "../tests/report-sections-prisma-harness";
import {
  AUTHOR_ID,
  baseRow,
  FIXED_TIMESTAMP,
  fullCrossLeadAssignment,
  fullDecision,
  fullItem,
  fullOwnedStageAssignment,
  fullProjectStatus,
  fullRisk,
  mapRow,
  OWNED_PROJECT,
  OWNER_GROUP_ID,
  SECTION_ID,
  STAGE_ID,
  TESTING_STAGE_ID,
  UNOWNED_PROJECT,
} from "../tests/report-sections-prisma-harness";

describe("reportSectionFullInclude", () => {
  it("keeps legacy rows ahead of entries from the new week for each record kind", () => {
    const expected = [
      "00000000-0000-4000-8000-000000000001",
      "ffffffff-ffff-4fff-bfff-ffffffffffff",
      "01900000-0000-7000-8000-000000000001",
      "01900000-0000-7001-8000-000000000002",
    ];
    const ids = expected.toSorted();
    const parent = { name: "Product" };
    const section = mapRow(
      baseRow({
        items: ids.map((id) =>
          fullItem({ id, projectId: OWNED_PROJECT, project: parent, stageNames: ["Development"] }),
        ),
        risks: ids.map((id) =>
          fullRisk({ id, projectId: OWNED_PROJECT, project: parent, stageNames: ["Development"] }),
        ),
        decisions: ids.map((id) =>
          fullDecision({
            id,
            productId: OWNED_PROJECT,
            project: parent,
            stageNames: ["Development"],
          }),
        ),
      }),
    );
    for (const rows of [section.items, section.risks, section.decisions]) {
      expect(rows.map((row) => row.stableId)).toEqual(expected);
    }
  });

  it("orders child records by their unique durable identity", () => {
    expect(reportSectionFullInclude.items.orderBy).toEqual({ stableId: "asc" });
    expect(reportSectionFullInclude.risks.orderBy).toEqual({ stableId: "asc" });
    expect(reportSectionFullInclude.decisions.orderBy).toEqual({
      stableId: "asc",
    });
  });
});

// A project's name comes from its own row, not from the ownership join, so a
// project a risk merely references still carries its real name.
describe("mapPrismaToReportSection — referencedProjects", () => {
  it("emits a name-only entry for a project a risk references but the author owns no stage on", () => {
    const section = mapRow(
      baseRow({
        risks: [
          fullRisk({
            projectId: UNOWNED_PROJECT,
            stageNames: ["Development"],
            project: { name: "Foreign Project" },
          }),
        ],
      }),
    );

    expect(section.referencedProjects).toEqual([
      { projectId: UNOWNED_PROJECT, projectName: "Foreign Project" },
    ]);
    // Name-only: the stage-owned `projects` array is NOT widened, so no
    // stray product card / ProjectStatus write / submit demand appears.
    expect(section.projects.map((p) => p.projectId)).toEqual([OWNED_PROJECT]);
  });

  it("collects names from items and decisions too", () => {
    const section = mapRow(
      baseRow({
        items: [
          fullItem({
            projectId: UNOWNED_PROJECT,
            stageNames: ["Development"],
            text: "Cross-stage item",
            project: { name: "Foreign Project" },
          }),
        ],
        decisions: [
          fullDecision({
            productId: UNOWNED_PROJECT,
            stageNames: ["Development"],
            text: "Cross-stage decision",
            project: { name: "Foreign Project" },
          }),
        ],
      }),
    );

    expect(section.referencedProjects).toEqual([
      { projectId: UNOWNED_PROJECT, projectName: "Foreign Project" },
    ]);
  });

  it("excludes stage-owned projects — they already carry their name in `projects`", () => {
    const section = mapRow(
      baseRow({
        risks: [
          fullRisk({
            projectId: OWNED_PROJECT,
            stageNames: ["Development"],
            project: { name: "Owned Project" },
          }),
        ],
      }),
    );

    expect(section.referencedProjects).toEqual([]);
  });

  it("resolves a referenced-only archived project's name", () => {
    // The author's stage assignment on an archived project is skipped from
    // `projects`, so the project counts as referenced-only — yet its name
    // still resolves rather than degrading to a placeholder.
    const section = mapRow(
      baseRow({
        author: {
          name: "Lead 1",
          role: "lead",
          id: AUTHOR_ID,
          reportingGroupId: null,
          stageAssignments: [
            fullOwnedStageAssignment({
              project: { name: "Archived Project", archived: true },
            }),
          ],
        },
        risks: [
          fullRisk({
            projectId: OWNED_PROJECT,
            stageNames: ["Development"],
            project: { name: "Archived Project" },
          }),
        ],
      }),
    );

    expect(section.projects).toEqual([]);
    expect(section.referencedProjects).toEqual([
      { projectId: OWNED_PROJECT, projectName: "Archived Project" },
    ]);
  });

  it("fails closed when a product-parented row has no loaded project relation", () => {
    expect(() =>
      mapRow(
        baseRow({
          risks: [fullRisk({ projectId: UNOWNED_PROJECT, project: null })],
        }),
      ),
    ).toThrow(/references product .* relation was not loaded/);
  });
});

describe("mapPrismaToReportSection — ownerGroupId freeze", () => {
  it("stamps each project entry with its explicit GroupProduct owner", () => {
    const assignment = fullOwnedStageAssignment();
    const row = baseRow({
      author: {
        name: "Lead 1",
        role: "lead",
        id: AUTHOR_ID,
        // The section author's group differs from the product owner — a stamp
        // that read the author's group would leak through here.
        reportingGroupId: "e0000000-0000-4000-a000-0000000000a1",
        stageAssignments: [
          {
            ...assignment,
            project: {
              ...assignment.project,
              groupProducts: [{ groupId: "e0000000-0000-4000-a000-0000000000b2" }],
            },
          },
        ],
      },
    });

    const mapped = mapRow(row);

    expect(mapped.projects[0]?.ownerGroupId).toBe("e0000000-0000-4000-a000-0000000000b2");
  });

  it("maps a project without a GroupProduct owner to a null owner", () => {
    const assignment = fullOwnedStageAssignment();
    const row = baseRow({
      author: {
        name: "Lead 1",
        role: "lead",
        id: AUTHOR_ID,
        reportingGroupId: OWNER_GROUP_ID,
        stageAssignments: [
          {
            ...assignment,
            project: { ...assignment.project, groupProducts: [] },
          },
        ],
      },
    });

    expect(mapRow(row).projects[0]?.ownerGroupId).toBeNull();
  });

  it("fails closed when a loaded row violates the single GroupProduct owner invariant", () => {
    const assignment = fullOwnedStageAssignment();
    const row = baseRow({
      author: {
        name: "Lead 1",
        role: "lead",
        id: AUTHOR_ID,
        reportingGroupId: OWNER_GROUP_ID,
        stageAssignments: [
          {
            ...assignment,
            project: {
              ...assignment.project,
              groupProducts: [
                { groupId: OWNER_GROUP_ID },
                { groupId: "e0000000-0000-4000-a000-0000000000b2" },
              ],
            },
          },
        ],
      },
    });

    expect(() => mapRow(row)).toThrow(
      `Project ${OWNED_PROJECT} must have at most one GroupProduct owner, found 2`,
    );
  });
});

describe("mapPrismaToReportSection — assigned-stage set", () => {
  // A row where the author owns Development, and the product also carries a
  // Testing assignment held by ANOTHER lead.
  function rowWithCrossLeadAssignments(): FabricatedRow {
    return baseRow({
      author: {
        name: "Lead 1",
        role: "lead",
        id: AUTHOR_ID,
        reportingGroupId: null,
        stageAssignments: [
          fullOwnedStageAssignment({
            // The product's full assignment set across all leads.
            crossLeadAssignments: [
              fullCrossLeadAssignment(STAGE_ID, "Development", 4),
              fullCrossLeadAssignment(TESTING_STAGE_ID, "Testing", 5),
              // Duplicate Development row (e.g. a second relation read) must
              // dedupe by stageId, not double-count.
              fullCrossLeadAssignment(STAGE_ID, "Development", 4),
            ],
          }),
        ],
      },
    });
  }

  it("exposes the union of all leads' assignments, deduped and ordered by sortOrder", () => {
    const project = expectDefined(
      mapRow(rowWithCrossLeadAssignments()).projects.find((p) => p.projectId === OWNED_PROJECT),
    );

    expect(project.stageSet).toEqual([
      { stageId: STAGE_ID, stageName: "Development", sortOrder: 4 },
      { stageId: TESTING_STAGE_ID, stageName: "Testing", sortOrder: 5 },
    ]);
  });

  it("keeps a foreign stage in stageSet but OUT of ownedStages (write path stays owned-only)", () => {
    const project = expectDefined(
      mapRow(rowWithCrossLeadAssignments()).projects.find((p) => p.projectId === OWNED_PROJECT),
    );

    // Testing is assigned to another lead: visible as display metadata...
    expect(project.stageSet.map((s) => s.stageName)).toContain("Testing");
    // ...but never in the writable ownedStages, so a lead can never persist a
    // status for a stage they do not own.
    expect(project.ownedStages.map((s) => s.stageName)).toEqual(["Development"]);
  });

  it("yields an empty stageSet when the project carries no cross-lead assignment", () => {
    // baseRow's project has an empty stageAssignments array; the mapper returns
    // an empty display set without throwing.
    const project = expectDefined(
      mapRow(baseRow()).projects.find((p) => p.projectId === OWNED_PROJECT),
    );

    expect(project.stageSet).toEqual([]);
  });
});

// Own risk on empty owned stage floors trafficLight; raw stage status stays null.
describe("mapPrismaToReportSection — own-risk product floor", () => {
  function coveringRisk(severity: "blocked" | "at-risk", stageNames: string[]) {
    return fullRisk({
      risk: "Own covering risk",
      impact: "High",
      mitigation: "Mitigate",
      projectId: OWNED_PROJECT,
      severity,
      stageNames,
      project: { name: "Owned Project" },
    });
  }

  it("floors red for a blocked own risk on an owned stage", () => {
    const section = mapRow(
      baseRow({
        projectStatuses: [fullProjectStatus({ projectId: OWNED_PROJECT, status: "green" })],
        risks: [coveringRisk("blocked", ["Development"])],
      }),
    );

    const project = expectDefined(section.projects.find((p) => p.projectId === OWNED_PROJECT));
    expect(project.trafficLight).toBe("red");
    // The raw per-stage status stays empty (null) — only the derived
    // product-level trafficLight is floored.
    expect(project.ownedStages[0]?.status ?? null).toBeNull();
  });

  it("floors yellow for an at-risk own risk on an owned stage", () => {
    const section = mapRow(
      baseRow({
        projectStatuses: [fullProjectStatus({ projectId: OWNED_PROJECT, status: "green" })],
        risks: [coveringRisk("at-risk", ["Development"])],
      }),
    );

    expect(section.projects.find((p) => p.projectId === OWNED_PROJECT)?.trafficLight).toBe(
      "yellow",
    );
  });

  it("a stored red ProjectStatus does not outlive its risk: only the open risk counts", () => {
    const section = mapRow(
      baseRow({
        projectStatuses: [fullProjectStatus({ projectId: OWNED_PROJECT, status: "red" })],
        risks: [coveringRisk("at-risk", ["Development"])],
      }),
    );

    expect(section.projects.find((p) => p.projectId === OWNED_PROJECT)?.trafficLight).toBe(
      "yellow",
    );
  });

  // A risk on a stage the author does NOT own never floors the product (the
  // floor folds risks through OWNED stages only), so excluding the vacant stage
  // changes no health number — the risk stays listed, explaining the severity.
  it("a risk on a non-owned (vacant) stage does not floor health and stays listed", () => {
    const section = mapRow(
      baseRow({
        projectStatuses: [fullProjectStatus({ projectId: OWNED_PROJECT, status: "green" })],
        // Author owns Development; this blocked risk names Testing only.
        risks: [coveringRisk("blocked", ["Testing"])],
      }),
    );

    const project = section.projects.find((p) => p.projectId === OWNED_PROJECT);
    // The own stage is unmarked and the vacant Testing stage drives nothing.
    expect(project?.trafficLight).toBeNull();
    // The covering risk is still listed (explains any severity without a chip).
    expect(section.risks.map((r) => r.risk)).toContain("Own covering risk");
  });
});

// Activity pill floors from own records without rewriting stored status.
describe("mapPrismaToReportSection — activity derived-status floor", () => {
  const ACTIVITY_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const LINKED_PRODUCT = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

  const activityItem = (
    workflowStatus: "planned" | "in_progress" | "paused" | "postponed" | "done",
  ) =>
    fullItem({
      activityId: ACTIVITY_ID,
      text: "Activity item",
      workflowStatus,
      pausedReason: workflowStatus === "paused" ? "Paused for review" : null,
    });

  const activityRisk = (severity: string) =>
    fullRisk({ activityId: ACTIVITY_ID, risk: "Activity risk", severity });

  const activityRow = (over: {
    items?: ReturnType<typeof fullItem>[];
    risks?: ReturnType<typeof fullRisk>[];
    storedStatus?: TrafficLightStatus | null;
  }): FabricatedRow =>
    baseRow({
      items: over.items ?? [],
      risks: over.risks ?? [],
      activityStatuses: [
        {
          id: `${ACTIVITY_ID}-status`,
          reportSectionId: SECTION_ID,
          createdAt: FIXED_TIMESTAMP,
          updatedAt: FIXED_TIMESTAMP,
          activityId: ACTIVITY_ID,
          status: over.storedStatus ?? "green",
          titleOverride: null,
          note: null,
          activity: {
            name: "Jira triage duty",
            jiraAccounts: [],
            activityProducts: [{ product: { id: LINKED_PRODUCT, name: "CRM Portal" } }],
          },
        },
      ],
    });

  it("keeps an activity-parented item in the flat items array, product FK null", () => {
    const section = mapRow(activityRow({ items: [activityItem("in_progress")] }));
    expect(section.items).toHaveLength(1);
    expect(section.items[0]?.activityId).toBe(ACTIVITY_ID);
    expect(section.items[0]?.projectId ?? null).toBeNull();
  });

  it("joins linkedProducts (id + name) onto the activity", () => {
    const section = mapRow(activityRow({}));
    expect(section.activities[0]?.linkedProducts).toEqual([
      { productId: LINKED_PRODUCT, productName: "CRM Portal" },
    ]);
  });

  it("an item's progress status never floors the pill (alarms are risks)", () => {
    const section = mapRow(activityRow({ storedStatus: "green", items: [activityItem("paused")] }));
    expect(section.activities[0]?.status).toBe("green");
    expect(section.activities[0]?.derivedStatus).toBe("green");
  });

  it("floors at least yellow for a covering at-risk own risk", () => {
    const section = mapRow(
      activityRow({ storedStatus: "green", risks: [activityRisk("at-risk")] }),
    );
    expect(section.activities[0]?.derivedStatus).toBe("yellow");
  });

  it("floors red for a blocked own risk on a green pill", () => {
    const section = mapRow(
      activityRow({ storedStatus: "green", risks: [activityRisk("blocked")] }),
    );
    expect(section.activities[0]?.derivedStatus).toBe("red");
  });

  it("passes the stored status through when no own record floors it", () => {
    const section = mapRow(activityRow({ storedStatus: "green" }));
    expect(section.activities[0]?.derivedStatus).toBe("green");
  });
});
