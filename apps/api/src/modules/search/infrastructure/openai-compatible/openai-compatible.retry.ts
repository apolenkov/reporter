import timers from "node:timers/promises";

import { ReportAssistantProviderError } from "../../application/report-assistant/report-assistant.ports.js";

const MAX_TRANSIENT_ATTEMPTS = 3;
const BASE_RETRY_DELAY_MS = 100;
const MAX_RETRY_DELAY_MS = 1000;
const MAX_SYNCHRONOUS_RETRY_WAIT_MS = 5000;

const retryDelay = (attempt: number): number =>
  Math.min(BASE_RETRY_DELAY_MS * 2 ** attempt, MAX_RETRY_DELAY_MS);

interface RetryBudget {
  readonly attempt: number;
  readonly remainingWaitMs: number;
  readonly signal?: AbortSignal | undefined;
}

const attemptWithTransientRetry = async <T>(
  action: () => Promise<T>,
  { attempt, remainingWaitMs, signal }: RetryBudget,
): Promise<T> => {
  signal?.throwIfAborted();
  try {
    return await action();
  } catch (error) {
    if (
      !(error instanceof ReportAssistantProviderError) ||
      !error.retryable ||
      // A network failure or timeout has no HTTP status: repeating it only
      // multiplies the connect/timeout wait (3x) while the user watches a
      // spinner, so it fails fast with the retryable provider outcome.
      error.statusCode === undefined ||
      attempt >= MAX_TRANSIENT_ATTEMPTS - 1
    ) {
      throw error;
    }
    const waitMs = error.retryAfterMs ?? retryDelay(attempt);
    if (waitMs > remainingWaitMs) throw error;
    await timers.setTimeout(waitMs, undefined, { signal });
    const next = { attempt: attempt + 1, remainingWaitMs: remainingWaitMs - waitMs, signal };
    return attemptWithTransientRetry(action, next);
  }
};

export const withTransientRetry = <T>(action: () => Promise<T>, signal?: AbortSignal): Promise<T> =>
  attemptWithTransientRetry(action, {
    attempt: 0,
    remainingWaitMs: MAX_SYNCHRONOUS_RETRY_WAIT_MS,
    signal,
  });
