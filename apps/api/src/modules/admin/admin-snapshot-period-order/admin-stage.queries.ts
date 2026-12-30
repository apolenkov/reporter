import type { Prisma, Project, User } from "@prisma/client";
import { type StageAssignment, stageAssignmentSchema } from "@weeklyreport/shared";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { isForeignKeyViolation } from "../../../lib/logger/prisma-foreign-key-violation.js";
import { isUniqueViolation } from "../../../lib/logger/prisma-unique-violation";
import {
  lockAllEditableReports,
  restoreWeeklyProjectStatuses,
} from "../../../lib/logger/project-assignment.js";
import { lockStatusGraph } from "../../../lib/saml-env-keys/status-graph-lock.js";
import {
  AdminGroupProductConflictError,
  AdminRecordChangedError,
  AdminStageAssignmentNotFoundError,
  AdminStageAssignmentReferenceNotFoundError,
  type StageAssignmentSaveInput,
} from "../admin-reopen-request-lifecycle/admin-shared.js";

const STAGE_ASSIGNMENT_RELATIONS = {
  stage: { select: { name: true } },
  user: { select: { name: true } },
} satisfies Prisma.StageAssignmentInclude;

// The only reference FKs a StageAssignment write can trip — a P2003 on one of
// these means the named user/stage/project does not exist. A P2003 with no
// matching constraint is an unrelated integrity failure and re-throws.
const STAGE_ASSIGNMENT_REFERENCE_SCOPES = [
  { index: "StageAssignment_userId_fkey", label: "user" },
  { index: "StageAssignment_stageId_fkey", label: "stage" },
  { index: "StageAssignment_projectId_fkey", label: "project" },
] as const;

function missingReference(label: (typeof STAGE_ASSIGNMENT_REFERENCE_SCOPES)[number]["label"]) {
  return new AdminStageAssignmentReferenceNotFoundError(`The referenced ${label} does not exist.`);
}

// Throws the typed NOT_FOUND when `error` is a missing-reference P2003 on a
// known StageAssignment FK; returns otherwise so the caller re-throws.
function throwIfMissingStageAssignmentReference(error: unknown): void {
  for (const { index, label } of STAGE_ASSIGNMENT_REFERENCE_SCOPES) {
    if (isForeignKeyViolation(error, { index })) throw missingReference(label);
  }
}

// Takes the write locks, then refuses a save made over another administrator's
// change. Choosing whoever already holds the slot overwrites nothing.
async function lockSeenSlot(tx: Prisma.TransactionClient, data: StageAssignmentSaveInput) {
  await lockStatusGraph(tx);
  await lockAllEditableReports(tx);
  if (data.expectedUserId === undefined) return;
  const current = await tx.stageAssignment.findUnique({
    where: { stageId_projectId: { stageId: data.stageId, projectId: data.projectId } },
    select: { userId: true },
  });
  const holder = current?.userId ?? null;
  if (holder !== data.expectedUserId && holder !== data.userId) throw new AdminRecordChangedError();
}

// Keep the picker's eligibility facts stable through the write. A stage lead
// need not own the project, but both must belong to the same known group.
async function lockAndValidateAssignment(
  tx: Prisma.TransactionClient,
  data: StageAssignmentSaveInput,
) {
  await lockSeenSlot(tx, data);
  const [user] = await tx.$queryRaw<Pick<User, "role" | "isActive" | "reportingGroupId">[]>`
    SELECT "role", "isActive", "reportingGroupId" FROM "User" WHERE "id" = ${data.userId} FOR SHARE
  `;
  if (!user) throw missingReference("user");
  const [project] = await tx.$queryRaw<Pick<Project, "groupId">[]>`
    SELECT "groupId" FROM "Project" WHERE "id" = ${data.projectId} FOR SHARE
  `;
  if (!project) throw missingReference("project");
  if (
    user.role !== "lead" ||
    !user.isActive ||
    project.groupId === null ||
    user.reportingGroupId !== project.groupId
  ) {
    throw new AdminGroupProductConflictError(
      "A stage must be assigned to an active lead in the project's reporting group.",
    );
  }
}

const stageSlot = ({ stageId, projectId }: StageAssignmentSaveInput) => ({
  stageId_projectId: { stageId, projectId },
});

function upsertSeenSlot(prisma: PrismaService, data: StageAssignmentSaveInput) {
  const { userId, stageId, projectId } = data;
  return prisma.$transaction(async (tx) => {
    await lockAndValidateAssignment(tx, data);
    return tx.stageAssignment.upsert({
      where: stageSlot(data),
      create: { userId, stageId, projectId },
      update: { userId: data.userId },
      include: STAGE_ASSIGNMENT_RELATIONS,
    });
  });
}

// The conflict aborted the first transaction — never write through its
// client again. Recovery relocks the graph and reports on a fresh client
// before the same compound-identity update.
async function updateAfterSlotConflict(prisma: PrismaService, data: StageAssignmentSaveInput) {
  try {
    return await prisma.$transaction(async (tx) => {
      await lockAndValidateAssignment(tx, data);
      return tx.stageAssignment.update({
        where: stageSlot(data),
        data: { userId: data.userId },
        include: STAGE_ASSIGNMENT_RELATIONS,
      });
    });
  } catch (retryError) {
    throwIfMissingStageAssignmentReference(retryError);
    throw retryError;
  }
}

// Reassign updates userId only. Prisma upsert on this compound key is not
// native ON CONFLICT, so concurrent first-assigns race P2002 and the loser
// applies the same update explicitly. StageAssignment writes change the live
// `current.projects` section projection, so the DML serializes on the status
// graph and every editable Report row — the locks carry-over shares.
async function upsertStageAssignmentRow(prisma: PrismaService, data: StageAssignmentSaveInput) {
  try {
    return await upsertSeenSlot(prisma, data);
  } catch (error) {
    throwIfMissingStageAssignmentReference(error);
    if (
      !isUniqueViolation(error, {
        index: "StageAssignment_stageId_projectId_key",
        columns: ["stageId", "projectId"],
      })
    ) {
      throw error;
    }
    return updateAfterSlotConflict(prisma, data);
  }
}

export async function saveStageAssignment(
  prisma: PrismaService,
  data: StageAssignmentSaveInput,
): Promise<StageAssignment> {
  const row = await upsertStageAssignmentRow(prisma, data);

  return stageAssignmentSchema.parse({
    id: row.id,
    userId: row.userId,
    stageId: row.stageId,
    projectId: row.projectId,
    stageName: row.stage.name,
    userName: row.user.name,
  });
}

export async function deleteStageAssignment(
  prisma: PrismaService,
  id: string,
  expectedUserId?: string,
): Promise<void> {
  try {
    await prisma.$transaction(async (tx) => {
      await lockStatusGraph(tx);
      const editable = await lockAllEditableReports(tx);
      if (expectedUserId !== undefined) {
        const current = await tx.stageAssignment.findUnique({
          where: { id },
          select: { userId: true },
        });
        if (current?.userId !== expectedUserId) throw new AdminRecordChangedError();
      }
      const removed = await tx.stageAssignment.delete({ where: { id } });
      if (editable.length > 0) await restoreWeeklyProjectStatuses(tx, removed.projectId, editable);
    });
  } catch (error: unknown) {
    // Only a missing row (P2025) becomes a typed NOT_FOUND; any other failure
    // propagates unchanged.
    const prismaError = error as { code?: string } | null;
    if (prismaError?.code === "P2025") {
      throw new AdminStageAssignmentNotFoundError(`Stage assignment ${id} was not found.`);
    }
    throw error;
  }
}

export async function listStageAssignments(
  prisma: PrismaService,
  projectId: string,
): Promise<StageAssignment[]> {
  const rows = await prisma.stageAssignment.findMany({
    where: { projectId },
    include: STAGE_ASSIGNMENT_RELATIONS,
    orderBy: { createdAt: "asc" },
  });

  return rows.map((row) =>
    stageAssignmentSchema.parse({
      id: row.id,
      userId: row.userId,
      stageId: row.stageId,
      projectId: row.projectId,
      stageName: row.stage.name,
      userName: row.user.name,
    }),
  );
}

// Full catalogue including stages that have no assignment row yet.
export async function listStages(
  prisma: PrismaService,
): Promise<{ id: string; name: string; sortOrder: number }[]> {
  return prisma.stage.findMany({
    orderBy: { sortOrder: "asc" },
    select: { id: true, name: true, sortOrder: true },
  });
}

// Grouped counts feed the products-tab header without loading every row.
export async function listStageAssignmentCounts(
  prisma: PrismaService,
): Promise<{ projectId: string; count: number }[]> {
  const rows = await prisma.stageAssignment.groupBy({
    by: ["projectId"],
    _count: { _all: true },
  });
  return rows.map((row) => ({
    projectId: row.projectId,
    count: row._count._all,
  }));
}
