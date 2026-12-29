import type { Prisma } from "@prisma/client";

function compareCodeUnits(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

// Product already belongs to a different reporting group → CONFLICT; the
// message names the current owner so the admin can detach first.
export class AdminGroupProductConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdminGroupProductConflictError";
  }
}

// A lead's activity attachments are live ownership edges. Changing the user's
// role or reporting group underneath them would create an invalid assignment.
export class AdminUserActivityAssignmentConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdminUserActivityAssignmentConflictError";
  }
}

interface UserAssignment {
  readonly userId: string;
  readonly role: string;
  readonly reportingGroupId: string | null;
}

async function assertProjectsAllowAssignment(
  tx: Prisma.TransactionClient,
  input: UserAssignment,
): Promise<void> {
  const projects = await tx.project.findMany({
    where: { leads: { some: { leadId: input.userId } } },
    select: { id: true, groupId: true },
    orderBy: { id: "asc" },
  });
  const incompatibleProject = projects.find(
    (project) =>
      input.role !== "lead" ||
      (project.groupId !== null && project.groupId !== input.reportingGroupId),
  );
  if (incompatibleProject) {
    throw new AdminUserActivityAssignmentConflictError(
      `User ${input.userId} owns project ${incompatibleProject.id}; detach or move the project before changing role or reporting group.`,
    );
  }
}

async function assertHeadedGroupsAllowAssignment(
  tx: Prisma.TransactionClient,
  input: UserAssignment,
): Promise<void> {
  const headedGroups = await tx.reportingGroup.findMany({
    where: { headUserId: input.userId },
    select: { id: true },
    orderBy: { id: "asc" },
  });
  const incompatibleHeading = headedGroups.find(
    (group) =>
      input.role !== "admin" && (input.role !== "head" || group.id !== input.reportingGroupId),
  );
  if (incompatibleHeading) {
    throw new AdminUserActivityAssignmentConflictError(
      `User ${input.userId} heads reporting group ${incompatibleHeading.id}; reassign it before changing to an incompatible role or reporting group.`,
    );
  }
}

/**
 * Locks a user before inspecting activity edges and rejects an incompatible
 * role/group change. Project-activity attachment uses this same first lock,
 * so assignment writes cannot race an attachment into a cross-group edge.
 */
export async function lockUserAndAssertActivityAssignments(
  tx: Prisma.TransactionClient,
  input: UserAssignment,
): Promise<boolean> {
  const exists = await lockUser(tx, input.userId);
  if (!exists) return false;

  await assertProjectsAllowAssignment(tx, input);
  await assertHeadedGroupsAllowAssignment(tx, input);
  return true;
}

/**
 * Locks the user row without blocking a parent-first section provision.
 *
 * `ensureLeadSection` locks Report before inserting rows that reference User.
 * PostgreSQL's foreign-key check takes a KEY SHARE lock on that User row. A
 * FOR UPDATE lock here would therefore deadlock with the assignment path's
 * user-first ordering. NO KEY UPDATE still excludes concurrent writes that
 * could change the user's key, while remaining compatible with the FK check;
 * all callers re-read the identity and assignment graph before mutating it.
 */
export async function lockUser(tx: Prisma.TransactionClient, userId: string): Promise<boolean> {
  const users = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "User" WHERE "id" = ${userId} FOR NO KEY UPDATE
  `;
  return users.length > 0;
}

interface GroupHeading {
  readonly headUserId: string;
  readonly groupId: string;
}

function assertUserCanHeadGroup(
  user: { readonly role: string; readonly reportingGroupId: string | null } | null,
  { headUserId, groupId }: GroupHeading,
): void {
  if (user?.role !== "head" && user?.role !== "admin") {
    throw new AdminUserActivityAssignmentConflictError(
      `User ${headUserId} must have the head or admin role to head a reporting group.`,
    );
  }
  if (user.role === "head" && user.reportingGroupId !== groupId) {
    throw new AdminUserActivityAssignmentConflictError(
      `Head user ${headUserId} must belong to reporting group ${groupId}.`,
    );
  }
}

/** Group writes use the same user-first lock as user writes. */
export async function lockAndAssertGroupHead(
  tx: Prisma.TransactionClient,
  headUserId: string | null | undefined,
  groupId: string,
): Promise<void> {
  if (!headUserId) return;
  const exists = await lockUser(tx, headUserId);
  if (!exists) {
    throw new AdminUserActivityAssignmentConflictError(
      `Head user ${headUserId} was not found. Refresh and retry.`,
    );
  }
  const user = await tx.user.findUnique({
    where: { id: headUserId },
    select: { role: true, reportingGroupId: true },
  });
  assertUserCanHeadGroup(user, { headUserId, groupId });
}

interface ProjectOwnershipRequest {
  readonly projectId: string;
  readonly desiredLeadId: string;
}

async function readOwnership(tx: Prisma.TransactionClient, id: string) {
  const project = await tx.project.findUnique({
    where: { id },
    select: { groupId: true, leads: { select: { leadId: true } } },
  });
  if (!project) return null;
  if (project.leads.length > 1)
    throw new AdminGroupProductConflictError(
      `Project ${id} has multiple leads. Reassign them explicitly.`,
    );
  return { groupId: project.groupId, leadId: project.leads[0]?.leadId ?? null };
}

/** Only a new owner must be active; an inactive current owner may remain. */
async function requireDesiredLeadGroupId(
  tx: Prisma.TransactionClient,
  { projectId, desiredLeadId }: ProjectOwnershipRequest,
  ownerChanged: boolean,
): Promise<string | null> {
  const desiredLead = await tx.user.findUnique({
    where: { id: desiredLeadId },
    select: { role: true, reportingGroupId: true, isActive: true },
  });
  if (desiredLead?.role !== "lead" || (ownerChanged && !desiredLead.isActive)) {
    throw new AdminGroupProductConflictError(
      `Project ${projectId} must be owned by an active lead user.`,
    );
  }
  return desiredLead.reportingGroupId;
}

/** Lock both ends of a single-lead change, then check the current owner again. */
export async function lockAndValidateProjectOwnership(
  tx: Prisma.TransactionClient,
  input: ProjectOwnershipRequest,
): Promise<string | null> {
  const before = await readOwnership(tx, input.projectId);
  const ids = new Set([input.desiredLeadId]);
  if (before?.leadId) ids.add(before.leadId);
  for (const id of [...ids].sort(compareCodeUnits)) await lockUser(tx, id);
  const project = await readOwnership(tx, input.projectId);
  if (project?.leadId !== before?.leadId || project?.groupId !== before?.groupId) {
    throw new AdminGroupProductConflictError(
      `Project ${input.projectId} changed ownership concurrently. Refresh and retry.`,
    );
  }
  const desiredGroup = await requireDesiredLeadGroupId(
    tx,
    input,
    project?.leadId !== input.desiredLeadId,
  );
  if (project?.groupId != null && project.groupId !== desiredGroup) {
    throw new AdminGroupProductConflictError(
      `Project ${input.projectId} lead and product group ownership do not match.`,
    );
  }
  return project?.leadId ?? null;
}
