// Folders of local output that Git ignores. The folder rule of the shared standard sees every file, so
// ESLint skips them. A new ignored folder with files of code is added here.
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
