import type { Job } from "bullmq";
import { type Mock } from "vitest";

import { type AppLogger, createNullLogger } from "../../lib/logger/logger.js";
import type { SnapshotAdminService } from "../../modules/admin/index.js";
import type { EnvConfig } from "../config/env.schema";
import {
  type EmailReminderJobData,
  EmailReminderProcessor as ProductionEmailReminderProcessor,
} from "./email-reminder/email-reminder.processor.js";

/** The processor's trailing test-only dependencies, grouped for the fixture constructor. */
export interface EmailReminderProcessorFixtureOptions {
  readonly env: EnvConfig;
  readonly snapshot: SnapshotAdminService;
  readonly logger?: AppLogger;
}

export class EmailReminderProcessor extends ProductionEmailReminderProcessor {
  constructor(
    reminders: ConstructorParameters<typeof ProductionEmailReminderProcessor>[0],
    email: ConstructorParameters<typeof ProductionEmailReminderProcessor>[1],
    { env, snapshot, logger = createNullLogger() }: EmailReminderProcessorFixtureOptions,
  ) {
    super(reminders, email, env, snapshot, logger, null);
  }
}

// The processor reads env only in onModuleInit (not exercised here); a minimal
// stub satisfies the constructor for the processJob-focused tests.
export const STUB_ENV = {
  REDIS_DB: 15,
  REDIS_HOST: "localhost",
  REDIS_PORT: 6379,
} as EnvConfig;

/** The attempt budget a mocked job carries unless the caller overrides it. */
const DEFAULT_JOB_ATTEMPTS = 3;

export function createMockJob(
  data: EmailReminderJobData,
  attemptsMade = 0,
  attempts = DEFAULT_JOB_ATTEMPTS,
): Job<EmailReminderJobData> {
  return {
    data,
    attemptsMade,
    opts: { attempts },
  } as unknown as Job<EmailReminderJobData>;
}

// Test seam — `processJob` is `protected` on the class, but tests need to invoke
// it directly. Cast through this interface to call without `as any`.
export interface ProcessorTestSeam {
  processJob(job: Job<EmailReminderJobData>): Promise<void>;
}

export interface FailureTestSeam {
  onJobFailed(job: Job<EmailReminderJobData> | undefined, error: Error): void;
}

export type SpyLogger = AppLogger & {
  readonly warn: Mock<(message: string, context?: Record<string, unknown>) => void>;
  readonly error: Mock<(message: string, context?: Record<string, unknown>) => void>;
};

const organizationBrand = {
  shortName: "Acme",
  fullName: "Acme Corp",
};

export const deadlineJobData = {
  contractVersion: 1 as const,
  executionId: "exec-1",
  recipientEmail: "lead@example.test",
  kind: "deadline" as const,
  cycleDate: "2026-04-14",
  leadName: "Jane Lead",
  reportPeriod: "2026-04-07 – 2026-04-13",
  deadlineIso: "2026-04-14T18:00:00.000Z",
  sectionUrl: "https://app.example.com/reports/123",
  organization: organizationBrand,
};

export const defaultJobData: EmailReminderJobData = deadlineJobData;

export const escalationJobData = {
  contractVersion: 1 as const,
  executionId: "exec-3",
  recipientEmail: "head@example.test",
  kind: "escalation" as const,
  headName: "Head Person",
  cycleDate: "2026-04-14",
  reportPeriod: "2026-04-07 – 2026-04-13",
  dashboardUrl: "https://app.example.com/head/dashboard",
  lateLeads: [
    {
      leadName: "Jane Lead",
      sectionTitle: "Team Alpha",
      deadlineIso: "2026-04-14T18:00:00.000Z",
      sectionUrl: "https://app.example.com/head/report/r1?authorId=lead-1",
    },
  ],
  organization: organizationBrand,
};

export const renderedEmailFixture = {
  subject: "rendered subject",
  html: "<p>rendered html</p>",
  text: "rendered text",
};
