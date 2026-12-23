import { Inject, Injectable } from "@nestjs/common";
import type {
  AdminProject,
  AdminProjectSaveInput,
  AdminSnapshot,
  AdminUserInput,
  AppSettings,
  GroupProduct,
  GroupProductEdgeInput,
  PeriodState,
  ReminderPolicy,
  ReportingGroup,
  ReportingGroupSaveInput,
  StageAssignment,
  UserSession,
} from "@weeklyreport/shared";

import { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { APP_LOGGER } from "../../../lib/audit-logger.js";
import { type AppLogger, createNullLogger } from "../../../lib/logger/logger.js";
import { PolicyApplicatorService } from "../../reminders/index.js";
import * as entityWriteQueries from "../admin-entity-write.queries";
import * as groupQueries from "../admin-group.queries";
import * as groupProductQueries from "../admin-group-product.queries";
import * as periodQueries from "../admin-jobs/admin-period.queries";
import * as periodLifecycle from "../admin-jobs/admin-period-lifecycle";
import * as policyQueries from "../admin-jobs/admin-reminder-policy.queries";
import * as reopenQueries from "../admin-reopen-request-lifecycle/admin-reopen-request-lifecycle.js";
import * as settingsQueries from "../admin-reopen-request-lifecycle/admin-settings.queries";
import type {
  AdminRepository,
  DecideReopenRequestInput,
  ListReopenRequestsInput,
  PeriodListCursor,
  PeriodRowFromRepo,
  ProductGroupOwnership,
  ReopenDecisionOutcome,
  ReopenRequestRow,
  StageAssignmentCountRow,
  StageAssignmentSaveInput,
  StageRow,
} from "../admin-reopen-request-lifecycle/admin-shared";
import * as snapshotQueries from "../admin-snapshot-period-order/admin-snapshot.queries";
import * as snapshotWriteQueries from "../admin-snapshot-period-order/admin-snapshot-write.queries";
import * as stageQueries from "../admin-snapshot-period-order/admin-stage.queries";

// Prisma implementation of AdminRepository — a thin DI facade delegating to
// sibling `admin-*.queries.ts` modules, with output parsed through their Zod
// schemas. Method signatures match the AdminRepository interface + DI token.
@Injectable()
export class AdminPrismaRepository implements AdminRepository {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    // post-create hook that materializes one
    // ReminderRule per active ReminderPolicy whose validity window
    // covers the new period's deadline. Wired in admin.module.ts.
    @Inject(PolicyApplicatorService)
    private readonly policyApplicator?: PolicyApplicatorService,
    @Inject(APP_LOGGER)
    private readonly logger: AppLogger = createNullLogger(),
  ) {}

  // ---- AppSettings ----

  getSettings(): Promise<AppSettings> {
    return settingsQueries.getSettings(this.prisma);
  }

  updateSettings(data: Partial<AppSettings>): Promise<AppSettings> {
    return settingsQueries.updateSettings(this.prisma, data);
  }

  // ---- ReportingGroup + StageAssignment ----

  saveReportingGroup(group: ReportingGroupSaveInput): Promise<ReportingGroup> {
    return groupQueries.saveReportingGroup(this.prisma, group);
  }

  archiveReportingGroup(groupId: string, expectedUpdatedAt?: Date): Promise<ReportingGroup> {
    return groupQueries.archiveReportingGroup(this.prisma, groupId, expectedUpdatedAt);
  }

  saveStageAssignment(data: StageAssignmentSaveInput): Promise<StageAssignment> {
    return stageQueries.saveStageAssignment(this.prisma, data);
  }

  deleteStageAssignment(id: string, expectedUserId?: string): Promise<void> {
    return stageQueries.deleteStageAssignment(this.prisma, id, expectedUserId);
  }

  listStageAssignments(projectId: string): Promise<StageAssignment[]> {
    return stageQueries.listStageAssignments(this.prisma, projectId);
  }

  // ---- ReminderPolicy ----

  listReminderPolicies(): Promise<ReminderPolicy[]> {
    return policyQueries.listReminderPolicies(this.prisma);
  }

  saveReminderPolicy(policy: ReminderPolicy): ReturnType<AdminRepository["saveReminderPolicy"]> {
    return policyQueries.saveReminderPolicy(this.prisma, policy);
  }

  deleteReminderPolicy(policyId: string): Promise<void> {
    return policyQueries.deleteReminderPolicy(this.prisma, policyId);
  }

  // ---- AdminSnapshot ----

  getSnapshot(): Promise<AdminSnapshot> {
    return snapshotQueries.getSnapshot(this.prisma);
  }

  saveSnapshot(snapshot: AdminSnapshot): Promise<AdminSnapshot> {
    return snapshotWriteQueries.saveSnapshot(this.prisma, snapshot, {
      policyApplicator: this.policyApplicator,
      logger: this.logger,
    });
  }

  // ---- Targeted single-entity writes ----

  upsertUser(user: AdminUserInput): Promise<void> {
    return entityWriteQueries.upsertUser(this.prisma, user);
  }

  removeUser(userId: string): Promise<void> {
    return entityWriteQueries.removeUser(this.prisma, userId);
  }

  upsertProject(project: AdminProjectSaveInput): Promise<void> {
    return entityWriteQueries.upsertProject(this.prisma, project);
  }

  removeProject(projectId: string, expectedUpdatedAt?: Date): Promise<void> {
    return entityWriteQueries.removeProject(this.prisma, projectId, expectedUpdatedAt);
  }

  // ---- Periods ----

  listPeriodsByState(filter: {
    states: readonly PeriodState[];
    cursor?: PeriodListCursor;
    limit: number;
  }): Promise<PeriodRowFromRepo[]> {
    return periodQueries.listPeriodsByState(this.prisma, filter);
  }

  findOverlappingPeriod(input: {
    periodStart: Date;
    periodEnd: Date;
    excludeId?: string;
  }): Promise<{ id: string; periodStart: Date; periodEnd: Date } | null> {
    return periodQueries.findOverlappingPeriod(this.prisma, input);
  }

  async createPeriodManual(
    input: Parameters<AdminRepository["createPeriodManual"]>[0],
    now?: Date,
  ): ReturnType<AdminRepository["createPeriodManual"]> {
    const created = await periodLifecycle.createPeriodManual(this.prisma, input);
    await this.materializeReminderRules(created.id, now);
    return created;
  }

  // Materialize one ReminderRule per active policy on the fresh period. `now`
  // is forwarded so a backfilled period with a past deadline does not arm
  // elapsed reminders as active. Runs after the create commits: a hook
  // failure is logged for the hourly missing-rule repair sweep, not
  // propagated — the period row already exists.
  private async materializeReminderRules(periodId: string, now: Date | undefined): Promise<void> {
    if (!this.policyApplicator) return;
    try {
      await this.policyApplicator.applyToPeriod(periodId, now);
    } catch (error: unknown) {
      this.logger.error("post-commit reminder policy application failed", {
        phase: "create-period-manual",
        committed: true,
        reportIds: [periodId],
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  readPeriodById(periodId: string): ReturnType<AdminRepository["readPeriodById"]> {
    return periodQueries.readPeriodById(this.prisma, periodId);
  }

  updatePeriodManual(
    input: Parameters<AdminRepository["updatePeriodManual"]>[0],
  ): ReturnType<AdminRepository["updatePeriodManual"]> {
    return periodLifecycle.updatePeriodManual(this.prisma, input);
  }

  archivePeriod(periodId: string): Promise<void> {
    return periodLifecycle.archivePeriod(this.prisma, periodId);
  }

  unarchivePeriod(periodId: string, now: Date): Promise<{ nextPeriodState: PeriodState }> {
    return periodLifecycle.unarchivePeriod(this.prisma, periodId, now);
  }

  deleteReport(reportId: string): Promise<void> {
    return periodQueries.deleteReport(this.prisma, reportId);
  }

  // ---- Group ↔ Product M:M ----

  attachProductToGroup(input: GroupProductEdgeInput): Promise<GroupProduct> {
    return groupProductQueries.attachProductToGroup(this.prisma, input);
  }

  detachProductFromGroup(input: GroupProductEdgeInput): Promise<void> {
    return groupProductQueries.detachProductFromGroup(this.prisma, input);
  }

  listGroupProducts(groupId: string): Promise<AdminProject[]> {
    return groupProductQueries.listGroupProducts(this.prisma, groupId);
  }

  listProductGroups(productId: string): Promise<ReportingGroup[]> {
    return groupProductQueries.listProductGroups(this.prisma, productId);
  }

  listProductGroupOwnership(productIds: readonly string[]): Promise<ProductGroupOwnership[]> {
    return groupProductQueries.listProductGroupOwnership(this.prisma, productIds);
  }

  // ---- Deactivate/activate user, stage catalogue ----

  deactivateUser(userId: string, expectedUpdatedAt?: Date): Promise<void> {
    return entityWriteQueries.deactivateUser(this.prisma, userId, expectedUpdatedAt);
  }

  activateUser(userId: string, expectedUpdatedAt?: Date): Promise<void> {
    return entityWriteQueries.activateUser(this.prisma, userId, expectedUpdatedAt);
  }

  listStages(): Promise<StageRow[]> {
    return stageQueries.listStages(this.prisma);
  }

  listStageAssignmentCounts(): Promise<StageAssignmentCountRow[]> {
    return stageQueries.listStageAssignmentCounts(this.prisma);
  }

  // ---- Reopen-request lifecycle ----

  listReopenRequests(input: ListReopenRequestsInput): Promise<ReopenRequestRow[]> {
    return reopenQueries.listReopenRequests(this.prisma, input);
  }

  countPendingReopenRequests(session: UserSession): Promise<number> {
    return reopenQueries.countPendingReopenRequests(this.prisma, session);
  }

  decideReopenRequest(input: DecideReopenRequestInput): Promise<ReopenDecisionOutcome> {
    return reopenQueries.decideReopenRequest(this.prisma, input);
  }
}
