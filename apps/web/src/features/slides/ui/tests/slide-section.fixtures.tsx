import type { ReportSectionReadModel } from "@weeklyreport/shared";

import {
  makeReportSectionFixture,
  type ReportSectionFixture,
} from "../../../../test-utils/report-section-fixtures";
import type { CrossAuthorContentRow } from "../../../report-sections";

type Item = ReportSectionReadModel["items"][number];

const itemIds = (() => {
  const counter = { value: 0 };
  return () => {
    counter.value += 1;
    return `fixture-${String(counter.value)}`;
  };
})();

export const item = (over: Partial<Item> = {}): Item => ({
  id: itemIds(),
  type: "current",
  text: "own item",
  tag: "",
  workflowStatus: "in_progress",
  carriedOver: false,
  projectId: "p1",
  stageNames: [],
  ...over,
});

export const makeSection = (over: ReportSectionFixture = {}): ReportSectionReadModel =>
  makeReportSectionFixture({
    reportSectionId: "sec-1",
    reportId: "rep-1",
    authorId: "lead-1",
    authorName: "Ильин Василий Петрович",
    authorRole: "lead",
    version: 1,
    status: "draft",
    submittedAt: null,
    projects: [
      {
        projectId: "p1",
        projectName: "Core Product",
        trafficLight: null,
        ownedStages: [],
      },
      {
        projectId: "p2",
        projectName: "Data Portal",
        trafficLight: null,
        ownedStages: [],
      },
    ],
    items: [],
    risks: [],
    decisions: [],
    activities: [],
    ...over,
  });

export const foreignContributor = (): CrossAuthorContentRow => ({
  authorId: "lead-2",
  authorName: "Петров Пётр Павлович",
  authorRole: "lead",
  items: [
    {
      id: "foreign-current",
      projectId: "p1",
      type: "current",
      text: "foreign row",
      workflowStatus: "in_progress",
      stageNames: ["Testing"],
    },
  ],
  risks: [],
  decisions: [],
});
