import type { Prisma } from "@prisma/client";
import { type AdminSnapshot, composeName, normalizeEmail } from "@weeklyreport/shared";

import { AdminLastAdminError } from "../admin-errors.js";

const countActiveAdmins = (tx: Prisma.TransactionClient): Promise<number> =>
  tx.user.count({ where: { role: "admin", isActive: true } });

type SnapshotUser = AdminSnapshot["users"][number];

type RestoredUserFields = Pick<
  SnapshotUser,
  "lastName" | "firstName" | "middleName" | "position" | "role" | "isActive"
> & { email: string; name: string; reportingGroupId: string | null };

function toRestoredUserFields(user: SnapshotUser): RestoredUserFields {
  const reportingGroupId = user.reportingGroupId ?? null;
  const name = composeName({
    lastName: user.lastName,
    firstName: user.firstName,
    middleName: user.middleName,
  });
  // Same canonicalization as the live admin write: restore persists the
  // case-insensitive email identity while samlId stays verbatim.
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
    isActive: user.isActive,
  };
}

async function writeRestoredUser(
  tx: Prisma.TransactionClient,
  user: SnapshotUser,
  isExisting: boolean,
): Promise<void> {
  const data = toRestoredUserFields(user);
  if (isExisting) {
    await tx.user.update({ where: { id: user.id }, data });
  } else {
    await tx.user.create({ data: { id: user.id, ...data, samlId: user.email } });
  }
}

export async function upsertUsers(
  tx: Prisma.TransactionClient,
  users: AdminSnapshot["users"],
): Promise<void> {
  const currentUserIds = new Set((await tx.user.findMany()).map((u) => u.id));
  const hadActiveAdmin = (await countActiveAdmins(tx)) > 0;

  for (const user of users) {
    await writeRestoredUser(tx, user, currentUserIds.has(user.id));
  }
  // A restore must not strip the last active administrator.
  if (hadActiveAdmin && (await countActiveAdmins(tx)) === 0) {
    throw new AdminLastAdminError("The snapshot would leave no active administrator.");
  }
}
