import type { Prisma, PrismaClient } from "@prisma/client";

export interface PauseGate {
  readonly paused: Promise<void>;
  readonly release: () => void;
  readonly pause: () => Promise<void>;
}

// Creates a deterministic two-phase gate for a single intercepted DB call.
export function createPauseGate(): PauseGate {
  const paused = Promise.withResolvers<undefined>();
  const released = Promise.withResolvers<undefined>();
  return {
    paused: paused.promise,
    release: () => {
      released.resolve(undefined);
    },
    pause: async () => {
      paused.resolve(undefined);
      await released.promise;
    },
  };
}

// Pauses immediately before an interactive transaction reaches the database.
export function pauseBeforeTransaction(
  prisma: PrismaClient,
  pause: () => Promise<void>,
): PrismaClient {
  const transaction = prisma.$transaction.bind(prisma);
  return new Proxy(prisma, {
    get(target, property): unknown {
      if (property === "$transaction") {
        return async (
          callback: (tx: Prisma.TransactionClient) => Promise<unknown>,
          options?: { timeout?: number },
        ) => {
          await pause();
          return transaction(callback, options);
        };
      }
      return Reflect.get(target, property, target) as unknown;
    },
  });
}

// Pauses immediately before the next Report create statement.
export function pauseBeforeReportCreate(
  prisma: PrismaClient,
  pause: () => Promise<void>,
): PrismaClient {
  const create = prisma.report.create.bind(prisma.report);
  const report = new Proxy(prisma.report, {
    get(target, property): unknown {
      if (property === "create") {
        return async (...args: Parameters<typeof prisma.report.create>) => {
          await pause();
          return create(...args);
        };
      }
      return Reflect.get(target, property, target) as unknown;
    },
  });
  return new Proxy(prisma, {
    get(target, property): unknown {
      if (property === "report") {
        return report;
      }
      return Reflect.get(target, property, target) as unknown;
    },
  });
}
