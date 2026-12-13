import {
  computePortfolioOverviewFromReadSections,
  PublishedSnapshotIntegrityError,
  requirePublishedSnapshot,
} from "@weeklyreport/report-persistence";
import {
  buildEscalationsFromReadSections,
  buildPortfolioProductsFromSnapshotSections,
} from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import { publishedSnapshotFixture } from "../../../test-utils/prisma-test-helper";
import { makeSection, REPORT_ID } from "./__tests__/published-section-fixture";

describe("activity statuses do not roll up (stage-less, independent of product health)", () => {
  const RED_ACTIVITY = {
    activityId: "0e2f75a2-6f2f-4d51-8f5f-1b2c3d4e5f60",
    activityName: "Jira triage duty",
    jiraAccounts: [],
    status: "red" as const,
    linkedProducts: [],
    derivedStatus: "red" as const,
  };

  it("a blocked activity changes neither portfolio totals nor product health", () => {
    const withoutActivity = makeSection();
    const withBlockedActivity = makeSection({ activities: [RED_ACTIVITY] });

    expect(
      computePortfolioOverviewFromReadSections([withBlockedActivity]),
    ).toEqual(computePortfolioOverviewFromReadSections([withoutActivity]));

    const products = buildPortfolioProductsFromSnapshotSections([
      withBlockedActivity,
    ]);
    expect(products[0]?.worstStatus).toBe("green");
  });

  it("a blocked activity contributes no escalation", () => {
    const escalations = buildEscalationsFromReadSections([
      makeSection({ activities: [RED_ACTIVITY] }),
    ]);
    expect(escalations).toEqual([]);
  });
});

describe("requirePublishedSnapshot", () => {
  const snapshot = publishedSnapshotFixture({
    reportId: REPORT_ID,
    periodStart: "2026-04-06T00:00:00.000Z",
    periodEnd: "2026-04-12T23:59:59.999Z",
    publishedAt: "2026-04-13T10:00:00.000Z",
  });
  const groupId = "7a8b9c0d-1e2f-4345-8678-90abcdef1234";

  it("accepts a valid snapshot with the expected report identity", () => {
    expect(requirePublishedSnapshot(snapshot, REPORT_ID).reportId).toBe(
      REPORT_ID,
    );
  });

  it("fails closed for an absent snapshot", () => {
    expect(() => requirePublishedSnapshot(null, REPORT_ID)).toThrow(
      PublishedSnapshotIntegrityError,
    );
  });

  it("fails closed when snapshot identity does not match the row", () => {
    expect(() =>
      requirePublishedSnapshot(
        snapshot,
        "123e4567-e89b-42d3-a456-426614174000",
      ),
    ).toThrow(PublishedSnapshotIntegrityError);
  });

  it("fails closed when the stored document is not a publication", () => {
    expect(() =>
      requirePublishedSnapshot(
        { ...(snapshot as Record<string, unknown>), status: "draft" },
        REPORT_ID,
      ),
    ).toThrow(PublishedSnapshotIntegrityError);
  });

  it("fails closed when a section belongs to another report", () => {
    expect(() =>
      requirePublishedSnapshot(
        {
          ...(snapshot as Record<string, unknown>),
          sections: [
            makeSection({
              reportId: "123e4567-e89b-42d3-a456-426614174000",
            }),
          ],
        },
        REPORT_ID,
      ),
    ).toThrow(PublishedSnapshotIntegrityError);
  });

  it("fails closed when a section identity is duplicated", () => {
    const section = makeSection();
    expect(() =>
      requirePublishedSnapshot(
        {
          ...(snapshot as Record<string, unknown>),
          sections: [section, section],
        },
        REPORT_ID,
      ),
    ).toThrow(PublishedSnapshotIntegrityError);
  });

  it("fails closed when a frozen project omits its complete stage set", () => {
    const section = makeSection();
    const project = section.projects[0];
    if (!project) throw new Error("expected fixture project");
    const { stageSet, ...projectWithoutStageSet } = project;
    expect(stageSet).toEqual([]);

    expect(() =>
      requirePublishedSnapshot(
        {
          ...(snapshot as Record<string, unknown>),
          sections: [
            {
              ...section,
              groupId,
              groupName: "Snapshot Group",
              projects: [projectWithoutStageSet],
            },
          ],
        },
        REPORT_ID,
      ),
    ).toThrow(PublishedSnapshotIntegrityError);
  });

  it("accepts a frozen project with an explicit empty stage set", () => {
    const section = makeSection();

    expect(() =>
      requirePublishedSnapshot(
        {
          ...(snapshot as Record<string, unknown>),
          sections: [
            {
              ...section,
              groupId,
              groupName: "Snapshot Group",
            },
          ],
        },
        REPORT_ID,
      ),
    ).not.toThrow();
  });
});
