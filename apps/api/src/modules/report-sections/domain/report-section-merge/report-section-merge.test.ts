import { type DraftSaveInput, type ReportSectionReadModel } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import { mergeSection } from "./report-section-merge";

const SECTION_ID = "11111111-1111-4111-8111-111111111111";
const REPORT_ID = "22222222-2222-4222-8222-222222222222";
const AUTHOR_ID = "33333333-3333-4333-8333-333333333333";
const PROJECT_ID = "44444444-4444-4444-8444-444444444444";
const STAGE_ID = "55555555-5555-4555-8555-555555555555";

const section: ReportSectionReadModel = {
  reportSectionId: SECTION_ID,
  reportId: REPORT_ID,
  authorId: AUTHOR_ID,
  authorName: "Alice Lead",
  authorRole: "lead",
  version: 1,
  status: "draft",
  submittedAt: null,
  late: false,
  projects: [
    {
      projectId: PROJECT_ID,
      projectName: "CRM Portal",
      trafficLight: null,
      ownedStages: [
        {
          stageId: STAGE_ID,
          stageName: "Development",
          sortOrder: 0,
          status: null,
        },
      ],
      stageSet: [],
      ownerGroupId: null,
    },
  ],
  referencedProjects: [],
  items: [],
  risks: [],
  decisions: [],
  activities: [],
  reviews: [],
};

const baseInput: DraftSaveInput = {
  reportSectionId: SECTION_ID,
  version: 1,
  status: "draft",
  projectStatuses: [],
  stageStatuses: [],
  activityStatuses: [],
  items: [],
  risks: [],
  decisions: [],
};

// Injected at the boundary; the pure seam must never read the wall clock.
const NOW = new Date("2026-05-29T12:00:00.000Z");

describe("mergeSection stored product status", () => {
  const greenSection: ReportSectionReadModel = {
    ...section,
    projects: [
      {
        projectId: PROJECT_ID,
        projectName: "CRM Portal",
        trafficLight: null,
        ownedStages: [
          {
            stageId: STAGE_ID,
            stageName: "Development",
            sortOrder: 0,
            status: "green",
          },
        ],
        stageSet: [],
        ownerGroupId: null,
      },
    ],
  };

  it("gives no status for a red stage mark without a risk, whatever the client sends", () => {
    const merged = mergeSection(
      section,
      {
        ...baseInput,
        projectStatuses: [{ projectId: PROJECT_ID, status: "red" }],
        stageStatuses: [{ projectId: PROJECT_ID, stageId: STAGE_ID, status: "red" }],
      },
      { nextStatus: "draft", now: NOW },
    );

    expect(merged.projects[0]?.trafficLight).toBeNull();
    expect(merged.projects[0]?.ownedStages[0]?.status).toBe("red");
  });

  it("does not leave a product red after its blocker is removed", () => {
    const blocker = {
      projectId: PROJECT_ID,
      risk: "Vendor outage",
      impact: "Release stops",
      mitigation: "Escalate",
      severity: "blocked" as const,
      stageNames: ["Development" as const],
    };
    const blocked = mergeSection(
      greenSection,
      { ...baseInput, risks: [blocker] },
      { nextStatus: "draft", now: NOW },
    );
    expect(blocked.projects[0]?.trafficLight).toBe("red");

    const resolved = mergeSection(
      blocked,
      { ...baseInput, projectStatuses: [{ projectId: PROJECT_ID, status: "red" }] },
      { nextStatus: "draft", now: NOW },
    );
    expect(resolved.projects[0]?.trafficLight).toBe("green");
  });

  it("preserves the author's unstaged mark separately from an unconfirmed signal", () => {
    const input: DraftSaveInput = {
      ...baseInput,
      projectStatuses: [{ projectId: PROJECT_ID, status: "yellow" }],
    };
    const withoutStages: ReportSectionReadModel = {
      ...section,
      projects: section.projects.map((project) => ({ ...project, ownedStages: [] })),
    };

    expect(
      mergeSection(section, input, { nextStatus: "draft", now: NOW }).projects[0]?.trafficLight,
    ).toBeNull();
    const saved = mergeSection(withoutStages, input, { nextStatus: "draft", now: NOW });
    expect(saved.projects[0]).toMatchObject({ reportedStatus: "yellow", trafficLight: null });
    const unchanged = mergeSection(saved, baseInput, { nextStatus: "draft", now: NOW });
    expect(unchanged.projects[0]).toMatchObject({ reportedStatus: "yellow", trafficLight: null });
  });

  it("keeps the persisted stage status when an entry omits status (never clears)", () => {
    const merged = mergeSection(
      greenSection,
      {
        ...baseInput,
        stageStatuses: [{ projectId: PROJECT_ID, stageId: STAGE_ID }],
      },
      { nextStatus: "draft", now: NOW },
    );

    expect(merged.projects[0]?.ownedStages[0]?.status).toBe("green");
  });

  it("clears the stage status on an explicit null (not omitted)", () => {
    const merged = mergeSection(
      greenSection,
      {
        ...baseInput,
        stageStatuses: [{ projectId: PROJECT_ID, stageId: STAGE_ID, status: null }],
      },
      { nextStatus: "draft", now: NOW },
    );

    expect(merged.projects[0]?.ownedStages[0]?.status).toBeNull();
    expect(greenSection.projects[0]?.ownedStages[0]?.status).toBe("green");
  });

  it("stamps the injected now as submittedAt on submit (deterministic seam)", () => {
    const merged = mergeSection(section, baseInput, { nextStatus: "submitted", now: NOW });

    expect(merged.submittedAt?.toISOString()).toBe(NOW.toISOString());
  });
});

describe("mergeSection activity title override", () => {
  const ACTIVITY_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const baseActivity: ReportSectionReadModel["activities"][number] = {
    activityId: ACTIVITY_ID,
    activityName: "Catalogue duty",
    status: "green",
    jiraAccounts: [],
    linkedProducts: [],
    derivedStatus: null,
    alarmFloor: null,
  };
  const activitySection: ReportSectionReadModel = {
    ...section,
    activities: [baseActivity],
  };
  const withOverrideActivity: ReportSectionReadModel["activities"][number] = {
    ...baseActivity,
    titleOverride: "Kept",
  };

  it("folds a written title override onto the seeded activity", () => {
    const merged = mergeSection(
      activitySection,
      {
        ...baseInput,
        activityStatuses: [{ activityId: ACTIVITY_ID, titleOverride: "Weekly duty" }],
      },
      { nextStatus: "draft", now: NOW },
    );

    expect(merged.activities[0]?.titleOverride).toBe("Weekly duty");
    expect(merged.activities[0]?.activityName).toBe("Catalogue duty");
  });

  it("preserves a persisted override when the entry omits it", () => {
    const withOverride: ReportSectionReadModel = {
      ...activitySection,
      activities: [withOverrideActivity],
    };
    const merged = mergeSection(
      withOverride,
      {
        ...baseInput,
        activityStatuses: [{ activityId: ACTIVITY_ID, status: "red" }],
      },
      { nextStatus: "draft", now: NOW },
    );

    expect(merged.activities[0]?.titleOverride).toBe("Kept");
  });

  it("clears the override on an explicit null", () => {
    const withOverride: ReportSectionReadModel = {
      ...activitySection,
      activities: [withOverrideActivity],
    };
    const merged = mergeSection(
      withOverride,
      {
        ...baseInput,
        activityStatuses: [{ activityId: ACTIVITY_ID, titleOverride: null }],
      },
      { nextStatus: "draft", now: NOW },
    );

    expect(merged.activities[0]?.titleOverride).toBeNull();
    expect(activitySection.activities[0]?.titleOverride).toBeUndefined();
  });
});

describe("mergeSection stageNames normalization", () => {
  it("normalizes an omitted stageNames key on activity-parented records to []", () => {
    // The write schema tolerates a missing stageNames key for
    // activity-parented rows, while read models always expose the array
    // ("activity rows use []"). mergeSection must normalize instead of
    // throwing a ZodError that escapes as INTERNAL_SERVER_ERROR.
    const merged = mergeSection(
      section,
      {
        ...baseInput,
        items: [
          {
            activityId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            type: "current",
            text: "Weekly duty",
            tag: "ops",
            workflowStatus: "in_progress",
            carriedOver: false,
          },
        ],
      },
      { nextStatus: "draft", now: NOW },
    );

    expect(merged.items[0]?.stageNames).toEqual([]);
  });
});
