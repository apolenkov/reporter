import type { Prisma } from "@prisma/client";
import {
  type AdminProjectSaveInput,
  type AdminReportPeriod,
  type AdminUserInput,
  composeName,
  nextUpdatedAt,
  normalizeEmail,
} from "@weeklyreport/shared";

import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { isUniqueViolation } from "../../lib/logger/prisma-unique-violation";
import { reconcileProjectAssignment } from "../../lib/logger/project-assignment.js";
import {
  lockUser,
  lockUserAndAssertActivityAssignments,
} from "../../lib/saml-env-keys/user-activity-assignment.js";
import {
  AdminLastAdminError,
  AdminProjectNotFoundError,
  AdminRecordChangedError,
  AdminUserConflictError,
  AdminUserNotFoundError,
  AdminUserPublishedHistoryError,
  AdminUserReportingGroupRequiredError,
} from "./admin-reopen-request-lifecycle/admin-shared.js";
import { buildPeriodRowData } from "./admin-snapshot/period-row-data.js";

// Locks every active administrator, so two concurrent demotions serialize, and
// rejects the write when the target is the only one left.
async function assertNotLastActiveAdmin(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<void> {
  const admins = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "User" WHERE "role" = 'admin' AND "isActive" = true ORDER BY "id" FOR UPDATE
  `;
  if (admins.length === 1 && admins[0]?.id === userId) {
    throw new AdminLastAdminError(
      "This is the last active administrator. Make another user an active administrator first.",
    );
  }
}

// A conditional write matched no row: tell a vanished user from a newer save.
async function rejectStaleUserWrite(
  client: Pick<Prisma.TransactionClient, "user">,
  userId: string,
): Promise<never> {
  const exists = await client.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!exists) throw new AdminUserNotFoundError(`User ${userId} was not found.`);
  throw new AdminRecordChangedError();
}

// Single-entity writes only — never touch rows absent from the payload
// (closes concurrent-insert data loss from admin-recovery reconcile).

// Viewers carry no group. Any other role must name one explicitly: a lead or
// head with no group is an incomplete admin write, not a reason to adopt the
// default group silently.
function resolveReportingGroupId(user: AdminUserInput): string | null {
  if (user.role === "viewer") return null;
  if (user.reportingGroupId === null || user.reportingGroupId === undefined) {
    throw new AdminUserReportingGroupRequiredError(
      "A reporting group is required for lead, head, and admin users.",
    );
  }
  return user.reportingGroupId;
}

// The stored columns of a user, shared by the conditional update and the upsert.
interface UserRowFields extends Pick<
  AdminUserInput,
  "lastName" | "firstName" | "middleName" | "position" | "role"
> {
  email: string;
  name: string;
  reportingGroupId: string | null;
}

function buildUserFields(user: AdminUserInput, reportingGroupId: string | null): UserRowFields {
  // The denormalized display name is recomputed from the structured parts
  // server-side so the `name === composeName(parts)` invariant holds for every
  // admin client / imported row, not just the web form mapper.
  const name = composeName({
    lastName: user.lastName,
    firstName: user.firstName,
    middleName: user.middleName,
  });
  // Live email identity is case-insensitive (the snapshot comparator and the
  // lower(email) unique index agree): writes persist the canonical form.
  // samlId stays the verbatim external identity — never case-folded.
  const email = normalizeEmail(user.email);
  return {
    email,
    name,
    lastName: user.lastName,
    firstName: user.firstName,
    middleName: user.middleName,
    position: user.position,
    role: user.role,
    reportingGroupId,
  };
}

async function writeUserRow(
  tx: Prisma.TransactionClient,
  user: AdminUserInput,
  fields: UserRowFields,
): Promise<void> {
  if (user.expectedUpdatedAt) {
    // One conditional UPDATE: a concurrent save that advanced updatedAt
    // matches zero rows and rolls back instead of overwriting it.
    const { count } = await tx.user.updateMany({
      where: { id: user.id, updatedAt: user.expectedUpdatedAt },
      data: { ...fields, updatedAt: nextUpdatedAt(user.expectedUpdatedAt) },
    });
    if (count === 0) throw new AdminRecordChangedError();
    return;
  }
  await tx.user.upsert({
    where: { id: user.id },
    create: {
      id: user.id,
      ...fields,
      samlId: user.email,
    },
    update: fields,
  });
}

export async function upsertUser(prisma: PrismaService, user: AdminUserInput): Promise<void> {
  const reportingGroupId = resolveReportingGroupId(user);
  const fields = buildUserFields(user, reportingGroupId);
  try {
    await prisma.$transaction(async (tx) => {
      // Admin set first, then the user row: deactivate/delete take the same
      // order, so concurrent demotions cannot deadlock.
      if (user.role !== "admin") await assertNotLastActiveAdmin(tx, user.id);
      await lockUserAndAssertActivityAssignments(tx, {
        userId: user.id,
        role: user.role,
        reportingGroupId,
      });
      await writeUserRow(tx, user, fields);
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    throw new AdminUserConflictError("A user with this email or SAML identity already exists.");
  }
}

async function assertNoPublishedHistory(prisma: PrismaService, userId: string): Promise<void> {
  const publishedReport = await prisma.report.findFirst({
    where: { publishedById: userId },
    select: { id: true },
  });
  if (publishedReport) {
    throw new AdminUserPublishedHistoryError(
      `User is retained by published report ${publishedReport.id}; deactivate the user instead.`,
    );
  }
}

async function assertNoReferences(prisma: Prisma.TransactionClient, userId: string): Promise<void> {
  if ((await prisma.stageAssignment.count({ where: { userId } })) > 0) {
    throw new AdminUserConflictError("Reassign this user's stages before deleting the user.");
  }
  if ((await prisma.projectLead.count({ where: { leadId: userId } })) > 0) {
    throw new AdminUserConflictError(
      "This user leads a report object. Reassign it or deactivate the user.",
    );
  }
  if ((await prisma.reportSection.count({ where: { authorId: userId } })) > 0) {
    throw new AdminUserConflictError(
      "User is referenced by report sections or projects; deactivate the user instead.",
    );
  }
}

// Close the check/delete race: a publication may have committed after the
// first lookup while the restrictive FK rejected this delete.
async function rejectRacedUserDelete(prisma: PrismaService, userId: string): Promise<never> {
  await assertNoPublishedHistory(prisma, userId);
  await assertNoReferences(prisma, userId);
  throw new AdminUserConflictError(
    "User is referenced by existing records; deactivate the user instead.",
  );
}

export async function removeUser(prisma: PrismaService, userId: string): Promise<void> {
  await assertNoPublishedHistory(prisma, userId);
  try {
    // deleteMany makes removal idempotent: an already-absent id is a no-op
    // rather than a P2025 failure.
    await prisma.$transaction(async (tx) => {
      await assertNotLastActiveAdmin(tx, userId);
      // Assignment writers take this lock too. The legacy activity edge would
      // otherwise cascade away if a new assignment won the check/delete race.
      await lockUser(tx, userId);
      await assertNoReferences(tx, userId);
      await tx.user.deleteMany({ where: { id: userId } });
    });
  } catch (error: unknown) {
    if ((error as { code?: string } | null)?.code !== "P2003") throw error;
    await rejectRacedUserDelete(prisma, userId);
  }
}

// Only a missing row (P2025) becomes a typed NOT_FOUND; any other failure
// propagates unchanged.
function rethrowMissingUser(error: unknown, userId: string): never {
  const prismaError = error as { code?: string } | null;
  if (prismaError?.code === "P2025") {
    throw new AdminUserNotFoundError(`User ${userId} was not found.`);
  }
  throw error;
}

// Session revocation is the caller's job.
export async function deactivateUser(
  prisma: PrismaService,
  userId: string,
  expectedUpdatedAt?: Date,
): Promise<void> {
  try {
    await prisma.$transaction(async (tx) => {
      await assertNotLastActiveAdmin(tx, userId);
      if (expectedUpdatedAt) {
        const { count } = await tx.user.updateMany({
          where: { id: userId, updatedAt: expectedUpdatedAt },
          data: { isActive: false, updatedAt: nextUpdatedAt(expectedUpdatedAt) },
        });
        if (count === 0) await rejectStaleUserWrite(tx, userId);
        return;
      }
      await tx.user.update({
        where: { id: userId },
        data: { isActive: false },
      });
    });
  } catch (error: unknown) {
    rethrowMissingUser(error, userId);
  }
}

// One conditional UPDATE, so a concurrent save is never overwritten.
async function activateUnchangedUser(
  prisma: PrismaService,
  userId: string,
  expectedUpdatedAt: Date,
): Promise<void> {
  const { count } = await prisma.user.updateMany({
    where: { id: userId, updatedAt: expectedUpdatedAt },
    data: { isActive: true, updatedAt: nextUpdatedAt(expectedUpdatedAt) },
  });
  if (count === 0) await rejectStaleUserWrite(prisma, userId);
}

// Session restoration is the caller's job.
export async function activateUser(
  prisma: PrismaService,
  userId: string,
  expectedUpdatedAt?: Date,
): Promise<void> {
  try {
    if (expectedUpdatedAt) {
      await activateUnchangedUser(prisma, userId, expectedUpdatedAt);
      return;
    }
    await prisma.user.update({
      where: { id: userId },
      data: { isActive: true },
    });
  } catch (error: unknown) {
    rethrowMissingUser(error, userId);
  }
}

export async function upsertProject(
  prisma: PrismaService,
  project: AdminProjectSaveInput,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const applied = await reconcileProjectAssignment(tx, project);
    if (!applied) throw new AdminRecordChangedError();
  });
}

// One conditional UPDATE: zero matched rows is a vanished project or a newer save.
async function archiveUnchangedProject(
  prisma: PrismaService,
  projectId: string,
  expectedUpdatedAt: Date,
): Promise<void> {
  const { count } = await prisma.project.updateMany({
    where: { id: projectId, updatedAt: expectedUpdatedAt },
    data: { archived: true, updatedAt: nextUpdatedAt(expectedUpdatedAt) },
  });
  if (count > 0) return;
  const exists = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true },
  });
  if (!exists) throw new AdminProjectNotFoundError(`Project ${projectId} was not found.`);
  throw new AdminRecordChangedError();
}

export async function removeProject(
  prisma: PrismaService,
  projectId: string,
  expectedUpdatedAt?: Date,
): Promise<void> {
  // Archive rather than delete: a project carries historical report content.
  if (expectedUpdatedAt) {
    await archiveUnchangedProject(prisma, projectId, expectedUpdatedAt);
    return;
  }
  // Only a missing row (P2025) becomes a typed NOT_FOUND; any other failure
  // propagates unchanged.
  try {
    await prisma.project.update({
      where: { id: projectId },
      data: { archived: true },
    });
  } catch (error: unknown) {
    const prismaError = error as { code?: string } | null;
    if (prismaError?.code === "P2025") {
      throw new AdminProjectNotFoundError(`Project ${projectId} was not found.`);
    }
    throw error;
  }
}

// Returns created so the post-commit applicator can run.
export async function writePeriodRow(
  client: Prisma.TransactionClient,
  period: AdminReportPeriod,
): Promise<{ created: boolean }> {
  const existing = await client.report.findUnique({
    where: { id: period.id },
    select: { id: true },
  });
  const data = buildPeriodRowData(period);
  if (existing) {
    await client.report.update({ where: { id: period.id }, data });
    return { created: false };
  }
  await client.report.create({ data: { id: period.id, ...data } });
  return { created: true };
}
