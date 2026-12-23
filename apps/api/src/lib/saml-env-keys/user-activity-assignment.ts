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

async function assertActivitiesAllowAssignment(
  tx: Prisma.TransactionClient,
  input: UserAssignment,
): Promise<void> {
  const edges = await tx.projectActivityLead.findMany({
    where: { leadId: input.userId },
    select: { activityId: true, activity: { select: { groupId: true } } },
    orderBy: { activityId: "asc" },
  });
  const incompatibleActivity = edges.find(
    (edge) => input.role !== "lead" || edge.activity.groupId !== input.reportingGroupId,
  );
  if (incompatibleActivity) {
    throw new AdminUserActivityAssignmentConflictError(
      `User ${input.userId} has activity assignment ${incompatibleActivity.activityId}; detach it before changing role or reporting group.`,
    );
  }
}

async function assertProjectsAllowAssignment(
  tx: Prisma.TransactionClient,
  input: UserAssignment,
): Promise<void> {
  const projects = await tx.project.findMany({
    where: { leadId: input.userId },
    select: { id: true, groupProducts: { select: { groupId: true } } },
    orderBy: { id: "asc" },
  });
  const incompatibleProject = projects.find(
    (project) =>
      input.role !== "lead" ||
      project.groupProducts.some(({ groupId }) => groupId !== input.reportingGroupId),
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

  await assertActivitiesAllowAssignment(tx, input);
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

/** Locks the current and desired project leads in one stable order. */
async function lockProjectOwnershipUsers(
  tx: Prisma.TransactionClient,
  projectId: string,
  desiredLeadId: string,
): Promise<{ leadId: string } | null> {
  const before = await tx.project.findUnique({
    where: { id: projectId },
    select: { leadId: true },
  });
  const userIds = [
    ...new Set([before?.leadId, desiredLeadId].filter((id): id is string => id !== undefined)),
  ].sort(compareCodeUnits);
  for (const userId of userIds) await lockUser(tx, userId);
  return before;
}

interface ProjectOwnershipRequest {
  readonly projectId: string;
  readonly desiredLeadId: string;
  readonly expectedGroupId?: string;
  readonly requireDesiredLeadCurrent?: boolean;
}

interface LockedProject {
  leadId: string;
  lead: { role: string; reportingGroupId: string | null };
}

interface ProductOwnership {
  id: string;
  productId: string;
  groupId: string;
  createdAt: Date;
}

interface ProjectOwnershipGraph {
  project: LockedProject | null;
  ownership: ProductOwnership | null;
}

async function lockAndReadProject(
  tx: Prisma.TransactionClient,
  { projectId, desiredLeadId }: ProjectOwnershipRequest,
): Promise<LockedProject | null> {
  const before = await lockProjectOwnershipUsers(tx, projectId, desiredLeadId);
  const project = await tx.project.findUnique({
    where: { id: projectId },
    select: {
      leadId: true,
      lead: { select: { role: true, reportingGroupId: true } },
    },
  });
  if (project && before && project.leadId !== before.leadId) {
    throw new AdminGroupProductConflictError(
      `Project ${projectId} changed ownership concurrently. Refresh and retry.`,
    );
  }
  return project;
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

function assertLeadsMatchOwnership(
  projectId: string,
  desiredLeadGroupId: string | null,
  { project, ownership }: ProjectOwnershipGraph,
): void {
  if (
    ownership &&
    project &&
    (project.lead.role !== "lead" ||
      project.lead.reportingGroupId !== ownership.groupId ||
      desiredLeadGroupId !== ownership.groupId)
  ) {
    throw new AdminGroupProductConflictError(
      `Project ${projectId} lead and product group ownership do not match.`,
    );
  }
}

/**
 * Locks the users participating in a project ownership write in one stable
 * order, then reads the project and its ownership edge again. Every project
 * and GroupProduct writer uses this boundary before mutating either row.
 */
export async function lockAndValidateProjectOwnership(
  tx: Prisma.TransactionClient,
  input: ProjectOwnershipRequest,
): Promise<ProjectOwnershipGraph> {
  const project = await lockAndReadProject(tx, input);
  const ownerChanged = project?.leadId !== input.desiredLeadId;
  if (input.requireDesiredLeadCurrent && ownerChanged) {
    throw new AdminGroupProductConflictError(
      `Project ${input.projectId} changed ownership concurrently. Refresh and retry.`,
    );
  }
  const desiredLeadGroupId = await requireDesiredLeadGroupId(tx, input, ownerChanged);
  const ownership = await tx.groupProduct.findUnique({
    where: { productId: input.projectId },
    select: { id: true, productId: true, groupId: true, createdAt: true },
  });
  assertLeadsMatchOwnership(input.projectId, desiredLeadGroupId, { project, ownership });
  if (input.expectedGroupId && !ownership && desiredLeadGroupId !== input.expectedGroupId) {
    throw new AdminGroupProductConflictError(
      `Project ${input.projectId} is owned by another reporting group.`,
    );
  }
  return { project, ownership };
}
