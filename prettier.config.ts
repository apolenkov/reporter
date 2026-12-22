// Configures Prettier for the whole repository (shared standard):
// width 100. Paths Prettier must not touch live in .prettierignore with reasons.
import type { Config } from "prettier";

const config: Config = {
  printWidth: 100,
};

export default config;
