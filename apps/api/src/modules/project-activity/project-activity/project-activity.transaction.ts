import { Prisma } from "@prisma/client";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import {
  ProjectActivityConflictError,
  ProjectActivityDomainError,
  ProjectActivityNotFoundError,
} from "../project-activity.errors.js";

const MAX_SERIALIZABLE_ATTEMPTS = 3;

function isObject(value: unknown): value is Record<PropertyKey, unknown> {
  return typeof value === "object" && value !== null;
}

function isWriteConflict(value: unknown): boolean {
  return (
    isObject(value) &&
    value.name === "DriverAdapterError" &&
    isObject(value.cause) &&
    value.cause.kind === "TransactionWriteConflict"
  );
}

function isSerializationConflict(error: unknown): boolean {
  if (!isObject(error)) return false;
  if (error.code === "P2034") return true;
  // A lock taken through a raw query reports the same conflict as a raw-query
  // failure that wraps the adapter error.
  return (
    isWriteConflict(error) ||
    (isObject(error.meta) && isWriteConflict(error.meta.driverAdapterError))
  );
}

// After a conflict retry, a domain or not-found error comes from the concurrent
// change rather than from the caller's input, so it surfaces as a conflict.
function rethrowAsConflictIfConcurrent(error: unknown, retryingAfterConflict: boolean): never {
  const concurrentChange =
    isSerializationConflict(error) ||
    (retryingAfterConflict &&
      (error instanceof ProjectActivityDomainError ||
        error instanceof ProjectActivityNotFoundError));
  if (!concurrentChange) throw error;
  throw new ProjectActivityConflictError(
    "The project activity changed concurrently. Reload and retry.",
    { cause: error },
  );
}

export async function runProjectActivityTransaction<T>(
  prisma: PrismaService,
  operation: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const runAttempt = async (attempt: number, retryingAfterConflict: boolean): Promise<T> => {
    try {
      return await prisma.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (isSerializationConflict(error) && attempt < MAX_SERIALIZABLE_ATTEMPTS) {
        return runAttempt(attempt + 1, true);
      }
      return rethrowAsConflictIfConcurrent(error, retryingAfterConflict);
    }
  };

  return runAttempt(1, false);
}
