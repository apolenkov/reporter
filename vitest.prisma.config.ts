import { existsSync, readFileSync } from "node:fs";
import * as path from "node:path";

import { parse as parseEnvironmentFile } from "dotenv";
import { defineConfig, mergeConfig } from "vitest/config";

import baseConfig from "./vitest.base.config.ts";

// Entrypoint tests import seed scripts that require DATABASE_URL before their
// mocked work starts; the suite never connects to a database. An exported
// DATABASE_URL wins, then the project env file, and the URL CI uses is the
// last resort so a fresh checkout works without any settings.
function projectDatabaseUrl(): string | undefined {
  const environmentPath = path.resolve(process.cwd(), ".env");
  if (!existsSync(environmentPath)) return undefined;
  return parseEnvironmentFile(readFileSync(environmentPath)).DATABASE_URL;
}

function configuredDatabaseUrl(): string {
  const explicit = process.env.DATABASE_URL;
  if (explicit) return explicit;
  const project = projectDatabaseUrl();
  if (project) return project;
  return "postgresql://ci:ci@localhost:5432/weeklyreport_ci";
}

const databaseUrl = configuredDatabaseUrl();

// Root-level code under prisma/ and the tester-kit crawler under scripts/ui-crawl and scripts/full-run
// are outside every workspace suite; this config is their only runner, chained
// into `pnpm test`.
export default mergeConfig(
  baseConfig,
  defineConfig({
    // Resolve @weeklyreport/shared to the same source entry that
    // tsconfig.prisma.json maps for this suite.
    resolve: {
      alias: {
        "@weeklyreport/shared/test-utils": path.resolve(
          import.meta.dirname,
          "packages/shared/src/test-utils.ts",
        ),
        "@weeklyreport/shared": path.resolve(import.meta.dirname, "packages/shared/src/index.ts"),
      },
    },
    test: {
      env: { DATABASE_URL: databaseUrl },
      include: [
        "prisma/**/*.test.ts",
        "scripts/ui-crawl/**/*.test.ts",
        "scripts/full-run/**/*.test.ts",
      ],
    },
  }),
);
