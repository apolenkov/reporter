import type { Prisma } from "@prisma/client";
import {
  type AdminProject,
  adminProjectSchema,
  type GroupProduct,
  type GroupProductEdgeInput,
  groupProductSchema,
  type ReportingGroup,
  reportingGroupSchema,
} from "@weeklyreport/shared";

import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { lockUser } from "../../lib/saml-env-keys/user-activity-assignment.js";
import {
  AdminGroupProductConflictError,
  type ProductGroupOwnership,
} from "./admin-reopen-request-lifecycle/admin-shared.js";

// Group ownership lives on Project.groupId now; the public GroupProduct edge
// is a read-only projection of the owning project row (id and createdAt are
// the project's own columns, so the shape stays stable for the UI).
function toGroupProduct(row: { id: string; createdAt: Date; groupId: string }): GroupProduct {
  return groupProductSchema.parse({
    id: row.id,
    groupId: row.groupId,
    productId: row.id,
    createdAt: row.createdAt,
  });
}

// Name the current owner so the admin can resolve the conflict explicitly.
async function throwProductOwnershipConflict(
  prisma: Pick<PrismaService, "reportingGroup">,
  groupId: string,
): Promise<never> {
  const currentGroup = await prisma.reportingGroup.findUnique({
    where: { id: groupId },
    select: { name: true },
  });
  if (currentGroup === null) {
    // FK integrity guarantees the owning group row exists; its absence is a
    // data-integrity anomaly, never a reason to invent an "another group" label.
    throw new AdminGroupProductConflictError(
      `Product is already attached to group ${groupId}, but the group's row is missing. Refresh and retry.`,
    );
  }
  throw new AdminGroupProductConflictError(
    `Product is already attached to ${currentGroup.name}. Detach it there before attaching it to another group.`,
  );
}

interface ProjectOwnershipRow {
  id: string;
  createdAt: Date;
  groupId: string | null;
  leads: { lead: { id: string; role: string; reportingGroupId: string | null } }[];
}

// A never-existing product must surface as the typed conflict, not a raw
// Prisma not-found raised before the ownership graph is read.
async function readProjectOwnership(
  tx: Prisma.TransactionClient,
  projectId: string,
): Promise<ProjectOwnershipRow | null> {
  return tx.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      createdAt: true,
      groupId: true,
      leads: { select: { lead: { select: { id: true, role: true, reportingGroupId: true } } } },
    },
  });
}

// Code-unit order, matching the stable user-lock order of the ownership
// writers, so concurrent locks cannot deadlock on opposite orders.
function leadIdsOf(project: ProjectOwnershipRow): string[] {
  return project.leads
    .map(({ lead }) => lead.id)
    .sort((left, right) => (left < right ? -1 : Number(left > right)));
}

function sameLeadIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index]);
}

// Assert the group scoping that survives the table change: every current lead
// must be a lead of the owning group (or, when unattached, of the target
// group). Idempotent re-attaches are gated the same way as fresh ones.
function assertLeadsMatchGroup(project: ProjectOwnershipRow, input: GroupProductEdgeInput): void {
  if (project.leads.length === 0) {
    throw new AdminGroupProductConflictError(
      `Project ${input.productId} has no lead user. Assign a lead before attaching it to a group.`,
    );
  }
  if (project.leads.some(({ lead }) => lead.role !== "lead")) {
    throw new AdminGroupProductConflictError(
      `Project ${input.productId} must be owned by an active lead user.`,
    );
  }
  const requiredGroupId = project.groupId ?? input.groupId;
  if (project.leads.some((edge) => edge.lead.reportingGroupId !== requiredGroupId)) {
    throw new AdminGroupProductConflictError(
      project.groupId === null
        ? `Project ${input.productId} is owned by another reporting group.`
        : `Project ${input.productId} lead and product group ownership do not match.`,
    );
  }
}

// A concurrent attach won the guarded write: the winner's row decides.
async function resolveConcurrentAttach(
  tx: Prisma.TransactionClient,
  input: GroupProductEdgeInput,
): Promise<GroupProduct> {
  const winner = await readProjectOwnership(tx, input.productId);
  if (winner?.groupId === input.groupId)
    return toGroupProduct({ ...winner, groupId: input.groupId });
  if (winner?.groupId != null) return throwProductOwnershipConflict(tx, winner.groupId);
  throw new AdminGroupProductConflictError(
    "Product ownership changed concurrently. Refresh and try again.",
  );
}

async function lockProjectLeads(
  tx: Prisma.TransactionClient,
  input: GroupProductEdgeInput,
): Promise<ProjectOwnershipRow> {
  const before = await readProjectOwnership(tx, input.productId);
  if (before === null) {
    throw new AdminGroupProductConflictError(
      `Project ${input.productId} was not found. Refresh and retry.`,
    );
  }
  // Lock every current lead in one stable order, then re-read, so a role or
  // reporting-group change cannot race an attach into a cross-group edge.
  const lockedLeadIds = leadIdsOf(before);
  for (const leadId of lockedLeadIds) {
    await lockUser(tx, leadId);
  }
  const project = await readProjectOwnership(tx, input.productId);
  if (project === null || !sameLeadIds(lockedLeadIds, leadIdsOf(project))) {
    throw new AdminGroupProductConflictError(
      `Project ${input.productId} changed ownership concurrently. Refresh and retry.`,
    );
  }
  return project;
}

// One group per product: same group is idempotent; different group rejects
// (no silent ownership move — UI must detach first).
export async function attachProductToGroup(
  prisma: PrismaService,
  input: GroupProductEdgeInput,
): Promise<GroupProduct> {
  return prisma.$transaction(async (tx) => {
    const project = await lockProjectLeads(tx, input);
    assertLeadsMatchGroup(project, input);
    if (project.groupId === input.groupId) {
      return toGroupProduct({ ...project, groupId: input.groupId });
    }
    if (project.groupId !== null) {
      return throwProductOwnershipConflict(tx, project.groupId);
    }
    // Guarded CAS: a concurrent attach that committed after the re-read
    // matches zero rows here and decides the outcome, exactly like the old
    // unique index on GroupProduct.productId used to.
    const { count } = await tx.project.updateMany({
      where: { id: input.productId, groupId: null },
      data: { groupId: input.groupId },
    });
    if (count === 0) {
      return resolveConcurrentAttach(tx, input);
    }
    return toGroupProduct({ id: project.id, createdAt: project.createdAt, groupId: input.groupId });
  });
}

// updateMany so an already-absent edge is a no-op (UI double-click / race safe).
export async function detachProductFromGroup(
  prisma: PrismaService,
  input: GroupProductEdgeInput,
): Promise<void> {
  await prisma.project.updateMany({
    where: { id: input.productId, groupId: input.groupId },
    data: { groupId: null },
  });
}

export function toAdminProject(
  row: Prisma.ProjectGetPayload<{ include: { leads: { include: { lead: true } } } }>,
): AdminProject {
  const { id, name, archived, updatedAt: version, leads } = row;
  const only = leads.length === 1 ? leads[0] : undefined;
  const owners = only
    ? { leadId: only.leadId, leadName: only.lead.name }
    : { leadIds: leads.map((edge) => edge.leadId).sort((a, b) => a.localeCompare(b)) };
  return adminProjectSchema.parse({ id, name, archived, updatedAt: version, ...owners });
}

export async function listGroupProducts(
  prisma: PrismaService,
  groupId: string,
): Promise<AdminProject[]> {
  const rows = await prisma.project.findMany({
    where: { groupId },
    include: { leads: { include: { lead: true } } },
    orderBy: { name: "asc" },
  });
  return rows.map(toAdminProject);
}

export async function listProductGroups(
  prisma: PrismaService,
  productId: string,
): Promise<ReportingGroup[]> {
  const project = await prisma.project.findUnique({
    where: { id: productId },
    select: { group: true },
  });
  return project?.group ? [reportingGroupSchema.parse(project.group)] : [];
}

// One query for the catalog; every requested id is present (group null if unowned).
export async function listProductGroupOwnership(
  prisma: PrismaService,
  productIds: readonly string[],
): Promise<ProductGroupOwnership[]> {
  const rows = await prisma.project.findMany({
    where: { id: { in: [...productIds] } },
    select: { id: true, group: { select: { id: true, name: true } } },
  });
  const ownerByProductId = new Map(
    rows.flatMap((row) => (row.group === null ? [] : [[row.id, row.group] as const])),
  );
  return productIds.map((productId) => ({
    productId,
    group: ownerByProductId.get(productId) ?? null,
  }));
}
