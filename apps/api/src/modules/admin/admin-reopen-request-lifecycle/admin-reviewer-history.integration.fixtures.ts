import type { Prisma, PrismaClient } from "@prisma/client";
import type pg from "pg";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import { expectDefined } from "../../../test-utils/expect-defined.js";

export const HISTORY_KINDS = [
  "acknowledgement",
  "verdict",
  "comment",
  "reopen-approved",
  "reopen-rejected",
] as const;

export type HistoryKind = (typeof HISTORY_KINDS)[number];

const LOCK_POLL_MS = 25;

export const LOCK_WAIT_TIMEOUT_MS = 10_000;

type InteractiveTransaction = <T>(
  callback: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: { timeout?: number },
) => Promise<T>;

// Resolves the backend PID of the next interactive transaction so the lock
// oracle can attribute an observed wait to this exact connection.
export function observeTransactionBackend(
  prisma: PrismaClient,
  observedPid: PromiseWithResolvers<number>,
): PrismaService {
  const transaction = prisma.$transaction.bind(prisma) as InteractiveTransaction;
  return new Proxy(prisma, {
    get(target, property): unknown {
      if (property === "$transaction") {
        return <T>(
          callback: (tx: Prisma.TransactionClient) => Promise<T>,
          options?: { timeout?: number },
        ) =>
          transaction(async (tx) => {
            const rows = await tx.$queryRaw<{ pid: number }[]>`
              SELECT pg_backend_pid()::int AS pid
            `;
            observedPid.resolve(expectDefined(rows[0]).pid);
            return callback(tx);
          }, options);
      }
      return Reflect.get(target, property, target) as unknown;
    },
  }) as unknown as PrismaService;
}

export async function within<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      // Promise executors receive resolve first; only reject is needed here.
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`${label} did not settle within ${timeoutMs}ms`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

// Polls PostgreSQL until `waitingPid` is verifiably blocked on `blockerPid` —
// elapsed time alone never proves a lock wait.
export async function waitForLockWaiter(
  oracle: pg.Client,
  waitingPid: number,
  blockerPid: number,
): Promise<void> {
  const deadline = Date.now() + LOCK_WAIT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const observed = await oracle.query<{ blocked: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM pg_stat_activity AS activity
         WHERE activity.pid = $1
           AND activity.state = 'active'
           AND activity.wait_event_type = 'Lock'
       )
       AND EXISTS (
         SELECT 1 FROM pg_locks AS lock
         WHERE lock.pid = $1 AND NOT lock.granted
       )
       AND $2::int = ANY (pg_blocking_pids($1::int)) AS blocked`,
      [waitingPid, blockerPid],
    );
    if (observed.rows[0]?.blocked === true) return;
    await new Promise((resolve) => setTimeout(resolve, LOCK_POLL_MS));
  }
  throw new Error(
    `Timed out after ${String(LOCK_WAIT_TIMEOUT_MS)}ms waiting for backend ${String(waitingPid)} to block on ${String(blockerPid)}`,
  );
}
