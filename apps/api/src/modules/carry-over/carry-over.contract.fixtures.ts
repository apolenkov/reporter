import type {
  CarryOverExecution,
  CarryOverRecord,
  ReportSectionReadModel,
} from "@weeklyreport/shared";

import { expectDefined } from "../../test-utils/expect-defined.js";
import {
  type CarryOverRepository,
  type CarryOverResult,
  type TargetReportState,
} from "./carry-over-2/carry-over.service";

export const sourceReportId = "aaaa0000-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

export const targetReportId = "bbbb0000-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

export const leadAlphaId = "11110000-1111-4111-8111-111111111111";

const leadBetaId = "22220000-2222-4222-8222-222222222222";

const leadGammaId = "33330000-3333-4333-8333-333333333333";

export const projectAlphaId = "cccc0000-cccc-4ccc-8ccc-cccccccccccc";

const projectBetaId = "dddd0000-dddd-4ddd-8ddd-dddddddddddd";

function projectAlphaAssignments(): ReportSectionReadModel["projects"] {
  return [
    {
      projectId: projectAlphaId,
      projectName: "Project Alpha",
      trafficLight: "green",
      ownedStages: [],
      stageSet: [],
      ownerGroupId: null,
    },
  ];
}

export function makeSection(
  overrides: Partial<ReportSectionReadModel> & {
    reportSectionId: string;
    reportId: string;
    authorId: string;
    authorName: string;
  },
): ReportSectionReadModel {
  return {
    version: 1,
    status: "submitted",
    submittedAt: new Date("2026-04-09T10:00:00.000Z"),
    authorRole: "lead",
    late: false,
    projects: projectAlphaAssignments(),
    referencedProjects: [],
    items: [],
    risks: [],
    decisions: [],
    activities: [],
    reviews: [],
    ...overrides,
  };
}

export const sourceAlpha: ReportSectionReadModel = makeSection({
  reportSectionId: "a1a10000-a1a1-4a1a-8a1a-a1a1a1a1a1a1",
  reportId: sourceReportId,
  authorId: leadAlphaId,
  authorName: "Lead Alpha",
  items: [
    {
      id: "e1e10000-e1e1-4e1e-8e1e-e1e1e1e1e1e1",
      projectId: projectAlphaId,
      type: "next",
      text: "Alpha next item — should carry",
      tag: "feature",
      workflowStatus: "in_progress",
      carriedOver: false,
      stageNames: ["Development"],
    },
    {
      id: "e2e20000-e2e2-4e2e-8e2e-e2e2e2e2e2e2",
      projectId: projectAlphaId,
      type: "current",
      text: "Alpha current item — should NOT carry",
      tag: "support",
      workflowStatus: "done",
      carriedOver: false,
      stageNames: ["Development"],
    },
    {
      id: "e3e30000-e3e3-4e3e-8e3e-e3e3e3e3e3e3",
      projectId: projectAlphaId,
      type: "next",
      text: "Alpha already-carried next — should NOT carry again",
      tag: "tech-debt",
      workflowStatus: "in_progress",
      carriedOver: true,
      stageNames: ["Development"],
    },
  ],
  decisions: [
    {
      id: "f1f10000-f1f1-4f1f-8f1f-f1f1f1f1f1f1",
      text: "Unresolved decision alpha",
      owner: "Department Head",
      deadline: null,
      impact: "Needs escalation",
      resolvedAt: null,
      // Decision.productId is a NOT-NULL product FK — a carried decision needs
      // a product to persist (and thus to be counted).
      productId: projectAlphaId,
      stageNames: ["Development"],
    },
    {
      id: "f2f20000-f2f2-4f2f-8f2f-f2f2f2f2f2f2",
      text: "Resolved decision alpha",
      owner: "Department Head",
      deadline: new Date("2026-04-01T00:00:00.000Z"),
      impact: "Already handled",
      resolvedAt: new Date("2026-04-05T12:00:00.000Z"),
      stageNames: ["Development"],
    },
  ],
});

export const sourceBeta: ReportSectionReadModel = makeSection({
  reportSectionId: "b1b10000-b1b1-4b1b-8b1b-b1b1b1b1b1b1",
  reportId: sourceReportId,
  authorId: leadBetaId,
  authorName: "Lead Beta",
  projects: [
    {
      projectId: projectBetaId,
      projectName: "Project Beta",
      trafficLight: "yellow",
      ownedStages: [],
      stageSet: [],
      ownerGroupId: null,
    },
  ],
  items: [
    {
      id: "e4e40000-e4e4-4e4e-8e4e-e4e4e4e4e4e4",
      projectId: projectBetaId,
      type: "next",
      text: "Beta next item — should carry",
      tag: "bugfix",
      workflowStatus: "planned",
      carriedOver: false,
      stageNames: ["Development"],
    },
  ],
  decisions: [
    {
      id: "f3f30000-f3f3-4f3f-8f3f-f3f3f3f3f3f3",
      text: "Unresolved decision beta",
      owner: "Lead Beta",
      deadline: new Date("2026-05-01T00:00:00.000Z"),
      impact: "Blocks deployment",
      resolvedAt: null,
      productId: projectBetaId,
      stageNames: ["Development"],
    },
  ],
});

export const sourceGamma: ReportSectionReadModel = makeSection({
  reportSectionId: "c1c10000-c1c1-4c1c-8c1c-c1c1c1c1c1c1",
  reportId: sourceReportId,
  authorId: leadGammaId,
  authorName: "Lead Gamma",
  items: [
    {
      id: "e5e50000-e5e5-4e5e-8e5e-e5e5e5e5e5e5",
      projectId: projectAlphaId,
      type: "next",
      text: "Gamma next item — should carry",
      tag: "infra",
      workflowStatus: "in_progress",
      carriedOver: false,
      stageNames: ["Development"],
    },
  ],
  decisions: [],
});

export interface RepositoryStubOptions {
  targetActivities?: ReportSectionReadModel["activities"];
  emptySide?: "source" | "target" | "neither";
  additionalTargetSections?: ReportSectionReadModel[];
}

interface InMemoryRepositoryOptions {
  sourceSections: ReportSectionReadModel[];
  targetSections: ReportSectionReadModel[];
  targetReportState?: TargetReportState;
}

const openDraftReportState: TargetReportState = {
  status: "draft",
  periodState: "open",
  periodStatus: "open",
  archived: false,
  autoPublished: false,
  autoArchived: false,
  publishedAt: null,
  publishedById: null,
  reopenedAt: null,
};

function createExecutionStore(): Pick<
  CarryOverRepository,
  "findExecutionByDedupeKey" | "saveCarryOver"
> {
  const executions = new Map<string, CarryOverExecution>();

  return {
    findExecutionByDedupeKey(dedupeKey: string): Promise<CarryOverExecution | null> {
      for (const execution of executions.values()) {
        if (execution.dedupeKey === dedupeKey) {
          return Promise.resolve(structuredClone(execution));
        }
      }
      return Promise.resolve(null);
    },

    saveCarryOver(
      execution: CarryOverExecution,
      records: CarryOverRecord[],
      targetSections: ReportSectionReadModel[],
    ): Promise<CarryOverResult> {
      executions.set(execution.id, structuredClone(execution));
      return Promise.resolve({
        execution: structuredClone(execution),
        records: structuredClone(records),
        targetSection: structuredClone(expectDefined(targetSections[0])),
      });
    },
  };
}

export function createInMemoryRepository(opts: InMemoryRepositoryOptions): CarryOverRepository {
  const targetReportState = opts.targetReportState ?? openDraftReportState;

  return {
    ...createExecutionStore(),

    getSourceSections(): Promise<ReportSectionReadModel[]> {
      return Promise.resolve(opts.sourceSections.map((s) => structuredClone(s)));
    },

    getTargetSections(): Promise<ReportSectionReadModel[]> {
      return Promise.resolve(opts.targetSections.map((s) => structuredClone(s)));
    },

    findPreviousReportId(): Promise<string | null> {
      return Promise.resolve(null);
    },

    getTargetReportState(): Promise<TargetReportState | null> {
      return Promise.resolve({ ...targetReportState });
    },
  };
}

export function makeTargetSection(source: ReportSectionReadModel): ReportSectionReadModel {
  return makeSection({
    reportSectionId: crypto.randomUUID(),
    reportId: targetReportId,
    authorId: source.authorId,
    authorName: source.authorName,
    status: "draft",
    submittedAt: null,
    projects: structuredClone(source.projects),
    items: [],
    decisions: [],
  });
}
