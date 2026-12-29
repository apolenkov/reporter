import { Prisma } from "@prisma/client";
import type { AdminSnapshot } from "@weeklyreport/shared";

import { lockUser } from "../../../lib/saml-env-keys/user-activity-assignment.js";
import { AdminSnapshotConflictError } from "../admin-errors.js";

interface AssignmentGraph {
  user: { id: string; role: string; reportingGroupId: string | null };
  group: { id: string; headUserId: string | null };
  project: { id: string; leadIds: readonly string[]; ownershipGroupId: string | null };
}

interface AssignmentRows {
  users: Map<string, AssignmentGraph["user"]>;
  groups: Map<string, AssignmentGraph["group"]>;
  projects: Map<string, AssignmentGraph["project"]>;
  previousLeadsByProject: Map<string, readonly string[]>;
}

async function lockExistingAssignmentRows(tx: Prisma.TransactionClient): Promise<void> {
  const [userIds, groupIds, projectIds] = await Promise.all([
    tx.user.findMany({ select: { id: true } }),
    tx.reportingGroup.findMany({ select: { id: true } }),
    tx.project.findMany({ select: { id: true } }),
  ]);
  const orderedUserIds = [...userIds].sort((left, right) => left.id.localeCompare(right.id));
  const orderedGroupIds = [...groupIds].sort((left, right) => left.id.localeCompare(right.id));
  const orderedProjectIds = [...projectIds].sort((left, right) => left.id.localeCompare(right.id));
  for (const { id } of orderedUserIds) {
    await lockUser(tx, id);
  }
  for (const { id } of orderedGroupIds) {
    await tx.$queryRaw(Prisma.sql`
      SELECT "id" FROM "ReportingGroup" WHERE "id" = ${id} FOR UPDATE
    `);
  }
  for (const { id } of orderedProjectIds) {
    await tx.$queryRaw(Prisma.sql`
      SELECT "id" FROM "Project" WHERE "id" = ${id} FOR NO KEY UPDATE
    `);
  }
}

function toProjectAssignment(project: {
  id: string;
  groupId: string | null;
  leads: readonly { leadId: string }[];
}): AssignmentGraph["project"] {
  return {
    id: project.id,
    leadIds: project.leads.map((lead) => lead.leadId),
    ownershipGroupId: project.groupId,
  };
}

async function readAssignmentRows(tx: Prisma.TransactionClient): Promise<AssignmentRows> {
  const [currentUsers, currentGroups, currentProjects] = await Promise.all([
    tx.user.findMany({
      select: { id: true, role: true, reportingGroupId: true },
    }),
    tx.reportingGroup.findMany({ select: { id: true, headUserId: true } }),
    tx.project.findMany({
      select: { id: true, groupId: true, leads: { select: { leadId: true } } },
    }),
  ]);
  const projects = new Map(
    currentProjects.map((project) => [project.id, toProjectAssignment(project)]),
  );
  return {
    users: new Map(currentUsers.map((user) => [user.id, user])),
    groups: new Map(currentGroups.map((group) => [group.id, group])),
    projects,
    previousLeadsByProject: new Map([...projects.values()].map(({ id, leadIds }) => [id, leadIds])),
  };
}

function applySnapshotAssignments(rows: AssignmentRows, snapshot: AdminSnapshot): void {
  for (const user of snapshot.users) {
    rows.users.set(user.id, {
      id: user.id,
      role: user.role,
      reportingGroupId: user.reportingGroupId ?? null,
    });
  }
  for (const group of snapshot.groups) {
    rows.groups.set(group.id, {
      id: group.id,
      headUserId: group.headUserId ?? null,
    });
  }
  for (const project of snapshot.projects) applyProject(rows, project);
}

function applyProject(rows: AssignmentRows, project: AdminSnapshot["projects"][number]): void {
  const current = rows.projects.get(project.id);
  // A legacy row cannot describe which of several existing assignments to keep.
  if ("leadId" in project && current !== undefined && current.leadIds.length > 1) {
    throw new AdminSnapshotConflictError(
      `Project ${project.id} currently has ${current.leadIds.length} leads; the snapshot format restores exactly one lead. Resolve the leads and retry.`,
    );
  }
  rows.projects.set(project.id, {
    id: project.id,
    leadIds: "leadIds" in project ? project.leadIds : [project.leadId],
    ownershipGroupId: current?.ownershipGroupId ?? null,
  });
}

function isEligibleHead(head: AssignmentGraph["user"] | undefined, groupId: string): boolean {
  return head?.role === "admin" || (head?.role === "head" && head.reportingGroupId === groupId);
}

function assertGroupHeads(rows: AssignmentRows): void {
  for (const group of rows.groups.values()) {
    if (group.headUserId && !isEligibleHead(rows.users.get(group.headUserId), group.id)) {
      throw new AdminSnapshotConflictError(
        `Snapshot group ${group.id} has an ineligible final head assignment.`,
      );
    }
  }
}

function isEligibleLead(
  lead: AssignmentGraph["user"] | undefined,
  groupId: string | null,
): boolean {
  return lead?.role === "lead" && (groupId === null || lead.reportingGroupId === groupId);
}

// Every lead edge of the final graph — the old activity-lead edges and the
// single project lead merged into ProjectLead — must point at a lead user of
// the project's owning group (an ungrouped project has no group constraint).
function assertProjectLeads(rows: AssignmentRows): void {
  for (const project of rows.projects.values()) {
    const valid = project.leadIds.every((id) =>
      isEligibleLead(rows.users.get(id), project.ownershipGroupId),
    );
    if (!valid)
      throw new AdminSnapshotConflictError(
        `Snapshot project ${project.id} has an invalid final lead ownership graph.`,
      );
  }
}

/** Locks and validates the final assignment graph before restore writes. */
export async function lockAndValidateSnapshotAssignmentGraph(
  tx: Prisma.TransactionClient,
  snapshot: AdminSnapshot,
): Promise<ReadonlyMap<string, readonly string[]>> {
  await lockExistingAssignmentRows(tx);
  const rows = await readAssignmentRows(tx);
  applySnapshotAssignments(rows, snapshot);
  assertGroupHeads(rows);
  assertProjectLeads(rows);
  return rows.previousLeadsByProject;
}
