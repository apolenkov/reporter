import { config } from "dotenv";
import { defineConfig, mergeConfig } from "vitest/config";

import baseConfig from "../../vitest.base.config.ts";

// Match the dedicated integration runner locally while preserving explicit CI
// environment values (`dotenv` does not override variables by default).
config({ path: "../../.env.test" });

// Coverage is a release-evidence contour, not the fast unit contour. It runs
// unit and database integration suites in one serial process so repository
// adapters count only when their real PostgreSQL/Redis/SMTP paths execute.
export default mergeConfig(
  baseConfig,
  defineConfig({
    test: {
      setupFiles: ["./src/test-utils/test-env/test-env.setup.ts"],
      include: ["src/**/*.test.ts"],
      // The Redis isolation test asserts the unit contour only; this contour
      // deliberately targets the guarded Redis from `.env.test` (C2139).
      exclude: [
        "**/dist/**",
        "**/node_modules/**",
        "src/test-utils/prisma-test-helper/test-env.redis-isolation.test.ts",
      ],
      fileParallelism: false,
      maxWorkers: 1,
      coverage: {
        include: ["src/**/*.ts"],
        exclude: [
          "src/**/*.test.ts",
          "src/**/tests/**",
          "src/**/test-utils/**",
          "src/main.ts",
          "src/**/*.module.ts",
        ],
        thresholds: {
          statements: 80,
          branches: 70,
          functions: 80,
          lines: 80,
        },
      },
    },
  }),
);
