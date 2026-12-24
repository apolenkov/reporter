import type {
  ProjectReadModel,
  ReportSectionReadModel,
  SectionActivity,
  WeeklyReportReadModel,
} from "@weeklyreport/shared";

const REPORT_ID = "10000000-0000-4000-8000-000000000001";
const SECTION_ID = "10000000-0000-4000-8000-000000000002";
const AUTHOR_ID = "10000000-0000-4000-8000-000000000003";
const PROJECT_ID = "10000000-0000-4000-8000-000000000004";
const ACTIVITY_ID = "10000000-0000-4000-8000-000000000005";

export type ProjectFixture = Partial<ProjectReadModel> &
  Pick<ProjectReadModel, "projectId" | "projectName" | "trafficLight">;

export type ActivityFixture = Partial<SectionActivity> &
  Pick<SectionActivity, "activityId" | "activityName" | "status">;

type SectionRecordFixture<T> = Omit<T, "stageNames"> & {
  stageNames?: readonly string[];
};

export type ReportSectionFixture = Omit<
  Partial<ReportSectionReadModel>,
  "activities" | "projects" | "items" | "risks" | "decisions"
> & {
  activities?: readonly ActivityFixture[];
  projects?: readonly ProjectFixture[];
  items?: readonly SectionRecordFixture<ReportSectionReadModel["items"][number]>[];
  risks?: readonly SectionRecordFixture<ReportSectionReadModel["risks"][number]>[];
  decisions?: readonly SectionRecordFixture<ReportSectionReadModel["decisions"][number]>[];
};

export type WeeklyReportFixture = Omit<Partial<WeeklyReportReadModel>, "leadSections"> & {
  leadSections?: readonly ReportSectionFixture[];
};

export function makeProjectFixture(overrides: Partial<ProjectReadModel> = {}): ProjectReadModel {
  return {
    projectId: PROJECT_ID,
    projectName: "Test project",
    trafficLight: null,
    ownedStages: [],
    stageSet: [],
    ownerGroupId: null,
    ...overrides,
  };
}

export function makeActivityFixture(overrides: Partial<SectionActivity> = {}): SectionActivity {
  return {
    activityId: ACTIVITY_ID,
    activityName: "Test activity",
    status: null,
    jiraAccounts: [],
    linkedProducts: [],
    derivedStatus: null,
    alarmFloor: null,
    ...overrides,
  };
}

const SECTION_DEFAULTS: Pick<
  ReportSectionReadModel,
  | "reportSectionId"
  | "reportId"
  | "authorId"
  | "authorName"
  | "authorRole"
  | "version"
  | "status"
  | "submittedAt"
  | "late"
> = {
  reportSectionId: SECTION_ID,
  reportId: REPORT_ID,
  authorId: AUTHOR_ID,
  authorName: "Test Lead",
  authorRole: "lead",
  version: 1,
  status: "draft",
  submittedAt: null,
  late: false,
};

interface StagedRecord {
  readonly activityId?: string | null | undefined;
  readonly stageNames?: readonly string[] | undefined;
}

// A record under an activity has no stage of its own.
function withStageNames<T extends StagedRecord>(records: readonly T[]) {
  return records.map((record) => ({
    ...record,
    stageNames: record.stageNames ?? (record.activityId != null ? [] : ["Planning"]),
  }));
}

export function makeReportSectionFixture(
  overrides: ReportSectionFixture = {},
): ReportSectionReadModel {
  const {
    activities = [],
    projects = [],
    items = [],
    risks = [],
    decisions = [],
    ...sectionOverrides
  } = overrides;
  return {
    ...SECTION_DEFAULTS,
    projects: projects.map((project) => makeProjectFixture(project)),
    referencedProjects: [],
    items: withStageNames(items),
    risks: withStageNames(risks),
    decisions: withStageNames(decisions),
    activities: activities.map((activity) => makeActivityFixture(activity)),
    reviews: [],
    ...sectionOverrides,
  };
}

export function makeWeeklyReportFixture(
  overrides: WeeklyReportFixture = {},
): WeeklyReportReadModel {
  const { leadSections = [], ...reportOverrides } = overrides;
  return {
    reportId: REPORT_ID,
    periodStart: new Date("2026-04-14T00:00:00Z"),
    periodEnd: new Date("2026-04-20T00:00:00Z"),
    deadline: new Date("2026-04-17T15:00:00Z"),
    periodState: "open",
    periodStatus: "open",
    archived: false,
    weekLabel: "Week 16",
    submissionCount: 0,
    totalLeads: 0,
    activeDeadlineReminderRuleId: "a0000000-0000-4000-a000-000000000600",
    portfolioOverview: [],
    leadSections: leadSections.map((section) => makeReportSectionFixture(section)),
    escalations: [],
    recordOmissions: { risks: 0, decisions: 0, unknown: false },
    ...reportOverrides,
  };
}
