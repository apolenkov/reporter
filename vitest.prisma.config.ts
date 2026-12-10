import * as path from "node:path";

import { defineConfig, mergeConfig } from "vitest/config";

import baseConfig from "./vitest.base.config.ts";

// Entrypoint tests import seed scripts that require DATABASE_URL before their
// mocked work starts; the suite never connects to a database. Falling back to
// the URL CI uses keeps a fresh checkout and the pre-push hook independent of
// an untracked .env file.
const databaseUrl =
  process.env.DATABASE_URL ||
  "postgresql://ci:ci@localhost:5432/weeklyreport_ci";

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
        "@weeklyreport/shared": path.resolve(
          import.meta.dirname,
          "packages/shared/src/index.ts",
        ),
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
