// Configures knip: unused files, exports, types and dependencies (workspace standard).
import type { KnipConfig } from "knip";

const config: KnipConfig = {
  workspaces: {
    ".": {
      entry: [
        "eslint-config/*.ts",
        "e2e/**/*.test.ts",
        "e2e/setup/lane/prepare.ts",
        "prisma/**/*.ts",
        "scripts/**/*.test.ts",
        "scripts/gates/operations/tester-kit-dogfood/tester-kit-env.fixtures.ts",
        "scripts/gates/*.ts",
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
        "scripts/**/*.ts",
        "vitest.*.config.ts",
      ],
      ignoreDependencies: ["axe-core"],
      prisma: false,
    },
    "apps/api": {
      entry: ["src/**/*.test.ts", "src/**/*.fixture.ts", "vitest*.config.ts"],
      project: ["src/**/*.ts"],
      ignoreDependencies: ["@weeklyreport/migrator-runtime"],
    },
    "apps/web": {
      entry: ["src/**/*.test.{ts,tsx}", "src/test-utils/**"],
      project: ["src/**/*.{ts,tsx,css}"],
    },
    "packages/shared": {
      entry: ["src/**/*.test.ts"],
      project: ["src/**/*.ts"],
    },
    "packages/report-persistence": {
      entry: ["src/**/*.test.ts"],
      project: ["src/**/*.ts"],
    },
    "packages/ui": {
      project: ["src/**/*.{ts,tsx}"],
    },
    "packages/migrator-runtime": {
      ignoreDependencies: ["dotenv", "prisma"],
    },
  },
};

export default config;
