const BULLMQ_GRACEFUL_CLOSE_TIMEOUT_MS = 500;
const BULLMQ_FORCE_CLOSE_TIMEOUT_MS = 500;
const BULLMQ_FAILED_HOOK_DRAIN_TIMEOUT_MS = 1500;

type AsyncClose = () => Promise<void>;

async function raceWithDeadline<T>(
  operation: Promise<T>,
  timeoutMs: number,
  timeoutError: Error,
): Promise<T> {
  const timeout = Promise.withResolvers<never>();
  const timer = setTimeout(() => {
    timeout.reject(timeoutError);
  }, timeoutMs);
  timer.unref();
  try {
    return await Promise.race([operation, timeout.promise]);
  } finally {
    clearTimeout(timer);
  }
}

interface BoundedCloseFallback {
  readonly forceClose: AsyncClose;
  readonly onLateError?: (error: unknown) => void;
}

// A fallback may return the same pending promise, so each error is reported once.
function reportOncePerError(
  onLateError: ((error: unknown) => void) | undefined,
): (error: unknown) => void {
  const reported = new Set<unknown>();
  return (error) => {
    if (reported.has(error)) return;
    reported.add(error);
    onLateError?.(error);
  };
}

async function awaitForceClose(
  label: string,
  forced: Promise<void>,
  gracefulError: unknown,
): Promise<void> {
  try {
    await raceWithDeadline(
      forced,
      BULLMQ_FORCE_CLOSE_TIMEOUT_MS,
      new Error(`BullMQ ${label} force close exceeded ${BULLMQ_FORCE_CLOSE_TIMEOUT_MS}ms`),
    );
  } catch (forceError: unknown) {
    throw new AggregateError([gracefulError, forceError], `BullMQ ${label} force close failed`, {
      cause: forceError,
    });
  }
}

/**
 * Gives BullMQ a short window to finish its normal close handshake, then calls
 * the caller's fallback. A stuck Redis handshake must not hold the process past
 * the container stop grace period; unfinished jobs are left to BullMQ's
 * stalled-job recovery instead of being deleted.
 */
export async function closeBullMqResource(
  label: string,
  close: AsyncClose,
  { forceClose, onLateError }: BoundedCloseFallback,
): Promise<void> {
  const graceful = close();
  // Observe every close rejection so a timed-out close never becomes an
  // unhandled rejection.
  const report = reportOncePerError(onLateError);
  void graceful.catch(report);
  try {
    await raceWithDeadline(
      graceful,
      BULLMQ_GRACEFUL_CLOSE_TIMEOUT_MS,
      new Error(`BullMQ ${label} close exceeded ${BULLMQ_GRACEFUL_CLOSE_TIMEOUT_MS}ms`),
    );
  } catch (error: unknown) {
    const forced = Promise.resolve().then(forceClose);
    void forced.catch(report);
    await awaitForceClose(label, forced, error);
  }
}

export {
  BULLMQ_FAILED_HOOK_DRAIN_TIMEOUT_MS,
  BULLMQ_FORCE_CLOSE_TIMEOUT_MS,
  BULLMQ_GRACEFUL_CLOSE_TIMEOUT_MS,
};
