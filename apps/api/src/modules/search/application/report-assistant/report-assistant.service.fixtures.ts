import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { reportSectionReadModelSchema } from "@weeklyreport/shared";
import { type Mock } from "vitest";

import type { ReportOccurrence } from "../../domain/period-source-selection/report-retrieval.types.js";
import type { ReportAssistantService } from "../report-assistant-2/report-assistant.service.js";
import type { ReportAssistantTelemetry } from "../report-assistant-2/report-assistant.telemetry.js";
import type { ReportSearchRepository } from "../report-assistant-2/report-search.repository.js";
import type { SemanticRetrievalService } from "../semantic-preparation/semantic-retrieval.service.js";
import type {
  CitationRepairInput,
  GroundedAnswer,
  ReportAssistantAnswerPort,
  ReportAssistantPlannerPort,
  ReportAssistantPlannerRepairPort,
  ReportAssistantResourceGuardPort,
} from "./report-assistant.ports.js";

export const ACTOR_ID = "659b2767-0f86-41e2-b025-49730ca010e4";

const REPORT_ID = "6f99661a-cac6-4d06-bf08-2a14cced554d";

export const SECTION_ID = "2a223d8b-c4b2-473c-8a7b-15ecc52195c7";

const PERIOD_ID = "4ff69d14-ec8c-4f1c-b62b-73bee530fc7d";

export const PRODUCT_ID = "eeb16c80-2f85-48a0-b838-d8096981ddba";

export const FOREIGN_AUTHOR_ID = "9f57f7b0-5c30-4d16-b5b0-07cfb3beab6c";

const ownedProject = (): ReportSectionReadModel["projects"][number] => ({
  projectId: PRODUCT_ID,
  projectName: "CRM Portal",
  trafficLight: "green",
  ownedStages: [],
  stageSet: [],
  ownerGroupId: null,
});

const releaseItem = (text: string): ReportSectionReadModel["items"][number] => ({
  projectId: PRODUCT_ID,
  type: "current",
  text,
  tag: "release",
  workflowStatus: "in_progress",
  carriedOver: false,
  priorityRank: null,
  stageNames: ["Development"],
});

const releaseRisk = (): ReportSectionReadModel["risks"][number] => ({
  projectId: PRODUCT_ID,
  risk: "Release blocker",
  impact: "Customer delay",
  mitigation: "Roll back safely",
  severity: "blocked",
  stageNames: ["Development"],
});

export const section = (
  itemText = "Ship the release",
  authorId = ACTOR_ID,
  authorName = "Own Lead",
): ReportSectionReadModel => ({
  reportSectionId: SECTION_ID,
  reportId: REPORT_ID,
  authorId,
  authorName,
  authorRole: "lead",
  version: 1,
  status: "submitted",
  submittedAt: null,
  late: false,
  projects: [ownedProject()],
  referencedProjects: [],
  reviews: [],
  items: [releaseItem(itemText)],
  risks: [releaseRisk()],
  decisions: [],
  activities: [],
});

export const parsedActivities = (activities: unknown): ReportSectionReadModel["activities"] =>
  reportSectionReadModelSchema.parse({ ...section(), activities }).activities;

type OccurrenceContents = Pick<HarnessOptions, "additionalSections" | "decisions" | "activities">;

export const occurrence = (
  itemText = "Ship the release",
  authorName = "Own Lead",
  { additionalSections = [], decisions = [], activities = [] }: OccurrenceContents = {},
): ReportOccurrence => ({
  reportId: REPORT_ID,
  periodId: PERIOD_ID,
  periodLabel: "Week 31",
  periodStart: new Date("2026-08-03T00:00:00.000Z"),
  source: "live",
  sections: [
    { ...section(itemText, ACTOR_ID, authorName), decisions, activities },
    ...additionalSections,
  ],
});

export const source = {
  reportId: REPORT_ID,
  periodId: PERIOD_ID,
  periodLabel: "Week 31",
  periodStart: new Date("2026-08-03T00:00:00.000Z"),
  periodStatus: "open" as const,
  source: "live" as const,
};

export type Harness = Readonly<{
  service: ReportAssistantService;
  repository: ReportSearchRepository;
  planner: Mock<ReportAssistantPlannerPort["plan"]>;
  plannerRepair: Mock<ReportAssistantPlannerRepairPort["repairPlan"]>;
  answerer: Mock<ReportAssistantAnswerPort["answer"]>;
  answerRepair: Mock<(input: CitationRepairInput) => Promise<GroundedAnswer>>;
  resolveActive: Mock;
}>;

export type HarnessOptions = Readonly<{
  repairedPlan?: unknown;
  invalidAnswer?: boolean;
  repairedAnswer?: GroundedAnswer;
  exhaustiveLimit?: number;
  recordText?: string;
  authorName?: string;
  additionalSections?: readonly ReportSectionReadModel[];
  decisions?: ReportSectionReadModel["decisions"];
  activities?: ReportSectionReadModel["activities"];
  contextTokenBudget?: number;
  sharedProductIds?: readonly string[];
  semanticRetrieval?: SemanticRetrievalService;
  telemetry?: ReportAssistantTelemetry;
  runtimeModel?: string;
  runtimeUnavailable?: boolean;
  resourceGuard?: ReportAssistantResourceGuardPort;
}>;

export const citationText = (sourceIds: readonly string[]): string =>
  sourceIds.map((sourceId) => `[${sourceId}]`).join("");

export const request = { question: "What changed?", resolutionTokens: [] };

export const activeLeaseSignal = (): AbortSignal => new AbortController().signal;
