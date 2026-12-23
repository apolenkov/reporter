import type {
  AuthorReportSectionReadModel,
  DraftSavePayload,
  ReportSectionReadModel,
  SubmitSectionPayload,
} from "@weeklyreport/shared";

import { expectDefined } from "../../../../test-utils/expect-defined.js";
import { OPEN_REPORT_META, reportMetaReader } from "../tests/report-meta-fixture";
import { type ReportSectionsRepository } from "./report-sections.service";

export const baseSection: ReportSectionReadModel = {
  reportSectionId: "11111111-1111-4111-8111-111111111111",
  reportId: "22222222-2222-4222-8222-222222222222",
  authorId: "33333333-3333-4333-8333-333333333333",
  authorName: "Lead 1",
  authorRole: "lead",
  version: 1,
  status: "draft",
  submittedAt: null,
  late: false,
  projects: [
    {
      projectId: "44444444-4444-4444-8444-444444444444",
      projectName: "Project 1",
      trafficLight: null,
      // the author owns the Development stage
      // on this project, so the seeded write payloads (stageNames: ["Development"])
      // pass the ownership guard.
      ownedStages: [
        {
          stageId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          stageName: "Development",
          sortOrder: 0,
        },
      ],
      stageSet: [],
      ownerGroupId: null,
    },
  ],
  referencedProjects: [],
  items: [
    {
      projectId: "44444444-4444-4444-8444-444444444444",
      type: "current",
      text: "Current item",
      tag: "feature",
      workflowStatus: "in_progress",
      carriedOver: false,
      // items carry ≥1 stage on write;
      // validSubmitPayload() reuses these items as a submit payload.
      stageNames: ["Development"],
    },
  ],
  risks: [],
  decisions: [],
  activities: [],
  reviews: [],
};

type ValidDraftForPayload = Omit<DraftSavePayload, "projectStatuses" | "activityStatuses"> & {
  readonly projectStatuses: SubmitSectionPayload["projectStatuses"];
  readonly activityStatuses: readonly [];
};

export function validDraftFor(section: ReportSectionReadModel): ValidDraftForPayload {
  return {
    reportSectionId: section.reportSectionId,
    version: 1,
    status: "draft" as const,
    stageStatuses: [],
    activityStatuses: [],
    projectStatuses: [
      {
        projectId: expectDefined(section.projects[0]).projectId,
        status: "green" as const,
      },
    ],
    items: baseSection.items,
    risks: [],
    decisions: [],
  };
}

export function validSubmitFor(section: ReportSectionReadModel): SubmitSectionPayload {
  return {
    ...validDraftFor(section),
    stageStatuses: section.projects.flatMap((project) =>
      project.ownedStages.map((stage) => ({
        projectId: project.projectId,
        stageId: stage.stageId,
        status: "green" as const,
      })),
    ),
    confirmed: true as const,
  };
}

export function createRepository(section: ReportSectionReadModel): ReportSectionsRepository {
  let currentSection: AuthorReportSectionReadModel = structuredClone(section);

  return {
    getSectionById(reportSectionId) {
      return Promise.resolve(
        reportSectionId === currentSection.reportSectionId ? structuredClone(currentSection) : null,
      );
    },
    getReportPeriodWriteGateForSection() {
      return Promise.resolve({ periodStatus: "open", archived: false });
    },
    getReportMeta: reportMetaReader(OPEN_REPORT_META),
    getPublishedLineage() {
      return Promise.resolve({ itemStableIds: [], decisionStableIds: [] });
    },
    saveSection(nextSection) {
      currentSection = structuredClone(nextSection);

      return Promise.resolve(structuredClone(currentSection));
    },
    getMyHistoryPage() {
      return Promise.resolve({ items: [], nextCursor: null, organizationTimeZone: "UTC" });
    },
  };
}
