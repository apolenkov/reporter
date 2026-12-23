import { Inject, Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  ADMIN_RECORD_CHANGED_MESSAGE,
  nextUpdatedAt,
  type ProjectActivity,
  type ProjectActivityLeadEdge,
  projectActivitySchema,
} from "@weeklyreport/shared";

import { PrismaService } from "../../infrastructure/prisma/prisma.service.js";
import {
  currentEditableReportWhere,
  lockCurrentEditableReport,
} from "../../lib/logger/report-lifecycle.js";
import { lockStatusGraph } from "../../lib/saml-env-keys/status-graph-lock.js";
import { lockUser } from "../../lib/saml-env-keys/user-activity-assignment.js";
import { ProjectActivityConflictError } from "./project-activity.errors.js";
import {
  assertGroupMoveAllowed,
  assertLeadAttachable,
  reconcileProducts,
} from "./project-activity.persistence-guards.js";
import type { ProjectActivityRepository } from "./project-activity.service.js";
import { runProjectActivityTransaction } from "./project-activity/project-activity.transaction.js";

// Prisma row shape shared by every read below (leads joined for `leadIds`,
// label-only product links joined for `linkedProducts`).
const activityInclude = {
  leads: { select: { leadId: true } },
  activityProducts: {
    select: { product: { select: { id: true, name: true } } },
  },
} as const;

interface ActivityRow {
  id: string;
  name: string;
  groupId: string;
  jiraAccounts: string[];
  archived: boolean;
  updatedAt: Date;
  leads: { leadId: string }[];
  activityProducts: { product: { id: string; name: string } }[];
}

// Zod-parse on the way out so the wire contract is enforced at the
// repository boundary.
function toReadModel(row: ActivityRow): ProjectActivity {
  return projectActivitySchema.parse({
    id: row.id,
    name: row.name,
    groupId: row.groupId,
    // activity-first-class: M:N label-only product links, name-sorted for a
    // stable admin-list order.
    linkedProducts: row.activityProducts
      .map((link) => ({
        productId: link.product.id,
        productName: link.product.name,
      }))
      .sort((a, b) => a.productName.localeCompare(b.productName)),
    jiraAccounts: row.jiraAccounts,
    archived: row.archived,
    leadIds: [...row.leads.map((lead) => lead.leadId)].sort((a, b) => a.localeCompare(b)),
    updatedAt: row.updatedAt,
  });
}

@Injectable()
export class ProjectActivityPrismaRepository implements ProjectActivityRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(): Promise<ProjectActivity[]> {
    const rows = await this.prisma.projectActivity.findMany({
      include: activityInclude,
      orderBy: { name: "asc" },
    });
    return rows.map(toReadModel);
  }

  async findById(activityId: string): Promise<ProjectActivity | null> {
    const row = await this.prisma.projectActivity.findUnique({
      where: { id: activityId },
      include: activityInclude,
    });
    return row ? toReadModel(row) : null;
  }

  async create(input: {
    name: string;
    groupId: string;
    linkedProductIds: string[];
    jiraAccounts: string[];
  }): Promise<ProjectActivity> {
    const { linkedProductIds, ...data } = input;
    // The column is case-sensitive text, so ids are compared in the wire
    // schema's canonical lowercase form; dedup keeps an in-payload repeat off
    // the (activityId, productId) unique constraint.
    const uniqueProductIds = [...new Set(linkedProductIds.map((id) => id.toLowerCase()))];
    const row = await this.prisma.projectActivity.create({
      data: {
        ...data,
        // activity-first-class: seed the label-only join rows in the same write.
        activityProducts: {
          create: uniqueProductIds.map((productId) => ({ productId })),
        },
      },
      include: activityInclude,
    });
    return toReadModel(row);
  }

  async update(input: {
    id: string;
    name: string;
    groupId: string;
    linkedProductIds: string[];
    jiraAccounts: string[];
    expectedUpdatedAt?: Date;
  }): Promise<ProjectActivity> {
    const { id, linkedProductIds, expectedUpdatedAt, ...data } = input;
    const row = await runProjectActivityTransaction(this.prisma, async (tx) => {
      await assertGroupMoveAllowed(tx, id, data.groupId);
      if (expectedUpdatedAt) {
        // One conditional UPDATE: a concurrent save that advanced updatedAt
        // matches zero rows and rolls back instead of overwriting it.
        const { count } = await tx.projectActivity.updateMany({
          where: { id, updatedAt: expectedUpdatedAt },
          data: { ...data, updatedAt: nextUpdatedAt(expectedUpdatedAt) },
        });
        if (count === 0) throw new ProjectActivityConflictError(ADMIN_RECORD_CHANGED_MESSAGE);
      } else {
        await tx.projectActivity.update({ where: { id }, data });
      }
      await reconcileProducts(tx, id, linkedProductIds);
      return tx.projectActivity.findUniqueOrThrow({
        where: { id },
        include: activityInclude,
      });
    });
    return toReadModel(row);
  }

  async setArchived(
    activityId: string,
    archived: boolean,
    expectedUpdatedAt?: Date,
  ): Promise<ProjectActivity> {
    if (expectedUpdatedAt) {
      const row = await runProjectActivityTransaction(this.prisma, async (tx) => {
        const { count } = await tx.projectActivity.updateMany({
          where: { id: activityId, updatedAt: expectedUpdatedAt },
          data: { archived, updatedAt: nextUpdatedAt(expectedUpdatedAt) },
        });
        if (count === 0) throw new ProjectActivityConflictError(ADMIN_RECORD_CHANGED_MESSAGE);
        return tx.projectActivity.findUniqueOrThrow({
          where: { id: activityId },
          include: activityInclude,
        });
      });
      return toReadModel(row);
    }
    const row = await this.prisma.projectActivity.update({
      where: { id: activityId },
      data: { archived },
      include: activityInclude,
    });
    return toReadModel(row);
  }

  async attachLead(edge: ProjectActivityLeadEdge): Promise<void> {
    await runProjectActivityTransaction(this.prisma, async (tx) => {
      await lockStatusGraph(tx);
      await lockUser(tx, edge.leadId);
      // Provisioning locks the parent report before creating a section. Lock
      // every current editable parent first, otherwise a first provisioning
      // transaction can be invisible to this transaction's section scan.
      const lockedReports = await lockAllEditableReports(tx);
      await assertLeadAttachable(tx, edge);
      await tx.projectActivityLead.upsert({
        where: { activityId_leadId: edge },
        create: edge,
        update: {},
      });
      await addStatusRowsToDrafts(tx, edge, lockedReports);
    });
  }

  async detachLead(edge: ProjectActivityLeadEdge): Promise<void> {
    await runProjectActivityTransaction(this.prisma, async (tx) => {
      await lockStatusGraph(tx);
      const editableReports = await lockAllEditableReports(tx);
      // The edge and its live status rows are one current-state mutation.
      // Published/closed sections are deliberately outside the delete set.
      await tx.projectActivityLead.deleteMany({ where: edge });
      if (editableReports.length === 0) return;
      const sections = await tx.reportSection.findMany({
        where: {
          authorId: edge.leadId,
          reportId: { in: editableReports },
          status: "draft",
        },
        select: { id: true },
      });
      await tx.activityStatus.deleteMany({
        where: {
          activityId: edge.activityId,
          reportSectionId: { in: sections.map((section) => section.id) },
        },
      });
      // Bump the affected drafts so an in-flight save holding a pre-detach model
      // fails its version CAS instead of recreating an orphan status row.
      await tx.reportSection.updateMany({
        where: { id: { in: sections.map((section) => section.id) } },
        data: { version: { increment: 1 } },
      });
    });
  }

  async groupExists(groupId: string): Promise<boolean> {
    const group = await this.prisma.reportingGroup.findUnique({
      where: { id: groupId },
      select: { id: true },
    });
    return group !== null;
  }

  async findExistingProductIds(productIds: readonly string[]): Promise<string[]> {
    const products = await this.prisma.project.findMany({
      where: { id: { in: [...productIds] } },
      select: { id: true },
    });
    return products.map(({ id }) => id);
  }
}

async function addStatusRowsToDrafts(
  tx: Prisma.TransactionClient,
  edge: ProjectActivityLeadEdge,
  reportIds: string[],
): Promise<void> {
  const sections = await tx.reportSection.findMany({
    where: {
      authorId: edge.leadId,
      reportId: { in: reportIds },
      status: "draft",
    },
    select: { id: true, reportId: true },
  });
  await tx.activityStatus.createMany({
    data: sections.map((section) => ({
      reportSectionId: section.id,
      activityId: edge.activityId,
      status: null,
    })),
    skipDuplicates: true,
  });
  // Bump the affected drafts so an in-flight save holding a pre-attach model
  // fails its version CAS instead of erasing the freshly created status rows.
  await tx.reportSection.updateMany({
    where: { id: { in: sections.map((section) => section.id) } },
    data: { version: { increment: 1 } },
  });
}

async function lockAllEditableReports(tx: Prisma.TransactionClient): Promise<string[]> {
  const candidates = await tx.report.findMany({
    where: currentEditableReportWhere(),
    select: { id: true },
    orderBy: { id: "asc" },
  });
  const editableReports: string[] = [];
  for (const { id: reportId } of candidates) {
    const gate = await lockCurrentEditableReport(tx, { reportId });
    if (gate.kind === "editable") editableReports.push(gate.reportId);
  }
  return editableReports;
}
