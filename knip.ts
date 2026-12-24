// Configures knip: unused files, exports, types and dependencies (workspace standard).
import type { KnipConfig } from "knip";

const unitTests = "src/**/*.test.ts";
const sources = "src/**/*.ts";

const config: KnipConfig = {
  workspaces: {
    ".": {
      entry: [
        "eslint-config/*.ts",
        "standards/eslint.ts",
        "standards/layout.ts",
        "e2e/**/*.test.ts",
        "e2e/setup/lane/prepare.ts",
        "prisma/**/*.test.ts",
        // Dockerfile.api copies the first file; the others start by path as child processes.
        "prisma/migration.config.ts",
        "prisma/seeds/fixtures/ui-crawl-state.ts",
        "prisma/seeds/minimal/seed-minimal.ts",
        "prisma/seeds/stress/seed-stress-overlay.ts",
        "scripts/**/*.test.ts",
        "scripts/gates/operations/tester-kit-dogfood/tester-kit-env.fixtures.ts",
        "scripts/gates/*.ts",
        "scripts/gates/push-checks/*.ts",
        "scripts/full-run/analyze.ts",
        "scripts/full-run/explain.ts",
        "scripts/ui-crawl/crawl/crawl.ts",
        "scripts/ui-crawl/full-probe/merge.ts",
        "scripts/ui-crawl/report/scenario.ts",
        "scripts/ui-crawl/compare.ts",
        "deploy/local-prod/setup.ts",
        "deploy/tester-kit/{build-images,dogfood,full-run,reset,setup,start,stop,walk}.ts",
        "deploy/tester-kit/load/*.ts",
        "vitest.*.config.ts",
      ],
      project: [
        "deploy/**/*.ts",
        "e2e/**/*.ts",
        "eslint-config/**/*.ts",
        "prisma/**/*.ts",
        "project-structure.config.ts",
        "scripts/**/*.ts",
        "vitest.*.config.ts",
      ],
      // The crawl worker resolves the browser bundle dynamically with createRequire.
      ignoreDependencies: ["axe-core"],
      // Prisma config requires DATABASE_URL even for static analysis.
      prisma: false,
    },
    "apps/api": {
      entry: [unitTests, "src/**/*.fixture.ts", "vitest*.config.ts"],
      project: [sources],
      // Dockerfile.api deploys the migrator separately from the API runtime.
      ignoreDependencies: ["@weeklyreport/migrator-runtime"],
    },
    "apps/web": {
      entry: ["src/**/*.test.{ts,tsx}", "src/test-utils/**"],
      project: ["src/**/*.{ts,tsx,css}"],
    },
    "packages/shared": {
      entry: [unitTests],
      project: [sources],
    },
    "packages/report-persistence": {
      entry: [unitTests],
      project: [sources],
    },
    "packages/ui": {
      project: ["src/**/*.{ts,tsx}"],
    },
    "packages/migrator-runtime": {
      // The CLI-only migration image needs both packages without source imports.
      ignoreDependencies: ["dotenv", "prisma"],
    },
  },
};

export default config;
