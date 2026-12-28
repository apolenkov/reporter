import { describe, expect, it } from "vitest";

import { makeReportSectionFixture } from "../../../../test-utils/report-section-fixtures";
import { projectStatusOverview } from "../status-overview-next-step/status-overview";
import { CURRENT_ACTIVITY } from "../status-overview-next-step/status-overview.fixtures";

describe("live activity status", () => {
  it.each(["red", "yellow"] as const)(
    "reveals an old %s mark as soon as its last risk is removed",
    (status) => {
      const section = makeReportSectionFixture({
        activities: [
          {
            activityId: CURRENT_ACTIVITY,
            activityName: "Operations",
            status,
            derivedStatus: "red",
          },
        ],
        risks: [
          {
            id: "risk-activity",
            activityId: CURRENT_ACTIVITY,
            stageNames: [],
            severity: "blocked",
            risk: "Delay",
            impact: "Late",
            mitigation: "Add cover",
          },
        ],
      });
      const output = {
        current: {
          reportId: section.reportId,
          periodStart: new Date("2026-10-19"),
          periodEnd: new Date("2026-10-25"),
          section,
        },
        predecessor: { availability: "unavailable", reason: "no_predecessor" },
      } as const;
      const project = (risks: typeof section.risks) =>
        projectStatusOverview(output, {
          currentItemsEditable: true,
          currentSection: { ...section, risks },
        }).units.find((unit) => unit.kind === "activity");
      expect(project([])).toMatchObject({ status: "empty", unbackedMark: status });
      expect(project(section.risks)).toMatchObject({ status: "blocked", unbackedMark: null });
    },
  );
});
