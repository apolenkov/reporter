import type { Prisma } from "@prisma/client";
import {
  nextUpdatedAt,
  type ReportingGroup,
  type ReportingGroupSaveInput,
  reportingGroupSchema,
} from "@weeklyreport/shared";

import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { lockAndAssertGroupHead } from "../../lib/saml-env-keys/user-activity-assignment.js";
import {
  AdminLastActiveGroupError,
  AdminRecordChangedError,
  AdminReportingGroupNotFoundError,
} from "./admin-reopen-request-lifecycle/admin-shared.js";

// Both catalog archiving paths lock the active set in stable order. Re-read
// after the lock wait so a competing commit cannot leave a stale count.
async function assertNotLastActiveGroup(
  tx: Prisma.TransactionClient,
  groupId: string,
): Promise<void> {
  await tx.$queryRaw`
    SELECT "id" FROM "ReportingGroup"
    WHERE "archived" = false ORDER BY "id" FOR UPDATE
  `;
  const activeGroups = await tx.reportingGroup.findMany({
    where: { archived: false },
    select: { id: true },
    orderBy: { id: "asc" },
  });
  if (activeGroups.length === 1 && activeGroups[0]?.id === groupId) {
    throw new AdminLastActiveGroupError(
      "The last active reporting group cannot be archived. Create or restore another group first.",
    );
  }
}

// A conditional archive matched no row: tell a vanished group from a newer save.
async function rejectStaleGroupArchive(
  tx: Prisma.TransactionClient,
  groupId: string,
): Promise<never> {
  const exists = await tx.reportingGroup.findUnique({
    where: { id: groupId },
    select: { id: true },
  });
  if (!exists) {
    throw new AdminReportingGroupNotFoundError(`Reporting group ${groupId} was not found.`);
  }
  throw new AdminRecordChangedError();
}

async function writeReportingGroup(tx: Prisma.TransactionClient, group: ReportingGroupSaveInput) {
  const fields = {
    name: group.name,
    description: group.description ?? null,
    archived: group.archived,
    headUserId: group.headUserId ?? null,
  };
  if (group.expectedUpdatedAt) {
    // One conditional UPDATE: a concurrent save that advanced updatedAt
    // matches zero rows and rolls back instead of overwriting it.
    const { count } = await tx.reportingGroup.updateMany({
      where: { id: group.id, updatedAt: group.expectedUpdatedAt },
      data: { ...fields, updatedAt: nextUpdatedAt(group.expectedUpdatedAt) },
    });
    if (count === 0) throw new AdminRecordChangedError();
    return tx.reportingGroup.findUniqueOrThrow({ where: { id: group.id } });
  }
  return tx.reportingGroup.upsert({
    where: { id: group.id },
    create: { id: group.id, ...fields },
    update: fields,
  });
}

export async function saveReportingGroup(
  prisma: PrismaService,
  group: ReportingGroupSaveInput,
): Promise<ReportingGroup> {
  const row = await prisma.$transaction(
    async (tx) => {
      await lockAndAssertGroupHead(tx, group.headUserId, group.id);
      if (group.archived) await assertNotLastActiveGroup(tx, group.id);
      return writeReportingGroup(tx, group);
    },
    { isolationLevel: "ReadCommitted" },
  );

  return reportingGroupSchema.parse(row);
}

async function writeGroupArchive(
  tx: Prisma.TransactionClient,
  groupId: string,
  expectedUpdatedAt: Date | undefined,
) {
  if (expectedUpdatedAt) {
    const { count } = await tx.reportingGroup.updateMany({
      where: { id: groupId, updatedAt: expectedUpdatedAt },
      data: { archived: true, updatedAt: nextUpdatedAt(expectedUpdatedAt) },
    });
    if (count === 0) await rejectStaleGroupArchive(tx, groupId);
    return tx.reportingGroup.findUniqueOrThrow({ where: { id: groupId } });
  }
  return tx.reportingGroup.update({
    where: { id: groupId },
    data: { archived: true },
  });
}

export async function archiveReportingGroup(
  prisma: PrismaService,
  groupId: string,
  expectedUpdatedAt?: Date,
): Promise<ReportingGroup> {
  // Only a missing row (P2025 or an absent conditional target) becomes a typed
  // NOT_FOUND; the schema parse stays outside the catch so a corrupt row never
  // masquerades as missing.
  const row = await prisma
    .$transaction(
      async (tx) => {
        await assertNotLastActiveGroup(tx, groupId);
        return writeGroupArchive(tx, groupId, expectedUpdatedAt);
      },
      { isolationLevel: "ReadCommitted" },
    )
    .catch((error: unknown) => {
      const prismaError = error as { code?: string } | null;
      if (prismaError?.code === "P2025") {
        throw new AdminReportingGroupNotFoundError(`Reporting group ${groupId} was not found.`);
      }
      throw error;
    });

  return reportingGroupSchema.parse(row);
}
