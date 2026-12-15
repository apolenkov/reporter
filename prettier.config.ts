// Configures Prettier for the whole repository (workspace standard, TASK-1389):
// width 100. Paths Prettier must not touch live in .prettierignore with reasons.
import type { Config } from "prettier";

const config: Config = {
  printWidth: 100,
};

export default config;
