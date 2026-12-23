import { defineConfig } from "eslint/config";
import { projectStructurePlugin } from "eslint-plugin-project-structure";
import tseslint from "typescript-eslint";

import { boundaryConfig } from "./eslint-config/boundaries.ts";
import { coreConfig } from "./eslint-config/core.ts";
import { immutabilityConfig } from "./eslint-config/immutability.ts";
import { jsdocConfig } from "./eslint-config/jsdoc.ts";
import { nextConfig } from "./eslint-config/next.ts";
import { overrideConfig } from "./eslint-config/overrides.ts";
import { designConfig, rawDesignValueConfig } from "./eslint-config/rules/design.ts";
import { sonarjsConfig } from "./eslint-config/sonarjs.ts";
import { standardConfig } from "./eslint-config/standard.ts";
import { folderStructureConfig } from "./project-structure.config.ts";

export default defineConfig(
  {
    files: ["**/*.ts", "**/*.tsx"],
    extends: [...tseslint.configs.strictTypeChecked, ...tseslint.configs.stylisticTypeChecked],
  },
  ...coreConfig,
  sonarjsConfig,
  jsdocConfig,
  nextConfig,
  designConfig,
  rawDesignValueConfig,
  ...boundaryConfig,
  ...immutabilityConfig,
  ...overrideConfig,
  ...standardConfig,
  {
    // Folder structure is checked from the real filesystem by the plugin rule
    // below; TypeScript files keep the normal typescript-eslint parser here.
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "project-structure": projectStructurePlugin },
    rules: {
      "project-structure/folder-structure": ["error", folderStructureConfig],
    },
  },
);
