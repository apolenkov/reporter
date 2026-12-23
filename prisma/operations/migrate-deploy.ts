import { spawnSync } from "node:child_process";
import path from "node:path";

import {
  assertE2eRuntimeDestructive,
  type DestructiveTargetEnv,
} from "../guards/destructive-guard.js";
import { isEntrypoint } from "../guards/entrypoint.js";
import { requireEnv } from "../guards/require-env.js";

interface SpawnResult {
  readonly status: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly error?: Error;
}

type MigrateDeploySpawn = (
  command: string,
  args: readonly string[],
  options: {
    readonly cwd: string;
    readonly env: NodeJS.ProcessEnv;
    readonly shell: false;
    readonly stdio: "inherit";
  },
) => SpawnResult;

function buildChildEnvironment(environment: DestructiveTargetEnv) {
  const childEnvironment = {
    ...process.env,
    ...environment,
  };
  // These safety inputs must remain explicit even when ambient values exist.
  if (environment.DATABASE_URL === undefined) delete childEnvironment.DATABASE_URL;
  if (environment.PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION === undefined)
    delete childEnvironment.PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION;
  return childEnvironment;
}

/** Run Prisma migrate deploy only after the exact disposable guard passes. */
export function runMigrateDeploy(
  environment: DestructiveTargetEnv,
  spawn: MigrateDeploySpawn = spawnSync,
): void {
  const childEnvironment = buildChildEnvironment(environment);
  assertE2eRuntimeDestructive("migrate-deploy", childEnvironment);
  const repoRoot = path.resolve(import.meta.dirname, "../..");
  let result: SpawnResult;
  try {
    result = spawn("pnpm", ["exec", "prisma", "migrate", "deploy"], {
      cwd: repoRoot,
      env: childEnvironment,
      shell: false,
      stdio: "inherit",
    });
  } catch (error) {
    throw new Error(`prisma migrate deploy could not start`, { cause: error });
  }
  const spawnDetail = result.error ? ` error=${result.error.message}` : "";
  if (result.error || result.status !== 0)
    throw new Error(
      `prisma migrate deploy failed with exit code ${result.status ?? "unknown"} signal=${String(result.signal)}${spawnDetail}`,
      { cause: result.error },
    );
}

if (isEntrypoint(import.meta.url)) {
  runMigrateDeploy({
    ...process.env,
    DATABASE_URL: requireEnv("DATABASE_URL"),
  });
}
