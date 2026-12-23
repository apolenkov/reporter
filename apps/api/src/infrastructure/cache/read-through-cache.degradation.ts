import type { Logger } from "@nestjs/common";

import { redisCacheErrorsTotal } from "../metrics/metrics.registry.js";

interface CacheDegradation {
  readonly operation: string;
  readonly message: string;
  readonly context: Readonly<Record<string, string>>;
}

export function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function reportDegraded(
  logger: Logger,
  { operation, message, context }: CacheDegradation,
): void {
  logger.warn(message, context);
  redisCacheErrorsTotal.inc({ operation });
}
