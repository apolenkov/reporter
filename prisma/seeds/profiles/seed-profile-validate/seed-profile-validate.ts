import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import pg from "pg";

import { assertE2eRuntimeDestructive } from "../../../guards/destructive-guard.js";
import { isEntrypoint } from "../../../guards/entrypoint.js";
import { requireEnv } from "../../../guards/require-env.js";
import { parseSeedProfile, type SeedProfile } from "../seed-profile-contract.js";
import { type SeedProfileSnapshot, validateSeedProfile } from "./seed-profile-validator.js";

export function formatSeedProfileValidationSummary(snapshot: SeedProfileSnapshot): string {
  const counts = Object.entries(snapshot.counts)
    .map(([kind, count]) => `${kind}=${count}`)
    .join(", ");
  return `[seed-profile:${snapshot.profile}] validated: ${counts}`;
}

interface ValidationAttempt {
  prisma: PrismaClient | null;
  failed: boolean;
  error: unknown;
  readonly summaries: string[];
}

// The client and the failure are captured, not thrown, so that cleanup always runs.
async function attemptValidation(pool: pg.Pool, profile: SeedProfile): Promise<ValidationAttempt> {
  const attempt: ValidationAttempt = {
    prisma: null,
    failed: false,
    error: undefined,
    summaries: [],
  };
  try {
    const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
    attempt.prisma = prisma;
    const snapshot = await validateSeedProfile(prisma, profile);
    attempt.summaries.push(formatSeedProfileValidationSummary(snapshot));
  } catch (error) {
    attempt.failed = true;
    attempt.error = error;
  }
  return attempt;
}

async function closeConnections(prisma: PrismaClient | null, pool: pg.Pool): Promise<unknown[]> {
  const cleanupErrors: unknown[] = [];
  try {
    if (prisma) await prisma.$disconnect();
  } catch (error) {
    cleanupErrors.push(error);
  }
  try {
    await pool.end();
  } catch (error) {
    cleanupErrors.push(error);
  }
  return cleanupErrors;
}

function throwValidationFailures(
  { failed, error }: ValidationAttempt,
  cleanupErrors: readonly unknown[],
): void {
  if (failed) {
    if (cleanupErrors.length > 0) {
      throw new AggregateError(
        [error, ...cleanupErrors],
        "Seed profile validation and cleanup failed",
        { cause: error },
      );
    }
    throw error;
  }
  if (cleanupErrors.length > 0) {
    throw new AggregateError(cleanupErrors, "Seed profile validation cleanup failed");
  }
}

async function main(): Promise<void> {
  const profile = parseSeedProfile(process.argv[2]);
  const databaseUrl = requireEnv("DATABASE_URL");
  assertE2eRuntimeDestructive("seed-profile-validate");
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const attempt = await attemptValidation(pool, profile);
  const cleanupErrors = await closeConnections(attempt.prisma, pool);
  throwValidationFailures(attempt, cleanupErrors);
  for (const summary of attempt.summaries) console.log(summary);
}

if (isEntrypoint(import.meta.url)) {
  void main().catch((error: unknown) => {
    console.error("[seed-profile-validate] Failed:", error);
    process.exitCode = 1;
  });
}
