import {
  assertE2eRuntimeDestructive,
  E2E_DESTRUCTIVE_CONSENT,
  parseE2eRuntimeDatabaseTarget,
  parseE2eRuntimeRedisTarget,
  sameLocalPostgresDatabaseTarget,
} from "../../../prisma/guards/destructive-guard.js";
import { resolveE2eLane } from "../lane/lane.js";

export interface E2eRuntimeTarget {
  readonly databaseUrl: string;
  readonly e2eDatabaseUrl: string;
  readonly redisHost: string;
  readonly redisPort: number;
  readonly redisDb: string;
  readonly consentToken: string;
}

type E2eDatabaseUrls = Pick<E2eRuntimeTarget, "databaseUrl" | "e2eDatabaseUrl">;

function requireDatabaseUrls(scriptName: string, env: NodeJS.ProcessEnv): E2eDatabaseUrls {
  const e2eDatabaseUrl = env.E2E_DATABASE_URL;
  const databaseUrl = env.DATABASE_URL;
  if (!e2eDatabaseUrl) {
    throw new Error(`[${scriptName}] E2E_DATABASE_URL is required.`);
  }
  if (!databaseUrl) {
    throw new Error(`[${scriptName}] DATABASE_URL is required.`);
  }
  return { databaseUrl, e2eDatabaseUrl };
}

function assertLaneDatabase(
  scriptName: string,
  { databaseUrl, e2eDatabaseUrl }: E2eDatabaseUrls,
  env: NodeJS.ProcessEnv,
): void {
  const e2eTarget = parseE2eRuntimeDatabaseTarget(scriptName, e2eDatabaseUrl);
  const lane = resolveE2eLane(env);
  if (e2eTarget.database !== lane.database) {
    throw new Error(
      `[${scriptName}] E2E_DATABASE_URL database must be exactly ${lane.database}; got "${e2eTarget.database}".`,
    );
  }
  if (!sameLocalPostgresDatabaseTarget(scriptName, e2eDatabaseUrl, databaseUrl)) {
    throw new Error(
      `[${scriptName}] E2E_DATABASE_URL and DATABASE_URL must resolve to the same database target.`,
    );
  }
}

/**
 * Validate the explicit runtime environment for an E2E phase.
 * Parsing has no database, Redis, process, or filesystem side effects.
 */
export function validateE2eRuntimeTarget(
  scriptName: string,
  env: NodeJS.ProcessEnv = process.env,
): E2eRuntimeTarget {
  const urls = requireDatabaseUrls(scriptName, env);
  assertLaneDatabase(scriptName, urls, env);
  assertE2eRuntimeDestructive(scriptName, env);
  const redis = parseE2eRuntimeRedisTarget(scriptName, env);

  return {
    ...urls,
    redisHost: redis.host,
    redisPort: redis.port,
    redisDb: redis.db,
    consentToken: E2E_DESTRUCTIVE_CONSENT,
  };
}
