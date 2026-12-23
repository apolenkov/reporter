import assert from "node:assert/strict";

const shutdown = new AbortController();
const active = new Set<Promise<unknown>>();
const SIGINT_EXIT_CODE = 130;
const SIGTERM_EXIT_CODE = 143;
const shutdownState = { installed: false };

export function runtimeSignal(signal?: AbortSignal): AbortSignal {
  shutdown.signal.throwIfAborted();
  const combined = signal ? AbortSignal.any([shutdown.signal, signal]) : shutdown.signal;
  combined.throwIfAborted();
  return combined;
}

export async function trackRuntimeOperation<T>(operation: Promise<T>): Promise<T> {
  active.add(operation);
  try {
    return await operation;
  } finally {
    active.delete(operation);
  }
}

interface Interruption {
  signal: string;
  exitCode: number;
}

async function settleOwnedOperations(): Promise<void> {
  const results = await Promise.allSettled([...active]);
  const failures = results.filter((result) => result.status === "rejected");
  if (failures.length > 0) {
    console.error(`E2E shutdown: ${failures.length} owned operations stopped with errors`);
  }
}

async function finishShutdown(
  { signal, exitCode }: Interruption,
  cleanup: () => Promise<void>,
  uninstall: () => void,
): Promise<void> {
  shutdown.abort(new Error(`E2E worker interrupted by ${signal}`));
  await settleOwnedOperations();
  try {
    await cleanup();
  } catch (error) {
    console.error("E2E owned browser cleanup failed:", error);
  } finally {
    uninstall();
    process.exit(exitCode);
  }
}

function listenForShutdown(stop: (interruption: Interruption) => void): () => void {
  const onExit = (): void => {
    shutdown.abort(new Error("E2E worker exited"));
  };
  const onSigint = (): void => {
    stop({ signal: "SIGINT", exitCode: SIGINT_EXIT_CODE });
  };
  const onSigterm = (): void => {
    stop({ signal: "SIGTERM", exitCode: SIGTERM_EXIT_CODE });
  };

  function uninstall(): void {
    process.removeListener("SIGINT", onSigint);
    process.removeListener("SIGTERM", onSigterm);
    process.removeListener("exit", onExit);
    shutdownState.installed = false;
  }

  process.on("SIGINT", onSigint);
  process.on("SIGTERM", onSigterm);
  process.on("exit", onExit);
  return uninstall;
}

export function installShutdown(cleanup: () => Promise<void>): () => void {
  assert(!shutdownState.installed, "E2E shutdown handlers are already installed");
  shutdownState.installed = true;
  let stopping = false;
  const uninstall = listenForShutdown((interruption) => {
    if (stopping) return;
    stopping = true;
    void finishShutdown(interruption, cleanup, uninstall).catch((error: unknown) => {
      console.error("E2E shutdown failed:", error);
      uninstall();
      process.exit(interruption.exitCode);
    });
  });
  return uninstall;
}
