import { describe, expect, it } from "vitest";

import { makeReportSectionFixture } from "../../../test-utils/report-section-fixtures";
import { statusOverviewProgressLabel } from "../ui/status-overview-item-metadata";
import { projectStatusOverview } from "./status-overview";
import {
  CURRENT_PRODUCT,
  item,
  overviewActionItem,
  WON_T_DO_RESOLUTION,
} from "./status-overview.fixtures";
import { statusOverviewItemActions } from "./status-overview-items";

describe("projectStatusOverview", () => {
  it("derives the verdict of a Previous item from the selected week's record", () => {
    const ids = [31, 32, 33, 34].map(
      (n) => `10000000-0000-4000-8000-0000000000${String(n)}`,
    );
    const stable = [41, 42, 43].map(
      (n) => `10000000-0000-4000-8000-0000000000${String(n)}`,
    );
    const parent = { projectId: CURRENT_PRODUCT };
    const projects = [
      {
        projectId: CURRENT_PRODUCT,
        projectName: "Payments",
        trafficLight: "green" as const,
      },
    ];
    const currentSection = makeReportSectionFixture({
      projects,
      items: [
        {
          ...item({
            id: ids[0] ?? "",
            stableId: stable[0] ?? "",
            ...parent,
            type: "current",
            text: "Shipped",
          }),
          workflowStatus: "done" as const,
        },
        {
          ...item({
            id: ids[1] ?? "",
            stableId: stable[1] ?? "",
            ...parent,
            type: "current",
            text: "Suggested",
          }),
          workflowStatus: "planned" as const,
          carriedOver: true,
        },
      ],
    });
    const previousSection = {
      ...makeReportSectionFixture({
        projects,
        items: stable.map((stableId, index) =>
          item({
            id: ids[index + 1] ?? "",
            stableId,
            ...parent,
            type: "next",
            text: ["Shipped plan", "Suggested plan", "Open plan"][index] ?? "",
          }),
        ),
      }),
      status: "submitted" as const,
    };
    const output = {
      current: {
        reportId: currentSection.reportId,
        periodStart: new Date("2026-08-31T00:00:00.000Z"),
        periodEnd: new Date("2026-09-06T00:00:00.000Z"),
        section: currentSection,
      },
      predecessor: {
        availability: "available" as const,
        source: "submitted" as const,
        reportId: previousSection.reportId,
        periodStart: new Date("2026-08-24T00:00:00.000Z"),
        periodEnd: new Date("2026-08-30T00:00:00.000Z"),
        section: previousSection,
      },
    };
    const verdicts = (editable: boolean) =>
      projectStatusOverview(output, {
        currentItemsEditable: editable,
      }).units[0]?.columns.priorCommitments.items.map((entry) => entry.verdict);

    expect(verdicts(true)).toEqual(["done", "pending", "pending"]);
    expect(verdicts(false)).toEqual(["done", "pending", "pending"]);
    expect(
      projectStatusOverview(output, {
        currentItemsEditable: true,
      }).units[0]?.columns.currentWeek.items.map((entry) => entry.verdict),
    ).toEqual([undefined, undefined]);
  });

  // MOVE-ORDER: reuse the collection order and preserve text/status plus the
  // linked source identity — no re-sorting, no fractional index, no date sort.
  it("reuses the collection order for continuation and promotion", () => {
    const records = [
      {
        id: "10000000-0000-4000-8000-000000000031",
        stableId: "10000000-0000-4000-8000-000000000041",
        projectId: CURRENT_PRODUCT,
        type: "current" as const,
        text: "First result",
      },
      {
        id: "10000000-0000-4000-8000-000000000032",
        stableId: "10000000-0000-4000-8000-000000000042",
        projectId: CURRENT_PRODUCT,
        type: "current" as const,
        text: "Second result",
      },
    ];
    const project = (
      items: readonly ReturnType<typeof item>[],
    ): ReturnType<typeof projectStatusOverview> =>
      projectStatusOverview({
        current: {
          reportId: "10000000-0000-4000-8000-000000000051",
          periodStart: new Date("2026-08-31T00:00:00.000Z"),
          periodEnd: new Date("2026-09-06T00:00:00.000Z"),
          section: makeReportSectionFixture({
            projects: [
              {
                projectId: CURRENT_PRODUCT,
                projectName: "Current product",
                trafficLight: "green",
              },
            ],
            items: [...items],
          }),
        },
        predecessor: {
          availability: "unavailable",
          reason: "no_predecessor",
        },
      });
    const lane = (result: ReturnType<typeof projectStatusOverview>) =>
      result.units[0]?.columns.currentWeek.items ?? [];

    const plain = project(records.map((record) => item(record)));
    const continued = project(
      records.map((record, index) =>
        index === 1
          ? { ...item(record), nextStepText: "Linked next step" }
          : item(record),
      ),
    );
    const promoted = project(
      records.map((record, index) =>
        index === 1
          ? {
              ...item(record),
              text: "Promoted next step",
              nextStepText: null,
            }
          : item(record),
      ),
    );

    expect(lane(continued).map((entry) => entry.stableId)).toEqual(
      lane(plain).map((entry) => entry.stableId),
    );
    expect(lane(promoted).map((entry) => entry.stableId)).toEqual(
      lane(plain).map((entry) => entry.stableId),
    );
    expect(lane(plain)[0]).toMatchObject({
      text: "First result",
      workflowStatus: "in_progress",
    });
    expect(lane(continued)[1]).toMatchObject({
      stableId: records[1]?.stableId,
      text: "Second result",
      workflowStatus: "in_progress",
    });
    // The linked commitment is projected into the Next lane under the same
    // lineage while its source record keeps its place in Current.
    expect(
      continued.units[0]?.columns.nextWeek.items.find(
        (entry) => entry.text === "Linked next step",
      ),
    ).toMatchObject({
      stableId: records[1]?.stableId,
      source: "next",
      text: "Linked next step",
    });
    expect(lane(promoted)[1]).toMatchObject({
      stableId: records[1]?.stableId,
      text: "Promoted next step",
      workflowStatus: "in_progress",
    });
  });

  it("keeps lineage comments on the lane that owns the record", () => {
    const records = [
      {
        id: "10000000-0000-4000-8000-000000000041",
        stableId: "10000000-0000-4000-8000-000000000051",
      },
      {
        id: "10000000-0000-4000-8000-000000000042",
        stableId: "10000000-0000-4000-8000-000000000052",
      },
    ];
    const comment = {
      id: "10000000-0000-4000-8000-000000000061",
      reviewerId: "10000000-0000-4000-8000-000000000062",
      reviewerName: "Head",
      text: "Please clarify the rollout",
      createdAt: new Date("2026-09-10T09:00:00.000Z"),
    };
    const project = (
      nextStepText: string | null,
    ): ReturnType<typeof projectStatusOverview> =>
      projectStatusOverview({
        current: {
          reportId: "10000000-0000-4000-8000-000000000051",
          periodStart: new Date("2026-08-31T00:00:00.000Z"),
          periodEnd: new Date("2026-09-06T00:00:00.000Z"),
          section: makeReportSectionFixture({
            projects: [
              {
                projectId: CURRENT_PRODUCT,
                projectName: "Current product",
                trafficLight: "green",
              },
            ],
            items: records.map((record, index) =>
              item({
                ...record,
                projectId: CURRENT_PRODUCT,
                type: "current" as const,
                text: `Result ${index + 1}`,
                comments: [comment],
                ...(index === 1 ? { nextStepText } : {}),
              }),
            ),
          }),
        },
        predecessor: {
          availability: "unavailable",
          reason: "no_predecessor",
        },
      });

    const continued = project("Linked next step");
    const second = records[1];
    if (!second) throw new Error("Expected a second seeded record");
    const currentRow = continued.units[0]?.columns.currentWeek.items.find(
      (entry) => entry.stableId === second.stableId,
    );
    const linkedRow = continued.units[0]?.columns.nextWeek.items.find(
      (entry) => entry.text === "Linked next step",
    );

    expect(currentRow?.comments).toHaveLength(1);
    // The linked Next projection shares the same record's discussion.
    expect(linkedRow?.stableId).toBe(second.stableId);
    expect(linkedRow?.comments).toEqual(currentRow?.comments);
  });

  it("keeps previous-lane comments, the only projection of that record", () => {
    const comment = {
      id: "10000000-0000-4000-8000-000000000071",
      reviewerId: "10000000-0000-4000-8000-000000000072",
      reviewerName: "Head",
      text: "Carry this into the next period",
      createdAt: new Date("2026-09-10T09:00:00.000Z"),
    };
    const previousSection = {
      ...makeReportSectionFixture({
        projects: [
          {
            projectId: CURRENT_PRODUCT,
            projectName: "Payments",
            trafficLight: "green",
          },
        ],
        items: [
          item({
            id: "10000000-0000-4000-8000-000000000073",
            stableId: "10000000-0000-4000-8000-000000000074",
            projectId: CURRENT_PRODUCT,
            type: "next",
            text: "Previous period result",
            comments: [comment],
          }),
        ],
      }),
      status: "submitted" as const,
    };
    const result = projectStatusOverview({
      current: {
        reportId: "10000000-0000-4000-8000-000000000051",
        periodStart: new Date("2026-08-31T00:00:00.000Z"),
        periodEnd: new Date("2026-09-06T00:00:00.000Z"),
        section: makeReportSectionFixture({
          projects: [
            {
              projectId: CURRENT_PRODUCT,
              projectName: "Payments",
              trafficLight: "green",
            },
          ],
          items: [],
        }),
      },
      predecessor: {
        availability: "available",
        source: "submitted",
        reportId: previousSection.reportId,
        periodStart: new Date("2026-08-24T00:00:00.000Z"),
        periodEnd: new Date("2026-08-30T00:00:00.000Z"),
        section: previousSection,
      },
    });

    const previous = result.units[0]?.columns.priorCommitments.items.find(
      (entry) => entry.text === "Previous period result",
    );
    expect(previous?.source).toBe("previous");
    expect(previous?.comments).toHaveLength(1);
  });
});

describe("statusOverviewItemActions", () => {
  it("gives an editable active item one status menu and one quiet overflow", () => {
    expect(statusOverviewItemActions(overviewActionItem({}))).toEqual({
      primary: "status",
      secondary: ["edit", "move"],
      recovery: [],
    });
  });

  it("keeps the same status menu on unconfirmed carried items", () => {
    for (const workflowStatus of ["planned", "in_progress"] as const) {
      expect(
        statusOverviewItemActions(
          overviewActionItem({ needsConfirmation: true, workflowStatus }),
        ),
      ).toEqual({
        primary: "status",
        secondary: ["edit", "move"],
        recovery: [],
      });
    }
  });

  it("keeps the status menu on a done item so it can be reopened", () => {
    expect(
      statusOverviewItemActions(overviewActionItem({ workflowStatus: "done" })),
    ).toEqual({
      primary: "status",
      secondary: ["edit"],
      recovery: [],
    });
  });

  it("withholds the status menu from read-only items", () => {
    expect(
      statusOverviewItemActions(
        overviewActionItem({ canResolve: false, editTarget: null }),
      ),
    ).toEqual({ primary: null, secondary: [], recovery: [] });
  });

  it("withholds the status menu from an uneditable carried item", () => {
    expect(
      statusOverviewItemActions(
        overviewActionItem({
          needsConfirmation: true,
          editTarget: null,
          canResolve: false,
          canRestore: true,
          resolution: WON_T_DO_RESOLUTION,
        }),
      ),
    ).toEqual({
      primary: null,
      secondary: [],
      recovery: ["restore"],
    });
  });

  it("keeps paused and postponed items on the same status menu", () => {
    for (const workflowStatus of ["paused", "postponed"] as const) {
      expect(
        statusOverviewItemActions(
          overviewActionItem({
            workflowStatus,
            pausedReason:
              workflowStatus === "paused" ? "Waiting for legal" : null,
          }),
        ),
      ).toEqual({
        primary: "status",
        secondary: ["edit", "move"],
        recovery: [],
      });
    }
  });

  it("keeps the linked next-step projection movable, with no status of its own", () => {
    expect(
      statusOverviewItemActions(
        overviewActionItem({
          source: "next",
          workflowStatus: "planned",
          editTarget: {
            recordId: "record-1",
            source: "current",
            focusNextStep: true,
          },
        }),
      ),
    ).toEqual({
      primary: null,
      secondary: ["move"],
      recovery: [],
    });
  });

  it("keeps Previous informational with only the explicit replan action", () => {
    expect(
      statusOverviewItemActions(
        overviewActionItem({
          source: "previous",
          editTarget: null,
          canResolve: true,
        }),
      ),
    ).toEqual({ primary: null, secondary: [], recovery: ["replan"] });
    expect(
      statusOverviewItemActions(
        overviewActionItem({
          source: "previous",
          editTarget: null,
          canResolve: false,
        }),
      ),
    ).toEqual({ primary: null, secondary: [], recovery: [] });
  });

  it("leaves a pending Previous verdict to the rail, with no replan", () => {
    expect(
      statusOverviewItemActions(
        overviewActionItem({
          source: "previous",
          editTarget: null,
          canResolve: true,
          verdict: "pending",
        }),
      ),
    ).toEqual({ primary: null, secondary: [], recovery: [] });
  });

  it("keeps a resolved item restorable without competing primaries", () => {
    expect(
      statusOverviewItemActions(
        overviewActionItem({
          resolution: WON_T_DO_RESOLUTION,
          editTarget: null,
          canResolve: false,
          canRestore: true,
        }),
      ),
    ).toEqual({ primary: null, secondary: [], recovery: ["restore"] });
  });
});

describe("statusOverviewProgressLabel", () => {
  it("states that carried planned work was not updated this week", () => {
    expect(
      statusOverviewProgressLabel(
        overviewActionItem({
          needsConfirmation: true,
          workflowStatus: "planned",
        }),
      ),
    ).toBe("Planned · not updated this week");
  });

  it("states that carried in-progress work continued but was not updated", () => {
    expect(
      statusOverviewProgressLabel(
        overviewActionItem({
          needsConfirmation: true,
          workflowStatus: "in_progress",
        }),
      ),
    ).toBe("Continued · not updated this week");
  });

  it("keeps ordinary progress labels untouched", () => {
    expect(
      statusOverviewProgressLabel(
        overviewActionItem({ workflowStatus: "planned" }),
      ),
    ).toBe("Not started");
    expect(
      statusOverviewProgressLabel(
        overviewActionItem({ source: "next", workflowStatus: "planned" }),
      ),
    ).toBe("Planned");
    expect(
      statusOverviewProgressLabel(
        overviewActionItem({ workflowStatus: "in_progress" }),
      ),
    ).toBe("In progress");
    expect(
      statusOverviewProgressLabel(
        overviewActionItem({
          workflowStatus: "paused",
          pausedReason: "Waiting for legal",
        }),
      ),
    ).toBe("Paused");
  });
});
