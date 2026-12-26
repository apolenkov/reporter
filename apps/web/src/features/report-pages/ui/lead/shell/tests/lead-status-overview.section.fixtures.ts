import type { LeadOpenWorkHistoryOccurrence, ReportSectionReadModel } from "@weeklyreport/shared";

import { makeReportSectionFixture } from "../../../../../../test-utils/report-section-fixtures";

export const REPORT_ID = "a0000000-0000-4000-8000-000000000001";
export const PROJECT_ID = "a0000000-0000-4000-8000-000000000002";
const STAGE_ID = "a0000000-0000-4000-8000-000000000003";
export const SECOND_PROJECT_ID = "a0000000-0000-4000-8000-000000000004";
const SECOND_STAGE_ID = "a0000000-0000-4000-8000-000000000005";
export const ACTIVITY_ID = "a0000000-0000-4000-8000-000000000006";
export const PREDECESSOR_REPORT_ID = "a0000000-0000-4000-8000-000000000007";
const HEAD_REVIEWER_ID = "a0000000-0000-4000-8000-000000000099";

type Item = ReportSectionReadModel["items"][number];
type SectionOverrides = NonNullable<Parameters<typeof makeReportSectionFixture>[0]>;
type WorkflowStatus = "planned" | "in_progress" | "paused" | "postponed" | "done";

export interface SectionOptions {
  readonly reportId?: string;
  readonly openWork?: readonly LeadOpenWorkHistoryOccurrence[];
  readonly legacyNextText?: string | undefined;
  readonly withActivity?: boolean | undefined;
  readonly currentWorkflowStatus?: WorkflowStatus;
  readonly nextWorkflowStatus?: WorkflowStatus;
  readonly nextOutcomeHistory?: Item["outcomeHistory"];
  readonly currentCarriedOver?: boolean | undefined;
  readonly coveringRisk?: boolean;
  readonly additionalItems?: readonly Item[] | undefined;
  readonly submitted?: boolean;
  readonly reviewerFeedback?: boolean;
  readonly extraCurrentRow?: boolean;
  /** A lead with no product or activity: the section holds nothing. */
  readonly unassigned?: boolean;
  readonly unsetAnalyticsStatus?: boolean;
}

function changeRequest(): NonNullable<SectionOverrides["reviews"]> {
  return [
    {
      reviewerId: HEAD_REVIEWER_ID,
      reviewerName: "Head",
      verdict: "changes_requested",
      judgedVersion: 1,
      isCurrent: true,
      comment: "Clarify the delivery outcome.",
      createdAt: new Date("2026-08-31T00:00:00Z"),
    },
  ];
}

function paymentsProject(): NonNullable<SectionOverrides["projects"]>[number] {
  return {
    projectId: PROJECT_ID,
    projectName: "Payments",
    trafficLight: "green",
    ownedStages: [
      {
        stageId: STAGE_ID,
        stageName: "Development",
        sortOrder: 0,
        status: "green",
      },
    ],
    stageSet: [
      {
        stageId: STAGE_ID,
        stageName: "Development",
        sortOrder: 0,
      },
    ],
  };
}

function analyticsProject(unset: boolean): NonNullable<SectionOverrides["projects"]>[number] {
  return {
    projectId: SECOND_PROJECT_ID,
    projectName: "Analytics",
    trafficLight: unset ? null : "green",
    ownedStages: [
      {
        stageId: SECOND_STAGE_ID,
        stageName: "Analysis",
        sortOrder: 0,
        status: unset ? null : "green",
      },
    ],
    stageSet: [
      {
        stageId: SECOND_STAGE_ID,
        stageName: "Analysis",
        sortOrder: 0,
      },
    ],
  };
}

function accessRisk(): NonNullable<SectionOverrides["risks"]> {
  return [
    {
      id: HEAD_REVIEWER_ID,
      projectId: PROJECT_ID,
      stageNames: ["Development"],
      severity: "blocked",
      risk: "Access unavailable",
      impact: "Cannot ship",
      mitigation: "Escalate",
    },
  ];
}

function operationalDuty(): NonNullable<SectionOverrides["activities"]> {
  return [
    {
      activityId: ACTIVITY_ID,
      activityName: "Operational duty",
      status: "green",
      note: "Keep this description",
    },
  ];
}

function reviewerComments(): NonNullable<Item["comments"]> {
  return [
    {
      id: "a0000000-0000-4000-8000-000000000098",
      reviewerId: HEAD_REVIEWER_ID,
      reviewerName: "Head",
      text: "Add the delivery result.",
      createdAt: new Date("2026-08-31T00:00:00Z"),
    },
  ];
}

function currentRow({
  reviewerFeedback = false,
  currentWorkflowStatus = "in_progress",
  currentCarriedOver = false,
  legacyNextText,
}: SectionOptions): Item {
  return {
    id: "a0000000-0000-4000-8000-000000000010",
    stableId: "a0000000-0000-4000-8000-000000000011",
    projectId: PROJECT_ID,
    activityId: null,
    type: "current",
    text: "Current work",
    comments: reviewerFeedback ? reviewerComments() : [],
    tag: "delivery",
    workflowStatus: currentWorkflowStatus,
    pausedReason: currentWorkflowStatus === "paused" ? "Waiting for access" : null,
    carriedOver: currentCarriedOver,
    nextStepText: legacyNextText ?? null,
    stageNames: ["Development"],
  };
}

function secondCurrentRow(): Item {
  return {
    id: "a0000000-0000-4000-8000-000000000014",
    stableId: "a0000000-0000-4000-8000-000000000015",
    projectId: PROJECT_ID,
    activityId: null,
    type: "current",
    text: "Second current work",
    tag: "delivery",
    workflowStatus: "in_progress",
    pausedReason: null,
    carriedOver: false,
    nextStepText: null,
    stageNames: ["Development"],
  };
}

function nextRow({ nextWorkflowStatus = "planned", nextOutcomeHistory }: SectionOptions): Item {
  return {
    id: "a0000000-0000-4000-8000-000000000012",
    stableId: "a0000000-0000-4000-8000-000000000013",
    projectId: PROJECT_ID,
    activityId: null,
    type: "next",
    text: "Next work",
    tag: "delivery",
    workflowStatus: nextWorkflowStatus,
    pausedReason: nextWorkflowStatus === "paused" ? "Waiting for access" : null,
    outcomeHistory: nextOutcomeHistory,
    carriedOver: false,
    stageNames: ["Development"],
  };
}

function sectionItems(options: SectionOptions): Item[] {
  return [
    currentRow(options),
    ...(options.extraCurrentRow ? [secondCurrentRow()] : []),
    nextRow(options),
    ...(options.additionalItems ?? []),
  ];
}

function submissionFields(submitted: boolean | undefined) {
  return submitted
    ? ({ status: "submitted", submittedAt: new Date("2026-09-04T12:00:00Z") } as const)
    : {};
}

function assignedContent(options: SectionOptions) {
  if (options.unassigned) return { projects: [], items: [] };
  return {
    projects: [paymentsProject(), analyticsProject(options.unsetAnalyticsStatus ?? false)],
    items: sectionItems(options),
  };
}

export function buildOverviewSection(
  options: SectionOptions,
): ReturnType<typeof makeReportSectionFixture> {
  const { reportId = REPORT_ID } = options;
  return makeReportSectionFixture({
    ...submissionFields(options.submitted),
    reportId,
    reviews: options.reviewerFeedback ? changeRequest() : [],
    ...(reportId === REPORT_ID ? {} : { reportSectionId: "a0000000-0000-4000-8000-000000000061" }),
    risks: options.coveringRisk ? accessRisk() : [],
    activities: options.withActivity ? operationalDuty() : [],
    ...assignedContent(options),
  });
}
