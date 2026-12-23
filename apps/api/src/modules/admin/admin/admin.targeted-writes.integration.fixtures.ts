import type { createTestPrisma } from "../../../test-utils/prisma-test-helper/prisma-test-helper";

const LOCK_WAIT_POLL_MS = 25;

const LOCK_WAIT_TIMEOUT_MS = 10_000;

// Stage-assignment writers queue on the same editable-Report row locks that
// section saves and carry-over hold. A blocked `FROM "Report" ... FOR UPDATE`
// on another session is the observable condition — bounded poll, never a
// fixed sleep as evidence.
export async function waitForReportLockWaiter(
  prisma: ReturnType<typeof createTestPrisma>,
): Promise<void> {
  const deadline = Date.now() + LOCK_WAIT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const waiting = await prisma.$queryRaw<{ pid: number }[]>`
      SELECT activity.pid
      FROM pg_stat_activity AS activity
      JOIN pg_locks AS lock
        ON lock.pid = activity.pid AND NOT lock.granted
      WHERE activity.datname = current_database()
        AND activity.pid <> pg_backend_pid()
        AND activity.query LIKE '%FROM "Report"%'
        AND activity.query LIKE '%FOR UPDATE%'`;
    if (waiting.length > 0) return;
    await new Promise((resolve) => setTimeout(resolve, LOCK_WAIT_POLL_MS));
  }
  throw new Error(
    `Timed out after ${String(LOCK_WAIT_TIMEOUT_MS)}ms waiting for the stage-assignment write to block on a Report lock`,
  );
}

interface LockSignals {
  readonly locked: PromiseWithResolvers<undefined>;
  readonly release: PromiseWithResolvers<undefined>;
}

function holdReportRowUntilReleased(
  prisma: ReturnType<typeof createTestPrisma>,
  reportId: string,
  { locked, release }: LockSignals,
): Promise<unknown> {
  return prisma.$transaction(
    async (tx) => {
      // Bound the FOR UPDATE at the PG level too — Prisma's callback deadline
      // cannot interrupt an in-flight lock wait, and the acquisition-failure
      // path below awaits this transaction before rethrowing.
      await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
      await tx.$queryRaw`
        SELECT "id" FROM "Report" WHERE "id" = ${reportId} FOR UPDATE
      `;
      locked.resolve(undefined);
      await release.promise;
    },
    // The waiter poll may run the full LOCK_WAIT_TIMEOUT_MS while held.
    { timeout: 15_000 },
  );
}

async function waitForLockAcquisition(
  locked: Promise<undefined>,
  holder: Promise<unknown>,
): Promise<void> {
  const acquisitionTimeout = Promise.withResolvers<never>();
  const timer = setTimeout(() => {
    acquisitionTimeout.reject(
      new Error(`Timed out after ${String(LOCK_WAIT_TIMEOUT_MS)}ms acquiring the Report row lock`),
    );
  }, LOCK_WAIT_TIMEOUT_MS);
  try {
    // A failed acquisition rejects `holder` before `locked` resolves — racing
    // both keeps the caller from hanging on a lock that will never arrive.
    await Promise.race([locked, holder, acquisitionTimeout.promise]);
  } finally {
    clearTimeout(timer);
  }
}

// Holds the Report row lock an editable-section write/carry-over would hold,
// so a stage-assignment writer must queue behind it.
export async function holdEditableReportLock(
  prisma: ReturnType<typeof createTestPrisma>,
  reportId: string,
): Promise<{ holder: Promise<unknown>; release: () => void }> {
  const locked = Promise.withResolvers<undefined>();
  const release = Promise.withResolvers<undefined>();
  const holder = holdReportRowUntilReleased(prisma, reportId, { locked, release });
  // Observe the holder immediately: a transaction that fails before acquiring
  // the lock must not leave its rejection unhandled while acquisition waits.
  void holder.catch(() => undefined);
  try {
    await waitForLockAcquisition(locked.promise, holder);
  } catch (error) {
    release.resolve(undefined);
    await Promise.allSettled([holder]);
    throw error;
  }
  return {
    holder,
    release: () => {
      release.resolve(undefined);
    },
  };
}
