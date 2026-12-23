import { type ChildProcess, spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { SEED_PROCESS_REFERENCE_DATE } from "../../../prisma/seeds/support/seed-periods/seed-reference-date.js";
import {
  type E2eRuntimeTarget,
  validateE2eRuntimeTarget,
} from "../running-app-target/runtime-target.js";
import { runtimeSignal, trackRuntimeOperation } from "../running-app-target/shutdown.js";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const PREPARATION_SCRIPT = path.resolve(REPO_ROOT, "e2e/setup/lane/prepare.ts");
const CHILD_TIMEOUT_MS = 90_000;

export type E2eSeedProfile = "demo" | "minimal";
export type E2eScenario = "archived-fill-only" | "section-item-limit";

function requireScenarioSeed(met: boolean, message: string): void {
  if (!met) throw new Error(message);
}

export function parseE2eScenario(
  profile: E2eSeedProfile,
  scenario: unknown,
): E2eScenario | undefined {
  if (scenario === undefined) return undefined;
  if (scenario === "archived-fill-only") {
    requireScenarioSeed(
      profile === "minimal",
      "The archived Fill scenario requires the minimal seed",
    );
    return scenario;
  }
  if (scenario === "section-item-limit") {
    requireScenarioSeed(
      profile === "demo",
      "The section item-limit scenario requires the demo seed",
    );
    return scenario;
  }
  throw new Error("Unknown E2E scenario");
}

function maskDatabaseUrl(value: string): string {
  try {
    const parsed = new URL(value);
    parsed.username = "***";
    parsed.password = "***";
    parsed.search = "";
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return "<redacted>";
  }
}

function killGroup(pid: number | undefined): void {
  if (pid === undefined) return;
  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    // Process group may already be gone.
  }
}

interface PreparationStop {
  scriptName: string;
  signal: AbortSignal;
  stop: (error: Error) => void;
}

/** Arms the timeout, parent exit and cancellation guards; returns their removal. */
function guardPreparation(
  child: ChildProcess,
  { scriptName, signal, stop }: PreparationStop,
): () => void {
  const timeout = setTimeout(() => {
    stop(new Error(`[${scriptName}] preparation timed out after ${CHILD_TIMEOUT_MS}ms`));
  }, CHILD_TIMEOUT_MS);
  const onExit = (): void => {
    killGroup(child.pid);
  };
  const onAbort = (): void => {
    stop(
      new Error(`[${scriptName}] preparation cancelled`, {
        cause: signal.reason,
      }),
    );
  };
  process.on("exit", onExit);
  signal.addEventListener("abort", onAbort, { once: true });
  if (signal.aborted) onAbort();
  return () => {
    clearTimeout(timeout);
    process.removeListener("exit", onExit);
    signal.removeEventListener("abort", onAbort);
  };
}

function exitFailure(
  scriptName: string,
  code: number | null,
  signal: NodeJS.Signals | null,
): Error | undefined {
  if (code === 0 && signal === null) return undefined;
  const reason =
    code !== null && code !== 0 ? `exit code ${code}` : `signal ${signal ?? "unknown"}`;
  return new Error(`[${scriptName}] preparation exited with ${reason}`);
}

function waitForPreparation(
  child: ChildProcess,
  scriptName: string,
  signal: AbortSignal,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let failure: Error | undefined;
    function stop(error: Error): void {
      failure ??= error;
      killGroup(child.pid);
    }
    const cleanup = guardPreparation(child, { scriptName, signal, stop });

    child.once("error", (error: Error) => {
      stop(new Error(`[${scriptName}] preparation process error: ${error.message}`));
    });
    child.once("close", (code: number | null, exitSignal: NodeJS.Signals | null) => {
      const exited = exitFailure(scriptName, code, exitSignal);
      if (exited) stop(exited);
      cleanup();
      if (failure) reject(failure);
      else resolve();
    });
  });
}

function spawnPreparation(args: readonly string[], target: E2eRuntimeTarget): ChildProcess {
  return spawn(process.execPath, ["--import", "tsx", PREPARATION_SCRIPT, ...args], {
    cwd: REPO_ROOT,
    stdio: "inherit",
    shell: false,
    // Reset, seed, and Prisma overlay share one owned, cancellable group.
    detached: true,
    env: {
      ...process.env,
      DATABASE_URL: target.e2eDatabaseUrl,
      SEED_REFERENCE_DATE: SEED_PROCESS_REFERENCE_DATE,
      REDIS_DB: target.redisDb,
      REDIS_HOST: target.redisHost,
      REDIS_PORT: String(target.redisPort),
      PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION: target.consentToken,
    },
  });
}

export async function prepareE2eData(
  profile: E2eSeedProfile,
  signal: AbortSignal,
  scenario?: E2eScenario,
): Promise<void> {
  const cancellation = runtimeSignal(signal);
  const selectedScenario = parseE2eScenario(profile, scenario);
  const scriptName = `e2e-prepare-${profile}`;
  const target = validateE2eRuntimeTarget(scriptName);
  console.log(`[${scriptName}] PostgreSQL target: ${maskDatabaseUrl(target.e2eDatabaseUrl)}`);
  const args = selectedScenario === undefined ? [profile] : [profile, selectedScenario];
  const child = spawnPreparation(args, target);
  await trackRuntimeOperation(waitForPreparation(child, scriptName, cancellation));
}
