import { buildPublishedProjections } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import {
  PublishedSnapshotIntegrityError,
  requirePublishedSnapshot,
} from "../published-snapshot.js";

const id = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const reportId = id(1);
const activityId = id(2);
const groupId = id(3);
const parent = { activityId, stageNames: [] };
const activity = {
  activityId,
  activityName: "On call",
  titleOverride: "Weekend coverage",
  note: "Backup scheduled",
  status: "red",
  derivedStatus: "red",
  alarmFloor: null,
  jiraAccounts: ["Support"],
  linkedProducts: [{ productId: id(4), productName: "Support tools" }],
};
const section = {
  reportSectionId: id(5),
  reportId,
  authorId: id(6),
  authorName: "Lead",
  authorRole: "lead",
  version: 3,
  status: "submitted",
  submittedAt: null,
  groupId,
  groupName: "Group",
  projects: [],
  activities: [activity],
  items: [
    {
      ...parent,
      id: id(7),
      stableId: id(8),
      projectId: null,
      text: "Cover Sunday",
      tag: "Support",
      type: "current",
      workflowStatus: "done",
    },
  ],
  risks: [
    {
      ...parent,
      id: id(9),
      stableId: id(10),
      projectId: null,
      risk: "Staff shortage",
      impact: "Delay",
      mitigation: "Rotate",
      severity: "at-risk",
    },
  ],
  decisions: [
    {
      ...parent,
      id: id(11),
      stableId: id(12),
      productId: null,
      text: "Add coverage",
      owner: "Lead",
      impact: "Shift changes",
    },
  ],
};
const publication = {
  reportId,
  periodStart: "2026-10-05T00:00:00Z",
  periodEnd: "2026-10-11T00:00:00Z",
  deadline: null,
  status: "published",
  publishedAt: "2026-10-12T00:00:00Z",
  publishedById: null,
  publishedByName: null,
  portfolioOverview: { status: "green", totals: { green: 0, yellow: 0, red: 0 } },
  sections: [section],
};

describe("snapshot version boundary", () => {
  it.each([{}, { schemaVersion: 1 }])(
    "normalizes %j once and preserves the frozen catalogue",
    (version) => {
      const source = { ...publication, ...version };
      const frozen = JSON.stringify(source);
      const read = requirePublishedSnapshot(source);
      expect(read.schemaVersion).toBe(2);
      expect(read.sections[0]?.activities).toEqual([]);
      expect(read.sections[0]?.projects).toMatchObject([
        {
          projectId: activityId,
          projectName: activity.titleOverride,
          catalogName: activity.activityName,
          note: activity.note,
          stageSet: [],
          trafficLight: "red",
          linkedProducts: activity.linkedProducts,
          ownerGroupId: groupId,
          jiraAccounts: activity.jiraAccounts,
        },
      ]);
      expect(
        buildPublishedProjections(read).searchDocuments.map((r) => [r.stableId, r.projectId]),
      ).toEqual([
        [id(8), activityId],
        [id(10), activityId],
        [id(12), activityId],
      ]);
      expect(JSON.stringify(source)).toBe(frozen);
      expect(
        requirePublishedSnapshot(
          JSON.parse(JSON.stringify(read)) as Parameters<typeof requirePublishedSnapshot>[0],
        ),
      ).toEqual(read);
    },
  );

  it("uses a stored catalogue name even when the activity label is the weekly title", () => {
    const named = { ...activity, activityName: activity.titleOverride, catalogName: "Duty" };
    const sections = [{ ...section, activities: [named] }];
    const read = requirePublishedSnapshot({ ...publication, sections });
    expect(read.sections[0]?.projects[0]).toMatchObject({
      projectName: activity.titleOverride,
      catalogName: "Duty",
    });
  });

  it("never invents a catalogue name from the only surviving title in v1 or v2", () => {
    const legacy = { ...activity, activityName: activity.titleOverride };
    const sections = [{ ...section, activities: [legacy] }];
    const read = requirePublishedSnapshot({ ...publication, schemaVersion: 1, sections });
    expect(read.sections[0]?.projects[0]?.projectName).toBe(activity.titleOverride);
    expect(read.sections[0]?.projects[0]).not.toHaveProperty("catalogName");
    const stored = JSON.parse(JSON.stringify(read)) as Parameters<
      typeof requirePublishedSnapshot
    >[0];
    expect(requirePublishedSnapshot(stored)).toEqual(read);
  });

  it("keeps a converted project's frozen signal and normalizes its legacy children once", () => {
    const converted = {
      projectId: activityId,
      projectName: "Converted",
      trafficLight: "green",
      stageSet: [],
      ownedStages: [],
      ownerGroupId: groupId,
    };
    const other = { ...activity, activityId: id(13), derivedStatus: null, alarmFloor: null };
    const read = requirePublishedSnapshot({
      ...publication,
      schemaVersion: 1,
      sections: [
        {
          ...section,
          projects: [converted],
          activities: [{ ...activity, catalogName: "Duty" }, other],
        },
      ],
    });
    expect(read.sections[0]?.projects).toMatchObject([
      { ...converted, catalogName: "Duty" },
      { projectId: id(13), trafficLight: null, projectName: other.titleOverride },
    ]);
    expect(read.sections[0]?.activities).toEqual([]);
    expect(read.sections[0]?.items[0]?.projectId).toBe(activityId);
    expect(read.sections[0]?.risks[0]?.projectId).toBe(activityId);
    expect(read.sections[0]?.decisions[0]?.productId).toBe(activityId);
  });

  it("rejects two legacy signals for the same unconverted object", () => {
    const sections = [{ ...section, activities: [activity, activity] }];
    expect(() => requirePublishedSnapshot({ ...publication, sections })).toThrow(
      PublishedSnapshotIntegrityError,
    );
  });

  it.each([2, 3])("rejects legacy rows marked as version %i", (schemaVersion) => {
    expect(() => requirePublishedSnapshot({ ...publication, schemaVersion })).toThrow(
      PublishedSnapshotIntegrityError,
    );
  });
});
