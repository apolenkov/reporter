import type { PrismaClient } from "@prisma/client";

import type { ActivityService } from "../../../modules/activity/index.js";
import type { ActionLogService } from "../../../modules/admin/index.js";
import type { JobsService } from "../../../modules/admin/index.js";
import type {
  PeriodAdminService,
  ProjectAdminService,
  ReminderAdminService,
  ReopenRequestAdminService,
  SnapshotAdminService,
} from "../../../modules/admin/index.js";
import type { SessionRevocationService } from "../../../modules/admin/index.js";
import type { AiPromptService } from "../../../modules/ai-prompts/index.js";
import type { AiProviderConfigurationService } from "../../../modules/ai-provider/index.js";
import type { AnalyticsService } from "../../../modules/analytics/index.js";
import type { ArchiveService } from "../../../modules/archive/index.js";
import type { AutoCarryOverOutcome } from "../../../modules/carry-over/index.js";
import type { OrganizationService } from "../../../modules/organization/index.js";
import type { PdfExportService } from "../../../modules/pdf-export/index.js";
import type { PeriodService } from "../../../modules/period/index.js";
import type { ProjectActivityService } from "../../../modules/project-activity/index.js";
import type { PublicationService } from "../../../modules/publication/index.js";
import type { RemindersService } from "../../../modules/reminders/index.js";
import type { LeadFormService } from "../../../modules/report-sections/index.js";
import type { ReportSectionsService } from "../../../modules/report-sections/index.js";
import type { RetainedIncompleteRecordsService } from "../../../modules/report-sections/index.js";
import type { ReviewService } from "../../../modules/review/index.js";
import type { ReviewActionsService } from "../../../modules/review/index.js";
import type { ReportAssistantService, SearchService } from "../../../modules/search/index.js";
import type { TelemetryService } from "../../../modules/telemetry/index.js";
import type { WeeklyReportService } from "../../../modules/weekly-report/index.js";
import type { EnvConfig } from "../../config/env.schema";
import { type ActivityRouterRecord, createActivityRouter } from "../routers/activity.router.js";
import { type AdminRouterRecord, createAdminRouter } from "../routers/admin/admin.router.js";
import { type AiRouterRecord, createAiRouter } from "../routers/ai.router.js";
import { type AnalyticsRouterRecord, createAnalyticsRouter } from "../routers/analytics.router.js";
import { type ArchiveRouterRecord, createArchiveRouter } from "../routers/archive.router.js";
import { type AuthRouterRecord, createAuthRouter } from "../routers/auth.router.js";
import { createDevRouter, type DevRouterRecord } from "../routers/dev.router.js";
import {
  createLeadFormRouter,
  type LeadFormRouterRecord,
} from "../routers/lead-form-retained-records/lead-form.router.js";
import {
  createOrganizationRouter,
  type OrganizationRouterRecord,
} from "../routers/lead-form-retained-records/organization.router.js";
import {
  createPdfExportRouter,
  type PdfExportRouterRecord,
} from "../routers/lead-form-retained-records/pdf-export.router.js";
import {
  createPeriodRouter,
  type PeriodRouterRecord,
} from "../routers/lead-form-retained-records/period.router.js";
import {
  createProjectActivityRouter,
  type ProjectActivityRouterRecord,
} from "../routers/lead-form-retained-records/project-activity.router.js";
import {
  createRemindersRouter,
  type RemindersRouterRecord,
} from "../routers/lead-form-retained-records/reminders.router.js";
import {
  createReportsRouter,
  type ReportsRouterRecord,
} from "../routers/reports/reports.router.js";
import { createReviewRouter, type ReviewRouterRecord } from "../routers/reports/review.router.js";
import { createSearchRouter, type SearchRouterRecord } from "../routers/reports/search.router.js";
import {
  createTelemetryRouter,
  type TelemetryRouterRecord,
} from "../routers/reports/telemetry.router.js";
import {
  createWeeklyReportRouter,
  type WeeklyReportRouterRecord,
} from "../routers/reports/weekly-report.router.js";
import { router, type TrpcRouterOf } from "./trpc.middleware.js";

export interface AppRouterDeps {
  readonly prisma: PrismaClient;
  // Threaded from main.ts so procedures read the validated env, never raw
  // `process.env`.
  readonly env: EnvConfig;
  readonly reportSectionsService: ReportSectionsService;
  readonly reviewService: ReviewService;
  // Review write surface: rides `leadershipProcedure` (lead excluded), with
  // per-group scope and reviewer designation enforced inside the service.
  // Required: missing wiring must fail loud, never surface empty success.
  readonly reviewActionsService: ReviewActionsService;
  readonly publicationService: PublicationService;
  readonly pdfExportService: PdfExportService;
  readonly snapshotAdminService: SnapshotAdminService;
  readonly projectAdminService: ProjectAdminService;
  readonly reminderAdminService: ReminderAdminService;
  readonly periodAdminService: PeriodAdminService;
  readonly reopenRequestAdminService: ReopenRequestAdminService;
  readonly organizationService: OrganizationService;
  readonly remindersService: RemindersService;
  // Best-effort carry-over for a period minted open; never rejects (a
  // scheduled-born period carries at its scheduled→open flip instead).
  // Optional for role-coverage `{}` deps; main.ts always wires it.
  readonly autoCarryOver?: (targetReportId: string) => Promise<AutoCarryOverOutcome>;
  readonly archiveService: ArchiveService;
  readonly periodService: PeriodService;
  readonly weeklyReportService: WeeklyReportService;
  readonly leadFormService: LeadFormService;
  readonly retainedIncompleteRecordsService: RetainedIncompleteRecordsService;
  // Redis prefix invalidation on period publish/reopen.
  readonly analyticsService: AnalyticsService;
  readonly searchService: SearchService;
  readonly reportAssistantService: ReportAssistantService;
  readonly aiProviderService: AiProviderConfigurationService;
  readonly aiPromptService: AiPromptService;
  readonly activityService: ActivityService;
  // Distinct from activityService (live-status feed under activity.*).
  readonly projectActivityService: ProjectActivityService;
  readonly jobsService: JobsService;
  // Required: missing wiring must fail loud, never fabricate a zero payload.
  readonly telemetryService: TelemetryService;
  // Required: the admin deactivate/activate procedures enforce revocation; a
  // missing service must fail loud, not silently skip the Redis fast path.
  readonly sessionRevocationService: SessionRevocationService;
  readonly actionLogService: ActionLogService;
}

interface AppRouterRecordFields {
  auth: AuthRouterRecord;
  org: OrganizationRouterRecord;
  dev: DevRouterRecord;
  reports: ReportsRouterRecord;
  review: ReviewRouterRecord;
  pdfExport: PdfExportRouterRecord;
  admin: AdminRouterRecord;
  ai: AiRouterRecord;
  archive: ArchiveRouterRecord;
  reminders: RemindersRouterRecord;
  period: PeriodRouterRecord;
  weeklyReport: WeeklyReportRouterRecord;
  leadForm: LeadFormRouterRecord;
  analytics: AnalyticsRouterRecord;
  search: SearchRouterRecord;
  activity: ActivityRouterRecord;
  projectActivity: ProjectActivityRouterRecord;
  telemetry: TelemetryRouterRecord;
}

export type AppRouterRecord = {
  [TKey in keyof AppRouterRecordFields]: AppRouterRecordFields[TKey];
};

export type AppRouter = TrpcRouterOf<AppRouterRecord>;

export function createAppRouter(deps: AppRouterDeps): AppRouter {
  return router({
    auth: createAuthRouter(),
    org: createOrganizationRouter(deps),
    // Always mounted; each procedure refuses unless AUTH_DEV_MODE=true.
    dev: createDevRouter(deps),
    reports: createReportsRouter(deps),
    review: createReviewRouter(deps),
    pdfExport: createPdfExportRouter(deps),
    admin: createAdminRouter(deps),
    ai: createAiRouter(deps),
    archive: createArchiveRouter(deps),
    reminders: createRemindersRouter(deps),
    period: createPeriodRouter(deps),
    weeklyReport: createWeeklyReportRouter(deps),
    leadForm: createLeadFormRouter(deps),
    analytics: createAnalyticsRouter(deps),
    search: createSearchRouter(deps),
    activity: createActivityRouter(deps),
    projectActivity: createProjectActivityRouter(deps),
    telemetry: createTelemetryRouter(deps),
  });
}
