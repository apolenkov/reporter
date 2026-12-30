import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { promisify } from "node:util";

import type { Prisma, PrismaClient } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import { MS_PER_MINUTE, type ReseedVariant, reseedVariantSchema } from "@weeklyreport/shared";
import { z } from "zod";

import type { AppLogger } from "../../../lib/logger/logger.js";
import type { EnvConfig } from "../../config/env.schema";
import {
  assertE2eRuntimeDestructiveTarget,
  E2E_DESTRUCTIVE_CONSENT,
} from "../../prisma/e2e-destructive-target.js";
import {
  captureMutationAuditInputMiddleware,
  deriveCauseInfo,
  protectedProcedure,
  publicProcedure,
  router,
  type TrpcMutationProcedure,
  type TrpcQueryProcedure,
  type TrpcRouterOf,
} from "../trpc/trpc.middleware.js";

// wipeAndReseed: child-process timeout per seed profile — stress writes
// more rows and need more wall-clock room.
const STRESS_RESEED_TIMEOUT_MINUTES = 5;
const DEFAULT_RESEED_TIMEOUT_MINUTES = 2;
const STRESS_RESEED_TIMEOUT_MS = STRESS_RESEED_TIMEOUT_MINUTES * MS_PER_MINUTE;
const DEFAULT_RESEED_TIMEOUT_MS = DEFAULT_RESEED_TIMEOUT_MINUTES * MS_PER_MINUTE;
// Async so a multi-minute reset never blocks the API event loop.
const execFileAsync = promisify(execFile);

interface DevRouterDeps {
  prisma: PrismaClient;
  // Validated env from main.ts — dev-mode gate + reseed root override, so
  // neither reads raw process.env.
  env: EnvConfig;
}

// Refuse unless AUTH_DEV_MODE so an accidental prod deploy cannot wipe data.
// Reads the validated env (boolean post-transform), never raw process.env.
const assertDevMode = (env: EnvConfig): void => {
  if (!env.AUTH_DEV_MODE) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Dev mode is not enabled",
    });
  }
};

const resolveExecutable = (command: string): string => {
  const searchPath = process.env.PATH;
  if (searchPath === undefined) {
    throw new Error(`PATH is required to resolve ${command}`);
  }
  const executable = searchPath
    .split(path.delimiter)
    .map((directory) => path.join(directory, command))
    .find(fs.existsSync);
  if (executable === undefined) {
    throw new Error(`${command} is required for dev reseeding`);
  }
  return executable;
};

const reseedTimeoutMs = (variant: ReseedVariant): number => {
  return variant === "stress" ? STRESS_RESEED_TIMEOUT_MS : DEFAULT_RESEED_TIMEOUT_MS;
};

// Child stdout/stderr/message/cmd are free text that can carry credentials or paths; log exit metadata only.
const childFailureFields = (error: unknown) => ({
  error: deriveCauseInfo(error) ?? { name: typeof error },
  exitCode:
    error instanceof Error && "code" in error && typeof error.code === "number" ? error.code : null,
  signal:
    error instanceof Error && "signal" in error && typeof error.signal === "string"
      ? error.signal
      : null,
});

const devUserSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
} as const satisfies Prisma.UserSelect;

type DevUser = Prisma.UserGetPayload<{ select: typeof devUserSelect }>;

interface DevRuntimeTarget {
  database: string;
  redisDb: EnvConfig["REDIS_DB"];
}

interface DevReseedResult {
  ok: boolean;
  variant: ReseedVariant;
  output: string;
}

const wipeAndReseedInputSchema = z.object({ variant: reseedVariantSchema });

// Where the reset/seed children run and with which environment.
interface ReseedTarget {
  repoRoot: string;
  env: NodeJS.ProcessEnv;
}

interface DevRouterRecordFields {
  listUsers: TrpcQueryProcedure<void, DevUser[]>;
  runtimeTarget: TrpcQueryProcedure<void, DevRuntimeTarget>;
  wipeAndReseed: TrpcMutationProcedure<z.input<typeof wipeAndReseedInputSchema>, DevReseedResult>;
}

export type DevRouterRecord = {
  [TKey in keyof DevRouterRecordFields]: DevRouterRecordFields[TKey];
};

type DevRouter = TrpcRouterOf<DevRouterRecord>;

async function runReseed(logger: AppLogger, variant: ReseedVariant, target: ReseedTarget) {
  const options = {
    cwd: target.repoRoot,
    encoding: "utf8",
    env: target.env,
    timeout: reseedTimeoutMs(variant),
  } as const;
  const runStep = async (step: "reset" | "seed", args: string[]): Promise<void> => {
    try {
      await execFileAsync(resolveExecutable("pnpm"), args, options);
    } catch (error) {
      logger.error("dev reseed step failed", {
        step,
        variant,
        ...childFailureFields(error),
      });
      throw error;
    }
  };
  // Both base profiles wipe their data. Check migrations first, without
  // dropping the schema or requiring ownership of the vector extension.
  await runStep("reset", ["exec", "prisma", "migrate", "status"]);
  await runStep("seed", ["db:seed:profile", variant]);
  return { ok: true, variant, output: "Reseed completed" };
}

// Built Docker paths nest under dist/... so a fixed hop from import.meta.url
// can miss the repo root; prefer cwd/workspace and verify via schema.prisma.
const resolveRepoRoot = (envRoot: string | undefined): string => {
  const moduleDir = path.dirname(url.fileURLToPath(import.meta.url));
  const candidates = [
    envRoot,
    process.cwd(),
    path.resolve(process.cwd(), "../.."),
    path.resolve(moduleDir, "../../../../../.."),
  ].filter((candidate): candidate is string => Boolean(candidate));
  const repoRoot = candidates.find((candidate) =>
    fs.existsSync(path.join(candidate, "prisma/schema.prisma")),
  );
  if (!repoRoot) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Reseed failed: repository root was not found",
    });
  }
  return repoRoot;
};

const prepareReseedTarget = (env: EnvConfig): ReseedTarget => {
  const repoRoot = resolveRepoRoot(env.WEEKLYREPORT_REPO_ROOT);
  // The explicit dev-mode click with a chosen variant is the operator's
  // per-run consent (owner, 2026-11-02). It is passed only to this guard
  // check and the reset/seed children; the target allowlist still applies.
  const childEnv: NodeJS.ProcessEnv = {
    ...process.env,
    PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION: E2E_DESTRUCTIVE_CONSENT,
  };
  assertE2eRuntimeDestructiveTarget("dev-reseed", env.DATABASE_URL, childEnv);
  return { repoRoot, env: childEnv };
};

type ExclusiveReseed = (run: () => Promise<DevReseedResult>) => Promise<DevReseedResult>;

// Refuses a second run while one is in flight and hides child failure details.
function createExclusiveReseed(): ExclusiveReseed {
  // ponytail: per-process flag; a multi-replica dev stack would need a DB lock.
  const reseed = { inFlight: false };
  return async (run) => {
    if (reseed.inFlight) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "A wipe and reseed is already running",
      });
    }
    reseed.inFlight = true;
    try {
      return await run();
    } catch {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Reseed failed",
      });
    } finally {
      reseed.inFlight = false;
    }
  };
}

// Lists every seeded user so a dev-mode login picker can show all of
// them (not just the 3 hardcoded role buckets). publicProcedure so
// the picker works before any session exists.
function listUsersProcedure(deps: DevRouterDeps) {
  return publicProcedure.query(async () => {
    assertDevMode(deps.env);
    const users = await deps.prisma.user.findMany({
      select: devUserSelect,
      orderBy: [{ role: "asc" }, { name: "asc" }],
    });
    return users;
  });
}

// Lets the E2E setup observe what this process is actually connected to:
// the database name comes from the live connection, and every Redis client
// reads REDIS_DB through buildRedisConnectionOptions. No host or credentials.
// ponytail: config-level Redis signal; upgrade to CLIENT INFO if insufficient.
function runtimeTargetProcedure(deps: DevRouterDeps) {
  return publicProcedure.query(async () => {
    assertDevMode(deps.env);
    const rows = await deps.prisma.$queryRaw<
      { database: string }[]
    >`SELECT current_database() AS database`;
    const database = rows[0]?.database;
    if (database === undefined) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Database did not report its name",
      });
    }
    return { database, redisDb: deps.env.REDIS_DB };
  });
}

// Dev-only test affordance guarded by AUTH_DEV_MODE at execution. Variant
// is required because a wipe is too destructive to run on an implicit
// default an operator did not choose.
function wipeAndReseedProcedure(deps: DevRouterDeps, exclusively: ExclusiveReseed) {
  return protectedProcedure
    .input(wipeAndReseedInputSchema)
    .use(captureMutationAuditInputMiddleware)
    .mutation(async ({ input, ctx }) => {
      assertDevMode(deps.env);
      const target = prepareReseedTarget(deps.env);
      return exclusively(() => runReseed(ctx.logger, input.variant, target));
    });
}

export function createDevRouter(deps: DevRouterDeps): DevRouter {
  const exclusively = createExclusiveReseed();
  return router({
    listUsers: listUsersProcedure(deps),
    runtimeTarget: runtimeTargetProcedure(deps),
    wipeAndReseed: wipeAndReseedProcedure(deps, exclusively),
  });
}
