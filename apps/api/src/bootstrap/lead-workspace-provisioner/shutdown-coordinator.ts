import { writeSync } from "node:fs";

const FATAL_SHUTDOWN_DEADLINE_MS = 5000;

// One synchronous write so process.exit cannot discard the line; reading .fd opens
// stderr non-blocking on POSIX, so a full pipe throws instead of delaying the exit.
const reportTerminal = (line: string): void => {
  try {
    writeSync(process.stderr.fd, line);
  } catch {
    // Best effort: an unwritable stderr must not delay the bounded exit.
  }
};

export interface ShutdownCoordinator {
  readonly request: (cause: "signal" | "fatal") => void;
}

interface ShutdownCoordinatorOptions {
  readonly exit?: (code: number) => void;
  readonly fatalDeadlineMs?: number;
}

interface ShutdownState {
  drain: Promise<void> | null;
  fatal: boolean;
  finished: boolean;
  fatalTimeout: ReturnType<typeof setTimeout> | undefined;
}

type Finish = (code: number) => void;

const createIdleState = (): ShutdownState => ({
  drain: null,
  fatal: false,
  finished: false,
  fatalTimeout: undefined,
});

const armFatalDeadline = (deadlineMs: number, finish: Finish): ReturnType<typeof setTimeout> =>
  setTimeout(() => {
    reportTerminal("[fatal] shutdown timed out\n");
    finish(1);
  }, deadlineMs);

// The state is read when the drain settles: a fatal cause may arrive while it runs.
function exitWhenDrained(
  drained: Promise<void>,
  state: Readonly<ShutdownState>,
  finish: Finish,
): void {
  void drained.then(
    () => {
      finish(state.fatal ? 1 : 0);
    },
    (error: unknown) => {
      if (state.finished) return;
      reportTerminal(
        `[${state.fatal ? "fatal" : "shutdown"}] shutdown failed: ${error instanceof Error ? error.message : "unknown failure"}\n`,
      );
      finish(1);
    },
  );
}

export function createShutdownCoordinator(
  drain: () => Promise<void>,
  options: ShutdownCoordinatorOptions = {},
): ShutdownCoordinator {
  const exit = options.exit ?? ((code: number) => process.exit(code));
  const deadlineMs = options.fatalDeadlineMs ?? FATAL_SHUTDOWN_DEADLINE_MS;
  const state = createIdleState();

  const finish: Finish = (code) => {
    if (state.finished) return;
    state.finished = true;
    clearTimeout(state.fatalTimeout);
    exit(code);
  };

  return {
    request(cause) {
      if (state.finished) return;
      if (cause === "fatal" && !state.fatal) {
        state.fatal = true;
        state.fatalTimeout = armFatalDeadline(deadlineMs, finish);
      }
      if (state.drain) return;
      state.drain = Promise.resolve().then(drain);
      exitWhenDrained(state.drain, state, finish);
    },
  };
}
