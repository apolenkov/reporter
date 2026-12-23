import { isDeepStrictEqual } from "node:util";

import { Prisma } from "@prisma/client";
import { type AdminSnapshot, reminderQueuePayloadSchema } from "@weeklyreport/shared";

import { AdminSnapshotConflictError } from "../admin-errors.js";

type SnapshotExecution = AdminSnapshot["reminderExecutions"][number];
type StoredExecutionRow = Prisma.ReminderExecutionGetPayload<Record<string, never>>;
type StoredExecutionStatus = "pending" | "sending" | "sent" | "failed";

const executionStatusToStored: Record<SnapshotExecution["status"], StoredExecutionStatus> = {
  queued: "pending",
  sending: "sending",
  sent: "sent",
  failed: "failed",
};

const isTerminal = (status: StoredExecutionStatus): boolean =>
  status === "sent" || status === "failed";

const allowedTransitions: Readonly<
  Record<StoredExecutionStatus, ReadonlySet<StoredExecutionStatus>>
> = {
  pending: new Set(["pending", "sending", "sent", "failed"]),
  sending: new Set(["sending", "sent", "failed"]),
  sent: new Set(["sent"]),
  failed: new Set(["failed"]),
};

interface LiveLifecycle {
  readonly status: StoredExecutionStatus;
  readonly sentAt: Date | null;
  readonly error: string | null;
  readonly updatedAt: Date;
}

interface LifecycleComparison {
  readonly executionId: string;
  readonly existingStatus: StoredExecutionStatus;
  readonly snapshotStatus: StoredExecutionStatus;
  readonly sameOutcome: boolean;
}

function assertSameTimestampLifecycle({
  executionId,
  existingStatus,
  snapshotStatus,
  sameOutcome,
}: LifecycleComparison): void {
  if (snapshotStatus === existingStatus && sameOutcome) return;
  throw new AdminSnapshotConflictError(
    `Reminder execution ${executionId} has divergent lifecycle data at the same timestamp.`,
  );
}

function assertForwardTransition({
  executionId,
  existingStatus,
  snapshotStatus,
  sameOutcome,
}: LifecycleComparison): void {
  if (isTerminal(existingStatus) && !sameOutcome) {
    throw new AdminSnapshotConflictError(
      `Reminder execution ${executionId} has conflicting terminal outcome data.`,
    );
  }
  if (allowedTransitions[existingStatus].has(snapshotStatus)) return;
  const conflict =
    isTerminal(existingStatus) && isTerminal(snapshotStatus)
      ? "conflicting terminal states"
      : `forbidden ${existingStatus} to ${snapshotStatus} recovery transition`;
  throw new AdminSnapshotConflictError(`Reminder execution ${executionId} has ${conflict}.`);
}

function hasSameOutcome(existing: LiveLifecycle, snapshot: SnapshotExecution): boolean {
  const sameSentAt =
    snapshot.sentAt?.getTime() === existing.sentAt?.getTime() &&
    (snapshot.sentAt !== null) === (existing.sentAt !== null);
  return sameSentAt && snapshot.errorMessage === existing.error;
}

function snapshotLifecycleWins(existing: LiveLifecycle, snapshot: SnapshotExecution): boolean {
  const lifecycle: LifecycleComparison = {
    executionId: snapshot.id,
    existingStatus: existing.status,
    snapshotStatus: executionStatusToStored[snapshot.status],
    sameOutcome: hasSameOutcome(existing, snapshot),
  };
  const timestampDelta = snapshot.updatedAt.getTime() - existing.updatedAt.getTime();
  if (timestampDelta < 0) return false;
  if (timestampDelta === 0) {
    assertSameTimestampLifecycle(lifecycle);
    return false;
  }
  assertForwardTransition(lifecycle);
  return true;
}

function assertExecutionIdentity(
  existing: {
    readonly id: string;
    readonly ruleId: string;
    readonly recipientEmail: string;
    readonly dedupeKey: string;
    readonly queuePayload: Prisma.JsonValue;
    readonly createdAt: Date;
  },
  snapshot: SnapshotExecution,
): void {
  const parsedPayload = reminderQueuePayloadSchema.safeParse(existing.queuePayload);
  const conflict =
    existing.ruleId !== snapshot.ruleId ||
    existing.recipientEmail !== snapshot.recipientEmail ||
    existing.dedupeKey !== snapshot.dedupeKey ||
    existing.createdAt.getTime() !== snapshot.createdAt.getTime() ||
    !parsedPayload.success ||
    !isDeepStrictEqual(parsedPayload.data, snapshot.queuePayload);
  if (conflict) {
    throw new AdminSnapshotConflictError(
      `Reminder execution ${snapshot.id} conflicts with live identity or payload.`,
    );
  }
}

function assertDedupeOwnership(
  owner: { readonly id: string } | undefined,
  snapshot: SnapshotExecution,
): void {
  if (owner && owner.id !== snapshot.id) {
    throw new AdminSnapshotConflictError(
      `Reminder execution ${snapshot.id} conflicts with an existing dedupe identity.`,
    );
  }
}

async function lockExecutions(
  tx: Prisma.TransactionClient,
  executions: AdminSnapshot["reminderExecutions"],
): Promise<void> {
  const ids = executions
    .map((execution) => execution.id)
    .sort((left, right) => left.localeCompare(right));
  const dedupeKeys = executions
    .map((execution) => execution.dedupeKey)
    .sort((left, right) => left.localeCompare(right));
  await tx.$queryRaw(
    Prisma.sql`
      SELECT "id"
      FROM "ReminderExecution"
      WHERE "id" IN (${Prisma.join(ids)})
         OR "dedupeKey" IN (${Prisma.join(dedupeKeys)})
      ORDER BY "id"
      FOR UPDATE
    `,
  );
}

type StoredExecutionData = Pick<
  StoredExecutionRow,
  | "ruleId"
  | "recipientEmail"
  | "dedupeKey"
  | "status"
  | "sentAt"
  | "error"
  | "createdAt"
  | "updatedAt"
> & { queuePayload: Prisma.InputJsonValue };

function toStoredExecution(execution: SnapshotExecution): StoredExecutionData {
  return {
    ruleId: execution.ruleId,
    recipientEmail: execution.recipientEmail,
    dedupeKey: execution.dedupeKey,
    status: executionStatusToStored[execution.status],
    sentAt: execution.sentAt,
    error: execution.errorMessage,
    queuePayload: execution.queuePayload,
    createdAt: execution.createdAt,
    updatedAt: execution.updatedAt,
  };
}

// Compare-and-set on the state read above, so a concurrent delivery is never overwritten.
async function advanceExecutionLifecycle(
  tx: Prisma.TransactionClient,
  existing: StoredExecutionRow,
  execution: SnapshotExecution,
): Promise<void> {
  const data = toStoredExecution(execution);
  const update = await tx.reminderExecution.updateMany({
    where: {
      id: execution.id,
      status: existing.status,
      updatedAt: existing.updatedAt,
    },
    data: {
      status: data.status,
      sentAt: data.sentAt,
      error: data.error,
      updatedAt: data.updatedAt,
    },
  });
  if (update.count !== 1) {
    throw new AdminSnapshotConflictError(
      `Reminder execution ${execution.id} changed during recovery.`,
    );
  }
}

async function applyReminderExecution(
  tx: Prisma.TransactionClient,
  execution: SnapshotExecution,
  existing: StoredExecutionRow | undefined,
): Promise<void> {
  if (!existing) {
    await tx.reminderExecution.create({
      data: { id: execution.id, ...toStoredExecution(execution) },
    });
    return;
  }
  assertExecutionIdentity(existing, execution);
  if (!snapshotLifecycleWins(existing, execution)) return;
  await advanceExecutionLifecycle(tx, existing, execution);
}

/** Restores exact execution identity while advancing lifecycle monotonically. */
export async function upsertReminderExecutions(
  tx: Prisma.TransactionClient,
  reminderExecutions: AdminSnapshot["reminderExecutions"],
): Promise<void> {
  if (reminderExecutions.length === 0) return;
  await lockExecutions(tx, reminderExecutions);
  const existingRows = await tx.reminderExecution.findMany({
    where: {
      OR: [
        { id: { in: reminderExecutions.map((execution) => execution.id) } },
        {
          dedupeKey: {
            in: reminderExecutions.map((execution) => execution.dedupeKey),
          },
        },
      ],
    },
  });
  const existingById = new Map(existingRows.map((row) => [row.id, row]));
  const existingByDedupe = new Map(existingRows.map((row) => [row.dedupeKey, row]));

  for (const execution of reminderExecutions) {
    assertDedupeOwnership(existingByDedupe.get(execution.dedupeKey), execution);
    await applyReminderExecution(tx, execution, existingById.get(execution.id));
  }
}
