import { defineConfig, mergeConfig } from "vitest/config";

import baseConfig from "../../vitest.base.config.ts";

// Mutation workers run only the pure suites of the status rule, generated cases included.
export default mergeConfig(
  baseConfig,
  defineConfig({
    test: {
      include: ["src/status/*.test.ts", "src/schemas/status/*.test.ts"],
    },
  }),
);
