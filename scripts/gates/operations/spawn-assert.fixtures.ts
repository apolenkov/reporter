import assert from "node:assert/strict";
import type { SpawnSyncReturns } from "node:child_process";

/**
 * A negative assertion means something only after the script ran to its own
 * exit: a timed out or killed child has status null, which also "is not 0".
 */
export function assertExited(
  result: Pick<SpawnSyncReturns<string>, "status"> & { error?: Error },
): void {
  assert.ifError(result.error);
  assert.notEqual(result.status, null, "the script did not exit on its own");
}
