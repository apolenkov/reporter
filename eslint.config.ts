import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

import { boundaryConfig } from "./eslint-config/boundaries.ts";
import { budgetConfig } from "./eslint-config/budgets.ts";
import { coreConfig } from "./eslint-config/core.ts";
import { immutabilityConfig } from "./eslint-config/immutability.ts";
import { jsdocConfig } from "./eslint-config/jsdoc.ts";
import { localOutputIgnores } from "./eslint-config/local-output.ts";
import { nextConfig } from "./eslint-config/next.ts";
import { overrideConfig } from "./eslint-config/overrides.ts";
import { designConfig, rawDesignValueConfig } from "./eslint-config/rules/design.ts";
import { sonarjsConfig } from "./eslint-config/sonarjs.ts";
import { standardConfig, syntaxConfig, withColorBan } from "./eslint-config/standard.ts";
import { standardExceptionsConfig } from "./eslint-config/standard-exceptions.ts";
import { layoutTrees } from "./project-structure.config.ts";
import { layoutConfig } from "./standards/layout.ts";

export default defineConfig(
  {
    files: ["**/*.ts", "**/*.tsx"],
    extends: [...tseslint.configs.strictTypeChecked, ...tseslint.configs.stylisticTypeChecked],
  },
  ...withColorBan(coreConfig),
  localOutputIgnores,
  sonarjsConfig,
  jsdocConfig,
  nextConfig,
  designConfig,
  rawDesignValueConfig,
  ...boundaryConfig,
  ...withColorBan(immutabilityConfig),
  ...withColorBan(overrideConfig),
  ...standardConfig,
  ...standardExceptionsConfig,
  ...syntaxConfig,
  ...budgetConfig,
  // The folders of the profile; layoutTrees name every folder that the repository has.
  ...layoutConfig({ rootDir: import.meta.dirname, trees: layoutTrees }),
);
