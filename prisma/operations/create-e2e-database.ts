import pg from "pg";

import {
  assertE2eRuntimeDestructiveTarget,
  type DestructiveTargetEnv,
  E2E_DATABASE_NAME,
  parseE2eRuntimeDatabaseTarget,
} from "../guards/destructive-guard.js";
import { isEntrypoint } from "../guards/entrypoint.js";
import { requireEnv } from "../guards/require-env.js";

interface E2eDatabaseEnvironment extends DestructiveTargetEnv {
  readonly E2E_DATABASE_URL?: string;
}

const quoteIdentifier = (identifier: string): string => `"${identifier.replaceAll('"', '""')}"`;

const maintenanceUrlFor = (targetUrl: string): string => {
  const url = new URL(targetUrl);
  url.pathname = "/postgres";
  url.search = "";
  url.hash = "";
  return url.toString();
};

function guardedTargetUrl(environment: E2eDatabaseEnvironment): string {
  const targetUrl = environment.E2E_DATABASE_URL;
  if (!targetUrl) {
    throw new Error("[create-e2e-database] E2E_DATABASE_URL must be set before CREATE DATABASE.");
  }

  assertE2eRuntimeDestructiveTarget("create-e2e-database", targetUrl, environment);
  const identity = parseE2eRuntimeDatabaseTarget("create-e2e-database", targetUrl);
  if (identity.database !== E2E_DATABASE_NAME) {
    throw new Error(`[create-e2e-database] CREATE DATABASE is reserved for ${E2E_DATABASE_NAME}.`);
  }
  return targetUrl;
}

async function createMissingDatabase(client: InstanceType<typeof pg.Client>): Promise<void> {
  await client.connect();
  const existing = await client.query<{ datname: string }>(
    "SELECT datname FROM pg_database WHERE datname = $1",
    [E2E_DATABASE_NAME],
  );
  if (existing.rows[0] === undefined) {
    await client.query(`CREATE DATABASE ${quoteIdentifier(E2E_DATABASE_NAME)}`);
  }
}

async function closeClient(client: InstanceType<typeof pg.Client>): Promise<readonly unknown[]> {
  try {
    await client.end();
    return [];
  } catch (error) {
    return [error];
  }
}

// `present` is separate from `value` because a client may reject with undefined.
interface PrimaryFailure {
  present: boolean;
  value: unknown;
}

function rethrowFailures(primary: PrimaryFailure, cleanupErrors: readonly unknown[]): void {
  if (primary.present) {
    if (cleanupErrors.length > 0) {
      throw new AggregateError(
        [primary.value, ...cleanupErrors],
        "create-e2e-database failed during cleanup",
        { cause: primary.value },
      );
    }
    throw primary.value;
  }
  if (cleanupErrors.length > 0)
    throw new AggregateError(cleanupErrors, "create-e2e-database cleanup failed");
}

/** Create the exact disposable E2E database after the guard passes. */
export async function createE2eDatabase(
  environment: E2eDatabaseEnvironment = process.env,
): Promise<void> {
  const targetUrl = guardedTargetUrl(environment);
  const client = new pg.Client({
    connectionString: maintenanceUrlFor(targetUrl),
  });
  const primary: PrimaryFailure = { present: false, value: undefined };
  try {
    await createMissingDatabase(client);
  } catch (error) {
    primary.present = true;
    primary.value = error;
  }
  rethrowFailures(primary, await closeClient(client));
}

if (isEntrypoint(import.meta.url)) {
  void createE2eDatabase({
    ...process.env,
    E2E_DATABASE_URL: requireEnv("E2E_DATABASE_URL"),
  }).catch((error: unknown) => {
    console.error("[create-e2e-database] Failed:", error);
    process.exitCode = 1;
  });
}
