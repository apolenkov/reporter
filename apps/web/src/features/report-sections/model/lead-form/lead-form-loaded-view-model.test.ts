import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import type { CrossAuthorRow } from "../item-status/lead-cross-author";
import type { CrossAuthorContentRow } from "../item-status/lead-cross-author-content";
import {
  ACTIVITY_ID,
  CURRENT_ITEM_ID,
  DECISION_ID,
  PROJECT_ID,
} from "./draft/lead-form-draft-merge-test-fixtures";
import { buildLeadFormLoadedViewModel } from "./lead-form-loaded-view-model";
import {
  CURRENT_ITEM_RANK,
  FOREIGN_AUTHOR_ID,
  foreignRowIds,
  makeEveryoneInput,
  makeHistoryEntry,
  makeInput,
  makeSection,
  NEXT_ITEM_ID,
  NEXT_ITEM_RANK,
} from "./lead-form-loaded-view-model.fixtures";

describe("cross-author loaded display gating", () => {
  it("merges foreign read-only rows when Everyone is hydrated on an own deck", () => {
    const vm = buildLeadFormLoadedViewModel(makeEveryoneInput());

    expect(foreignRowIds(vm.currentWeekItems)).toEqual([`foreign:${FOREIGN_AUTHOR_ID}:fi-current`]);
    expect(foreignRowIds(vm.nextWeekItems)).toEqual([`foreign:${FOREIGN_AUTHOR_ID}:fi-next`]);
    expect(foreignRowIds(vm.risks)).toEqual([`foreign:${FOREIGN_AUTHOR_ID}:fr-1`]);
    expect(foreignRowIds(vm.decisions)).toEqual([`foreign:${FOREIGN_AUTHOR_ID}:fd-1`]);
    // Own rows lead; the merged foreign rows are flagged read-only. The
    // `foreign` flag is load-bearing: the draft-merge handlers strip flagged
    // rows, so losing it would fold co-author records into the saved draft.
    expect(vm.currentWeekItems[0]?.id).toBe(CURRENT_ITEM_ID);
    expect(vm.currentWeekItems.filter((item) => item.foreign === true)).toHaveLength(1);
    expect(
      vm.nextWeekItems.find((item) => item.id === `foreign:${FOREIGN_AUTHOR_ID}:fi-next`)?.foreign,
    ).toBe(true);
    expect(vm.risks.find((risk) => risk.id === `foreign:${FOREIGN_AUTHOR_ID}:fr-1`)?.foreign).toBe(
      true,
    );
    expect(
      vm.decisions.find((decision) => decision.id === `foreign:${FOREIGN_AUTHOR_ID}:fd-1`)?.foreign,
    ).toBe(true);
  });

  it.each([
    ["Mine selected", { isEveryone: false }],
    ["visibility not hydrated", { visibilityHydrated: false }],
    ["foreign slides deck", { isForeignSlidesDeck: true }],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("excludes foreign full-content rows when %s", (_label, overrides) => {
    const vm = buildLeadFormLoadedViewModel(makeEveryoneInput(overrides));

    expect(foreignRowIds(vm.currentWeekItems)).toEqual([]);
    expect(foreignRowIds(vm.nextWeekItems)).toEqual([]);
    expect(foreignRowIds(vm.risks)).toEqual([]);
    expect(foreignRowIds(vm.decisions)).toEqual([]);
  });

  it("fills cross-author assignees onto locked stages only in Everyone", () => {
    const section = makeSection();
    const withDesign: ReportSectionReadModel = {
      ...section,
      projects: section.projects.map((project) => ({
        ...project,
        stageSet: [
          {
            stageId: "stage-development",
            stageName: "Development",
            sortOrder: 1,
          },
          { stageId: "stage-testing", stageName: "Testing", sortOrder: 2 },
          { stageId: "stage-design", stageName: "Design", sortOrder: 3 },
        ],
      })),
    };
    const crossAuthors: CrossAuthorRow[] = [
      {
        projectId: PROJECT_ID,
        authorId: FOREIGN_AUTHOR_ID,
        authorInitials: "FL",
        authorShortName: "Foreign L.",
        stageNames: ["Design"],
        stages: [{ stageName: "Design", status: "red" }],
      },
    ];
    const designStage = (everyone: boolean) =>
      buildLeadFormLoadedViewModel(
        makeInput({
          active: withDesign,
          draftSection: withDesign,
          crossAuthors,
          isEveryone: everyone,
        }),
      ).products[0]?.stages.find((stage) => stage.stageName === "Design");

    expect(designStage(true)?.assignee).toBe("Foreign L.");
    expect(designStage(false)?.assignee).toBeNull();
  });
});

describe("own-only derivations", () => {
  it("keeps own write arrays identical with and without the foreign merge", () => {
    const everyone = buildLeadFormLoadedViewModel(makeEveryoneInput());
    const mine = buildLeadFormLoadedViewModel(makeInput());

    expect(everyone.ownCurrentWeekItems).toEqual(mine.ownCurrentWeekItems);
    expect(everyone.ownNextWeekItems).toEqual(mine.ownNextWeekItems);
    expect(everyone.ownRisks).toEqual(mine.ownRisks);
    expect(everyone.ownDecisions).toEqual(mine.ownDecisions);
    const ownRows = [
      ...everyone.ownCurrentWeekItems,
      ...everyone.ownNextWeekItems,
      ...everyone.ownRisks,
      ...everyone.ownDecisions,
    ];
    expect(ownRows.some((row) => row.id.startsWith("foreign:"))).toBe(false);
  });

  it("computes priority ranks from own items only", () => {
    const vm = buildLeadFormLoadedViewModel(makeEveryoneInput());

    expect(vm.ownPeriodRanks).toEqual([CURRENT_ITEM_RANK, NEXT_ITEM_RANK]);
  });
});

describe("published lineage and period affordances", () => {
  it("translates raw lineage stableIds into presentation row ids", () => {
    const section = makeSection();
    const vm = buildLeadFormLoadedViewModel(
      makeInput({
        publishedLineage: {
          itemStableIds: [section.items[0]?.stableId ?? ""],
          decisionStableIds: [section.decisions[0]?.stableId ?? ""],
        },
      }),
    );

    expect(vm.publishedLockedItemIds).toEqual(new Set([CURRENT_ITEM_ID]));
    expect(vm.publishedLockedDecisionIds).toEqual(new Set([DECISION_ID]));
    expect(vm.fillFromLocked).toBe(true);
  });

  it("takes the selected period deadline and organization time zone from loaded history", () => {
    const deadline = new Date("2026-12-25T15:00:00.000Z");
    const history = [
      makeHistoryEntry("22222222-2222-4222-8222-222222222222", "2026-12-21", { deadline }),
    ];
    const vm = buildLeadFormLoadedViewModel(
      makeInput({ history, organizationTimeZone: "Europe/Moscow" }),
    );

    expect(vm.reportDeadline).toEqual(deadline);
    expect(vm.organizationTimeZone).toBe("Europe/Moscow");
  });

  it("has no deadline for a period missing from the loaded history", () => {
    const history = [
      makeHistoryEntry("11111111-1111-4111-8111-111111111111", "2026-12-14", {
        deadline: new Date("2026-12-18T15:00:00.000Z"),
      }),
    ];
    const vm = buildLeadFormLoadedViewModel(makeInput({ history }));

    expect(vm.reportDeadline).toBeNull();
    expect(vm.organizationTimeZone).toBe("UTC");
  });

  it("locks fill-from on raw lineage even when no current row matches", () => {
    const vm = buildLeadFormLoadedViewModel(
      makeInput({
        publishedLineage: {
          itemStableIds: ["00000000-0000-4000-8000-000000000000"],
          decisionStableIds: [],
        },
      }),
    );

    expect(vm.publishedLockedItemIds.size).toBe(0);
    expect(vm.fillFromLocked).toBe(true);
  });

  it("locks fill-from on decision-only lineage", () => {
    const section = makeSection();
    const vm = buildLeadFormLoadedViewModel(
      makeInput({
        publishedLineage: {
          itemStableIds: [],
          decisionStableIds: [section.decisions[0]?.stableId ?? ""],
        },
      }),
    );

    expect(vm.publishedLockedItemIds.size).toBe(0);
    expect(vm.publishedLockedDecisionIds).toEqual(new Set([DECISION_ID]));
    expect(vm.fillFromLocked).toBe(true);
  });

  it("keeps fill-from unlocked with an empty lineage", () => {
    const vm = buildLeadFormLoadedViewModel(makeInput());

    expect(vm.publishedLockedItemIds.size).toBe(0);
    expect(vm.publishedLockedDecisionIds.size).toBe(0);
    expect(vm.fillFromLocked).toBe(false);
  });

  it("hides archived periods but keeps the selected archived period visible", () => {
    const history = [
      makeHistoryEntry("report-new", "2026-06-15"),
      makeHistoryEntry("report-mid", "2026-06-08"),
      makeHistoryEntry("report-old", "2026-06-01", { archived: true }),
    ];
    const build = (selectedPeriodId: string, showArchivePeriods: boolean) =>
      buildLeadFormLoadedViewModel(makeInput({ history, selectedPeriodId, showArchivePeriods }));

    const hidden = build("report-new", false);
    expect(hidden.hasArchivedPeriods).toBe(true);
    expect(hidden.visiblePeriods.map((period) => period.id)).toEqual(["report-new", "report-mid"]);

    const selectedArchived = build("report-old", false);
    expect(selectedArchived.visiblePeriods.map((period) => period.id)).toEqual([
      "report-new",
      "report-mid",
      "report-old",
    ]);

    const shown = build("report-new", true);
    expect(shown.visiblePeriods).toHaveLength(history.length);
  });

  it("shows the full list when every period is archived", () => {
    const history = [
      makeHistoryEntry("report-new", "2026-06-15", { archived: true }),
      makeHistoryEntry("report-old", "2026-06-01", { archived: true }),
    ];
    const vm = buildLeadFormLoadedViewModel(makeInput({ history }));

    expect(vm.hasArchivedPeriods).toBe(true);
    expect(vm.visiblePeriods).toHaveLength(history.length);
  });

  it("shows every period when none is archived", () => {
    const history = [
      makeHistoryEntry("report-new", "2026-06-15"),
      makeHistoryEntry("report-old", "2026-06-01"),
    ];
    const vm = buildLeadFormLoadedViewModel(makeInput({ history }));

    expect(vm.hasArchivedPeriods).toBe(false);
    expect(vm.visiblePeriods).toHaveLength(history.length);
  });

  it("reports archivedHidden only when archive filtering removes a period row", () => {
    const history = [
      makeHistoryEntry("report-new", "2026-06-15"),
      makeHistoryEntry("report-mid", "2026-06-08"),
      makeHistoryEntry("report-old", "2026-06-01", { archived: true }),
    ];
    const build = (selectedPeriodId: string, showArchivePeriods: boolean) =>
      buildLeadFormLoadedViewModel(makeInput({ history, selectedPeriodId, showArchivePeriods }));

    // Filtering drops the unselected archived row.
    expect(build("report-new", false).archivedHidden).toBe(true);
    // The selected archived row is retained: no row is removed.
    expect(build("report-old", false).archivedHidden).toBe(false);
    // The archive toggle shows every row.
    expect(build("report-new", true).archivedHidden).toBe(false);
  });

  it("reports archivedHidden when a retained selection still hides another archived row", () => {
    const history = [
      makeHistoryEntry("report-new", "2026-06-15"),
      makeHistoryEntry("report-old-1", "2026-06-08", { archived: true }),
      makeHistoryEntry("report-old-2", "2026-06-01", { archived: true }),
    ];
    const vm = buildLeadFormLoadedViewModel(
      makeInput({ history, selectedPeriodId: "report-old-2" }),
    );

    expect(vm.visiblePeriods.map((period) => period.id)).toEqual(["report-new", "report-old-2"]);
    expect(vm.archivedHidden).toBe(true);
  });

  it("does not report archivedHidden when every period is archived", () => {
    const history = [
      makeHistoryEntry("report-new", "2026-06-15", { archived: true }),
      makeHistoryEntry("report-old", "2026-06-01", { archived: true }),
    ];
    const vm = buildLeadFormLoadedViewModel(makeInput({ history }));

    expect(vm.visiblePeriods).toHaveLength(history.length);
    expect(vm.archivedHidden).toBe(false);
  });

  it("does not report archivedHidden when no period is archived", () => {
    const history = [
      makeHistoryEntry("report-new", "2026-06-15"),
      makeHistoryEntry("report-old", "2026-06-01"),
    ];
    const vm = buildLeadFormLoadedViewModel(makeInput({ history }));

    expect(vm.archivedHidden).toBe(false);
  });

  it.each([
    ["server read-only", { serverReadOnly: true }],
    ["client submitted state", { isSubmitted: true }],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("derives read-only from %s", (_label, overrides) => {
    expect(buildLeadFormLoadedViewModel(makeInput(overrides)).isReadOnly).toBe(true);
  });

  it("derives read-only from a submitted draft section", () => {
    const submitted: ReportSectionReadModel = {
      ...makeSection(),
      status: "submitted",
    };
    const vm = buildLeadFormLoadedViewModel(makeInput({ draftSection: submitted }));

    expect(vm.isReadOnly).toBe(true);
  });

  it("stays editable when nothing locks the section", () => {
    expect(buildLeadFormLoadedViewModel(makeInput()).isReadOnly).toBe(false);
  });
});

describe("unified activity and activity alarm derivations", () => {
  it("offers effective weekly Activity titles to record selectors", () => {
    const section = makeSection();
    const withTitle: ReportSectionReadModel = {
      ...section,
      activities: section.activities.map((activity) => ({
        ...activity,
        titleOverride: "Weekly triage",
      })),
    };
    const vm = buildLeadFormLoadedViewModel(
      makeInput({ active: withTitle, draftSection: withTitle }),
    );

    expect(vm.activityOptions).toEqual([{ id: ACTIVITY_ID, name: "Weekly triage" }]);
  });

  it.each([
    ["blocked", "red"],
    ["at-risk", "yellow"],
  ] as const)("floors the activity card from a live own %s risk", (severity, floor) => {
    const section = makeSection();
    const withActivityRisk: ReportSectionReadModel = {
      ...section,
      risks: [
        ...section.risks,
        {
          id: "56565656-5656-4565-8565-565656565656",
          stableId: "78787878-7878-4787-8787-787878787878",
          projectId: null,
          activityId: ACTIVITY_ID,
          risk: "Activity risk",
          impact: "Impact",
          mitigation: "Mitigation",
          severity,
          stageNames: [],
        },
      ],
    };
    const vm = buildLeadFormLoadedViewModel(makeInput({ draftSection: withActivityRisk }));

    expect(vm.activityCards.find((card) => card.activityId === ACTIVITY_ID)?.alarmFloor).toBe(
      floor,
    );
  });

  it("keeps the alarm floor empty without a covering own risk", () => {
    const vm = buildLeadFormLoadedViewModel(makeInput());

    expect(vm.activityCards.find((card) => card.activityId === ACTIVITY_ID)?.alarmFloor).toBeNull();
  });

  it("derives own entry buckets from raw workflow fields", () => {
    const vm = buildLeadFormLoadedViewModel(makeInput());
    const bucketById = new Map(vm.unifiedEntries.map((entry) => [entry.item.id, entry]));

    expect(bucketById.get(CURRENT_ITEM_ID)?.bucket).toBe("paused");
    expect(bucketById.get(NEXT_ITEM_ID)?.bucket).toBe("deferred");
    expect(bucketById.get(NEXT_ITEM_ID)?.week).toBe("next");
  });

  it("derives foreign entry buckets from presentation status", () => {
    const vm = buildLeadFormLoadedViewModel(makeEveryoneInput());
    const bucketById = new Map(vm.unifiedEntries.map((entry) => [entry.item.id, entry]));

    expect(bucketById.get(`foreign:${FOREIGN_AUTHOR_ID}:fi-current`)?.bucket).toBe("paused");
    expect(bucketById.get(`foreign:${FOREIGN_AUTHOR_ID}:fi-next`)?.bucket).toBe("planned-next");
  });

  it("buckets a blocked foreign item as explicit in-progress, not a silent fallback", () => {
    // A blocked covering risk floors the foreign item's presentation status
    // to 'blocked'; the bucket map must handle it explicitly (no `??`).
    const foreignContent: CrossAuthorContentRow[] = [
      {
        authorId: FOREIGN_AUTHOR_ID,
        authorName: "Foreign Lead",
        authorRole: "lead",
        items: [
          {
            id: "fi-blocked",
            projectId: PROJECT_ID,
            type: "current",
            text: "Blocked foreign item",
            workflowStatus: "in_progress",
            stageNames: ["Development"],
          },
        ],
        risks: [
          {
            id: "fr-blocking",
            projectId: PROJECT_ID,
            risk: "Blocker",
            impact: "Impact",
            mitigation: "Mitigation",
            severity: "blocked",
            stageNames: ["Development"],
          },
        ],
        decisions: [],
      },
    ];
    const vm = buildLeadFormLoadedViewModel(makeEveryoneInput({ foreignContent }));
    const blocked = vm.unifiedEntries.find(
      (entry) => entry.item.id === `foreign:${FOREIGN_AUTHOR_ID}:fi-blocked`,
    );
    expect(blocked?.bucket).toBe("in-progress");
  });

  it("buckets an at-risk foreign item as explicit in-progress", () => {
    const foreignContent: CrossAuthorContentRow[] = [
      {
        authorId: FOREIGN_AUTHOR_ID,
        authorName: "Foreign Lead",
        authorRole: "lead",
        items: [
          {
            id: "fi-at-risk",
            projectId: PROJECT_ID,
            type: "current",
            text: "At-risk foreign item",
            workflowStatus: "in_progress",
            stageNames: ["Development"],
          },
        ],
        risks: [
          {
            id: "fr-at-risk",
            projectId: PROJECT_ID,
            risk: "Slipping vendor",
            impact: "Impact",
            mitigation: "Mitigation",
            severity: "at-risk",
            stageNames: ["Development"],
          },
        ],
        decisions: [],
      },
    ];
    const vm = buildLeadFormLoadedViewModel(makeEveryoneInput({ foreignContent }));
    const atRisk = vm.unifiedEntries.find(
      (entry) => entry.item.id === `foreign:${FOREIGN_AUTHOR_ID}:fi-at-risk`,
    );
    expect(atRisk?.item.status).toBe("at-risk");
    expect(atRisk?.bucket).toBe("in-progress");
  });
});
