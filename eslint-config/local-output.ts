// Git-ignored local output. The folder rule of the shared standard sees every file, so ESLint skips
// what Git does not keep.
import { globalIgnores } from "eslint/config";

export const localOutputIgnores = globalIgnores([
  "output/**",
  "ci-reports/**",
  "apps/api/storage/**",
  "**/.logs/**",
  ".pnpm-store/**",
  ".idea/**",
  ".codegraph/**",
  ".superpowers/**",
  ".opencode/**",
  ".playwright-cli/**",
  ".playwright-mcp/**",
  ".devin/**",
  ".pi/goals/**",
  ".pi/subagents/**",
]);
