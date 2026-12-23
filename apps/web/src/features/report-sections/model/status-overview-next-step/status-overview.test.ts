import { describe, expect, it } from "vitest";

import { makeReportSectionFixture } from "../../../../test-utils/report-section-fixtures";
import { projectStatusOverview } from "./status-overview";
import {
  CURRENT_ACTIVITY,
  CURRENT_PRODUCT,
  HISTORICAL_ACTIVITY,
  HISTORICAL_PRODUCT,
  item,
  LINKED_PRODUCT_A,
  LINKED_PRODUCT_B,
  RESOLVED_STABLE,
  STABLE_CONTINUED,
  STABLE_UNPLANNED,
  WON_T_DO_RESOLUTION,
} from "./status-overview.fixtures";

describe("projectStatusOverview", () => {
  it("projects the canonical covering risk explanation only on the live covered item", () => {
    const source = item({
      id: "risk-covered",
      stableId: STABLE_CONTINUED,
      projectId: CURRENT_PRODUCT,
      type: "current",
      text: "Covered work",
    });
    const section = makeReportSectionFixture({
      projects: [
        {
          projectId: CURRENT_PRODUCT,
          projectName: "Product",
          trafficLight: "green",
        },
      ],
      items: [
        {
          ...source,
          stageNames: ["Development"],
          nextStepText: "Next commitment",
        },
      ],
      risks: [
        {
          id: "risk-1",
          projectId: CURRENT_PRODUCT,
          stageNames: ["Development"],
          severity: "blocked",
          risk: "Access unavailable",
          impact: "Cannot ship",
          mitigation: "Escalate",
        },
      ],
    });
    const model = projectStatusOverview(
      {
        current: {
          reportId: section.reportId,
          periodStart: new Date("2026-10-19"),
          periodEnd: new Date("2026-10-25"),
          section,
        },
        predecessor: { availability: "unavailable", reason: "no_predecessor" },
      },
      { currentItemsEditable: true },
    );
    expect(model.units[0]?.columns.currentWeek.items[0]).toMatchObject({
      statusRiskText: "Access unavailable",
      nextStepText: "Next commitment",
    });
    expect(model.units[0]?.columns.nextWeek.items[0]?.statusRiskText).toBeNull();
  });
  it.each([
    ["Escalate", "blocked"],
    ["", "on-track"],
  ] as const)("lets a risk with mitigation %j color its stage %s", (mitigation, status) => {
    const section = makeReportSectionFixture({
      projects: [
        {
          projectId: CURRENT_PRODUCT,
          projectName: "Product",
          trafficLight: "green",
          ownedStages: [
            {
              stageId: "10000000-0000-4000-8000-0000000000d1",
              stageName: "Development",
              sortOrder: 0,
              status: "green",
            },
          ],
        },
      ],
      risks: [
        {
          id: "risk-1",
          projectId: CURRENT_PRODUCT,
          stageNames: ["Development"],
          severity: "blocked",
          risk: "Access unavailable",
          impact: "Cannot ship",
          mitigation,
        },
      ],
    });
    const model = projectStatusOverview({
      current: {
        reportId: section.reportId,
        periodStart: new Date("2026-10-19"),
        periodEnd: new Date("2026-10-25"),
        section,
      },
      predecessor: { availability: "unavailable", reason: "no_predecessor" },
    });

    expect(model.units[0]?.stages).toMatchObject([{ name: "Development", status }]);
    expect(model.units[0]?.status).toBe(status);
  });
  it("projects products and activities as peers exactly once and appends historical parents", () => {
    const currentSection = makeReportSectionFixture({
      projects: [
        {
          projectId: CURRENT_PRODUCT,
          projectName: "Current product",
          trafficLight: "green",
        },
      ],
      activities: [
        {
          activityId: CURRENT_ACTIVITY,
          activityName: "Current activity",
          titleOverride: "Weekly override",
          status: "green",
          linkedProducts: [
            { productId: LINKED_PRODUCT_A, productName: "Alpha" },
            { productId: LINKED_PRODUCT_B, productName: "Beta" },
          ],
        },
      ],
      items: [
        item({
          id: "10000000-0000-4000-8000-000000000030",
          stableId: STABLE_CONTINUED,
          projectId: CURRENT_PRODUCT,
          type: "current",
          text: "Continued delivery",
        }),
        item({
          id: "10000000-0000-4000-8000-000000000031",
          stableId: STABLE_UNPLANNED,
          activityId: CURRENT_ACTIVITY,
          type: "current",
          text: "Unplanned support",
        }),
      ],
    });
    const previousSection = {
      ...makeReportSectionFixture({
        projects: [
          {
            projectId: CURRENT_PRODUCT,
            projectName: "Current product",
            trafficLight: "green",
          },
          {
            projectId: HISTORICAL_PRODUCT,
            projectName: "Retired product",
            trafficLight: "yellow",
          },
        ],
        activities: [
          {
            activityId: CURRENT_ACTIVITY,
            activityName: "Current activity",
            titleOverride: "Weekly override",
            status: "green",
          },
          {
            activityId: HISTORICAL_ACTIVITY,
            activityName: "Former duty",
            status: "red",
          },
        ],
        items: [
          item({
            id: "10000000-0000-4000-8000-000000000032",
            stableId: STABLE_CONTINUED,
            projectId: CURRENT_PRODUCT,
            type: "next",
            text: "Agreed delivery",
          }),
          item({
            id: "10000000-0000-4000-8000-000000000033",
            stableId: "10000000-0000-4000-8000-000000000022",
            projectId: HISTORICAL_PRODUCT,
            type: "next",
            text: "Historical commitment",
          }),
          item({
            id: "10000000-0000-4000-8000-000000000034",
            stableId: "10000000-0000-4000-8000-000000000023",
            activityId: HISTORICAL_ACTIVITY,
            type: "next",
            text: "Historical duty",
          }),
        ],
      }),
      status: "submitted" as const,
    };

    const result = projectStatusOverview(
      {
        current: {
          reportId: currentSection.reportId,
          periodStart: new Date("2026-08-31T00:00:00.000Z"),
          periodEnd: new Date("2026-09-06T00:00:00.000Z"),
          section: currentSection,
        },
        predecessor: {
          availability: "available",
          source: "submitted",
          reportId: previousSection.reportId,
          periodStart: new Date("2026-08-24T00:00:00.000Z"),
          periodEnd: new Date("2026-08-30T00:00:00.000Z"),
          section: previousSection,
        },
      },
      { currentItemsEditable: true },
    );

    expect(result.units.map((unit) => [unit.kind, unit.name])).toEqual([
      ["product", "Current product"],
      ["product", "Retired product"],
      ["activity", "Weekly override"],
      ["activity", "Former duty"],
    ]);
    expect(result.units.filter((unit) => unit.id === CURRENT_ACTIVITY)).toHaveLength(1);
    expect(result.units[2]?.linkedProducts).toEqual(["Alpha", "Beta"]);
    expect(result.units[1]?.historical).toBe(true);
    expect(result.units[3]?.historical).toBe(true);
    expect(result.units[0]?.columns.currentWeek.items[0]?.continuity).toBe("continued");
    expect(result.units[0]?.columns.currentWeek.items[0]).toMatchObject({
      recordId: "10000000-0000-4000-8000-000000000030",
      source: "current",
      editTarget: {
        recordId: "10000000-0000-4000-8000-000000000030",
        source: "current",
      },
    });
    expect(result.units[0]?.columns.priorCommitments.items[0]?.editTarget).toBeNull();
    expect(result.units[2]?.columns.currentWeek.items[0]?.continuity).toBe("unplanned");
    expect(result.sourceCounts).toEqual({
      previouslyPlanned: 3,
      currentWeek: 2,
      nextWeek: 0,
    });
    expect(
      result.units.reduce((count, unit) => count + unit.columns.priorCommitments.items.length, 0),
    ).toBe(result.sourceCounts.previouslyPlanned);
    expect(
      result.units.reduce((count, unit) => count + unit.columns.currentWeek.items.length, 0),
    ).toBe(result.sourceCounts.currentWeek);
    expect(
      result.units.reduce((count, unit) => count + unit.columns.nextWeek.items.length, 0),
    ).toBe(result.sourceCounts.nextWeek);
  });

  it("summarizes changes for a current item with a previous-week predecessor", () => {
    const currentSection = makeReportSectionFixture({
      projects: [
        {
          projectId: CURRENT_PRODUCT,
          projectName: "Payments",
          trafficLight: "green",
          ownedStages: [
            {
              stageId: "10000000-0000-4000-8000-0000000000e1",
              stageName: "Development",
              sortOrder: 0,
              status: "green",
            },
          ],
        },
      ],
      items: [
        {
          ...item({
            id: "10000000-0000-4000-8000-0000000000e2",
            stableId: STABLE_CONTINUED,
            projectId: CURRENT_PRODUCT,
            type: "current",
            text: "Delivered v2",
          }),
          workflowStatus: "done",
          stageNames: ["Development"],
        },
      ],
    });
    const previousSection = makeReportSectionFixture({
      reportId: "a0000000-0000-4000-8000-0000000000e3",
      projects: [
        {
          projectId: CURRENT_PRODUCT,
          projectName: "Payments",
          trafficLight: "green",
        },
      ],
      items: [
        {
          ...item({
            id: "10000000-0000-4000-8000-0000000000e4",
            stableId: STABLE_CONTINUED,
            projectId: CURRENT_PRODUCT,
            type: "next",
            text: "Deliver v1",
          }),
          workflowStatus: "planned",
        },
      ],
    });
    const result = projectStatusOverview({
      current: {
        reportId: currentSection.reportId,
        periodStart: new Date("2026-08-31T00:00:00.000Z"),
        periodEnd: new Date("2026-09-06T00:00:00.000Z"),
        section: currentSection,
      },
      predecessor: {
        availability: "available",
        source: "submitted",
        reportId: previousSection.reportId,
        periodStart: new Date("2026-08-24T00:00:00.000Z"),
        periodEnd: new Date("2026-08-30T00:00:00.000Z"),
        section: { ...previousSection, status: "submitted" },
      },
    });
    expect(result.units[0]?.columns.currentWeek.items[0]?.weekChanges).toEqual([
      { kind: "status", from: "planned", to: "done" },
      { kind: "text" },
    ]);
  });

  it("derives product health from risk-floored owned stages without activity bleed", () => {
    const currentSection = makeReportSectionFixture({
      projects: [
        {
          projectId: CURRENT_PRODUCT,
          projectName: "Payments",
          trafficLight: "green",
          ownedStages: [
            {
              stageId: "10000000-0000-4000-8000-000000000040",
              stageName: "Development",
              sortOrder: 0,
              status: "green",
            },
          ],
        },
      ],
      activities: [
        {
          activityId: CURRENT_ACTIVITY,
          activityName: "Incident duty",
          status: "green",
          derivedStatus: "red",
        },
      ],
      risks: [
        {
          id: "10000000-0000-4000-8000-000000000041",
          stableId: "10000000-0000-4000-8000-000000000042",
          projectId: CURRENT_PRODUCT,
          risk: "Vendor delay",
          impact: "Release delay",
          mitigation: "Escalate",
          severity: "at-risk",
          stageNames: ["Development"],
        },
      ],
    });

    const result = projectStatusOverview({
      current: {
        reportId: currentSection.reportId,
        periodStart: new Date("2026-08-31T00:00:00.000Z"),
        periodEnd: new Date("2026-09-06T00:00:00.000Z"),
        section: currentSection,
      },
      predecessor: {
        availability: "unavailable",
        reason: "no_predecessor",
      },
    });

    expect(result.units[0]).toMatchObject({
      kind: "product",
      status: "at-risk",
      stages: [{ name: "Development", status: "at-risk" }],
    });
    expect(result.units[1]).toMatchObject({
      kind: "activity",
      status: "blocked",
    });
    expect(result.units[0]?.status).not.toBe(result.units[1]?.status);
    expect(result.units[0]?.columns.priorCommitments).toEqual({
      availability: "unavailable",
      reason: "No previous reporting period",
      items: [],
    });
    expect(result.periods).toEqual({
      previouslyPlanned: null,
      currentWeek: "Aug 31–Sep 6",
      nextWeek: "Sep 7–13",
    });
  });

  it("projects current items from the live editor draft and keeps read-only items inert", () => {
    const serverSection = makeReportSectionFixture({
      projects: [
        {
          projectId: CURRENT_PRODUCT,
          projectName: "Payments",
          trafficLight: "green",
        },
      ],
      items: [
        item({
          id: "10000000-0000-4000-8000-000000000050",
          stableId: STABLE_CONTINUED,
          projectId: CURRENT_PRODUCT,
          type: "current",
          text: "Server text",
        }),
      ],
    });
    const liveDraft = {
      ...serverSection,
      items: serverSection.items.map((entry) => ({
        ...entry,
        text: "Unsaved editor text",
        carriedOver: true,
      })),
    };
    const output = {
      current: {
        reportId: serverSection.reportId,
        periodStart: new Date("2026-08-31T00:00:00.000Z"),
        periodEnd: new Date("2026-09-06T00:00:00.000Z"),
        section: serverSection,
      },
      predecessor: {
        availability: "unavailable" as const,
        reason: "no_predecessor" as const,
      },
    };

    const editable = projectStatusOverview(output, {
      currentSection: liveDraft,
      currentItemsEditable: true,
    });
    const readOnly = projectStatusOverview(output, {
      currentSection: liveDraft,
      currentItemsEditable: false,
    });

    expect(editable.units[0]?.columns.currentWeek.items[0]?.text).toBe("Unsaved editor text");
    expect(editable.units[0]?.columns.currentWeek.items[0]?.editTarget).not.toBeNull();
    expect(editable.units[0]?.columns.currentWeek.items[0]?.needsConfirmation).toBe(true);
    expect(readOnly.units[0]?.columns.currentWeek.items[0]?.editTarget).toBeNull();
    expect(readOnly.units[0]?.columns.currentWeek.items[0]?.needsConfirmation).toBe(true);
    expect(readOnly.units[0]?.columns.currentWeek.items[0]?.canResolve).toBe(false);
  });

  it("preserves resolution audit metadata, keeps cancelled plans non-editable, and counts rendered rows", () => {
    const currentSection = makeReportSectionFixture({
      projects: [
        {
          projectId: CURRENT_PRODUCT,
          projectName: "Payments",
          trafficLight: "green",
        },
      ],
      items: [
        {
          id: "10000000-0000-4000-8000-000000000027",
          stableId: RESOLVED_STABLE,
          projectId: CURRENT_PRODUCT,
          type: "current",
          text: "Cancelled delivery",
          tag: "delivery",
          workflowStatus: "done",
          carriedOver: false,
          resolution: WON_T_DO_RESOLUTION,
          outcomeHistory: [],
        },
      ],
    });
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
          {
            id: "10000000-0000-4000-8000-000000000028",
            stableId: RESOLVED_STABLE,
            projectId: CURRENT_PRODUCT,
            type: "current",
            text: "Cancelled prior commitment",
            tag: "delivery",
            workflowStatus: "done",
            carriedOver: false,
            resolution: WON_T_DO_RESOLUTION,
            outcomeHistory: [],
          },
        ],
      }),
      status: "submitted" as const,
    };

    const result = projectStatusOverview(
      {
        current: {
          reportId: currentSection.reportId,
          periodStart: new Date("2026-08-31T00:00:00.000Z"),
          periodEnd: new Date("2026-09-06T00:00:00.000Z"),
          section: currentSection,
        },
        predecessor: {
          availability: "available",
          source: "submitted",
          reportId: previousSection.reportId,
          periodStart: new Date("2026-08-24T00:00:00.000Z"),
          periodEnd: new Date("2026-08-30T00:00:00.000Z"),
          section: previousSection,
        },
      },
      { currentItemsEditable: true },
    );

    const unit = result.units[0];
    expect(unit?.columns.priorCommitments.items[0]).toMatchObject({
      resolution: WON_T_DO_RESOLUTION,
      canResolve: false,
      canRestore: false,
    });
    expect(unit?.columns.currentWeek.items[0]).toMatchObject({
      resolution: WON_T_DO_RESOLUTION,
      editTarget: null,
      canResolve: false,
      canRestore: true,
    });
    // Resolved rows stay visible, and each source count equals its rendered
    // item count — including the resolved rows.
    expect(result.sourceCounts).toEqual({
      previouslyPlanned: 1,
      currentWeek: 1,
      nextWeek: 0,
    });
  });

  it("offers prior resolution only when no current record already owns its stable identity", () => {
    const currentSection = makeReportSectionFixture({
      projects: [
        {
          projectId: CURRENT_PRODUCT,
          projectName: "Payments",
          trafficLight: "green",
        },
      ],
      items: [
        item({
          id: "10000000-0000-4000-8000-000000000029",
          stableId: STABLE_CONTINUED,
          projectId: CURRENT_PRODUCT,
          type: "current",
          text: "Already resolved from prior",
        }),
      ],
    });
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
            id: "10000000-0000-4000-8000-000000000030",
            stableId: STABLE_CONTINUED,
            projectId: CURRENT_PRODUCT,
            type: "next",
            text: "Linked prior plan",
          }),
          item({
            id: "10000000-0000-4000-8000-000000000031",
            stableId: STABLE_UNPLANNED,
            projectId: CURRENT_PRODUCT,
            type: "next",
            text: "Unlinked prior plan",
          }),
        ],
      }),
      status: "submitted" as const,
    };

    const result = projectStatusOverview(
      {
        current: {
          reportId: currentSection.reportId,
          periodStart: new Date("2026-08-31T00:00:00.000Z"),
          periodEnd: new Date("2026-09-06T00:00:00.000Z"),
          section: currentSection,
        },
        predecessor: {
          availability: "available",
          source: "submitted",
          reportId: previousSection.reportId,
          periodStart: new Date("2026-08-24T00:00:00.000Z"),
          periodEnd: new Date("2026-08-30T00:00:00.000Z"),
          section: previousSection,
        },
      },
      { currentItemsEditable: true },
    );

    expect(result.units[0]?.columns.priorCommitments.items).toMatchObject([
      { text: "Linked prior plan", canResolve: false },
      { text: "Unlinked prior plan", canResolve: true },
    ]);
  });
});
