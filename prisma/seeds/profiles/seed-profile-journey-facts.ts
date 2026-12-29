import type { $Enums, Prisma, PrismaClient } from "@prisma/client";

import { PUBLISHED_REPORT_ID } from "../support/seed-constants.js";
import type { SEED_PROFILE_SCOPES } from "./seed-profile-scope.js";

interface LoadDemoFactsResult {
  roles: (Prisma.PickEnumerable<Prisma.UserGroupByOutputType, "role"[]> & {})[];
  health: (Prisma.PickEnumerable<Prisma.ProjectStatusGroupByOutputType, "status"[]> & {})[];
  sections: (Prisma.PickEnumerable<Prisma.ReportSectionGroupByOutputType, "status"[]> & {})[];
  published: { periodState: $Enums.PeriodState } | null;
  reminders: {
    deadline: Date;
    id: string;
    kind: $Enums.ReminderRuleKind;
    report: { deadline: Date | null };
    fireAt: Date;
    timezone: string;
    policy: {
      kind: $Enums.ReminderRuleKind;
      timezone: string;
      active: boolean;
      offsetMinutes: number;
      validFrom: Date;
      validUntil: Date | null;
    };
  }[];
  assignments: { userId: string; project: { leads: { leadId: string }[] } }[];
  reopen: {
    id: string;
    reportSection: {
      status: $Enums.ReportSectionStatus;
      report: {
        id: string;
        periodStatus: $Enums.PeriodStatus;
        archived: boolean;
        periodState: $Enums.PeriodState;
      };
    };
  }[];
}

type DemoScope = (typeof SEED_PROFILE_SCOPES)["demo"];

function groupUserRoles(prisma: PrismaClient, scope: DemoScope) {
  return prisma.user.groupBy({
    by: ["role"],
    where: { id: { in: [...scope.userIds] } },
  });
}

function groupProjectHealth(prisma: PrismaClient, scope: DemoScope) {
  return prisma.projectStatus.groupBy({
    by: ["status"],
    where: {
      reportSection: { reportId: { in: [...scope.reportIds] } },
      projectId: { in: [...scope.projectIds] },
    },
  });
}

function groupSectionStatuses(prisma: PrismaClient, scope: DemoScope) {
  return prisma.reportSection.groupBy({
    by: ["status"],
    where: { reportId: { in: [...scope.reportIds] } },
  });
}

function findPublishedPeriod(prisma: PrismaClient) {
  return prisma.report.findUnique({
    where: { id: PUBLISHED_REPORT_ID },
    select: { periodState: true },
  });
}

function findActiveReminderRules(prisma: PrismaClient, scope: DemoScope) {
  return prisma.reminderRule.findMany({
    where: {
      reportId: { in: [...scope.reportIds] },
      status: "active",
    },
    select: {
      id: true,
      kind: true,
      fireAt: true,
      deadline: true,
      timezone: true,
      report: { select: { deadline: true } },
      policy: {
        select: {
          kind: true,
          offsetMinutes: true,
          timezone: true,
          active: true,
          validFrom: true,
          validUntil: true,
        },
      },
    },
  });
}

function findStageOwners(prisma: PrismaClient, scope: DemoScope) {
  return prisma.stageAssignment.findMany({
    where: { projectId: { in: [...scope.projectIds] } },
    select: { userId: true, project: { select: { leads: { select: { leadId: true } } } } },
  });
}

function findPendingReopenRequests(prisma: PrismaClient, scope: DemoScope) {
  return prisma.reopenRequest.findMany({
    where: {
      status: "pending",
      reportSection: { reportId: { in: [...scope.reportIds] } },
    },
    select: {
      id: true,
      reportSection: {
        select: {
          status: true,
          report: {
            select: {
              id: true,
              archived: true,
              periodState: true,
              periodStatus: true,
            },
          },
        },
      },
    },
  });
}

/** Reads the demo-profile rows the journey assertions inspect, in one round trip. */
export async function loadDemoFacts(
  prisma: PrismaClient,
  scope: DemoScope,
): Promise<LoadDemoFactsResult> {
  const [roles, health, sections, published, reminders, assignments, reopen] = await Promise.all([
    groupUserRoles(prisma, scope),
    groupProjectHealth(prisma, scope),
    groupSectionStatuses(prisma, scope),
    findPublishedPeriod(prisma),
    findActiveReminderRules(prisma, scope),
    findStageOwners(prisma, scope),
    findPendingReopenRequests(prisma, scope),
  ]);
  return { roles, health, sections, published, reminders, assignments, reopen };
}
