// Rules of module dependencies for dependency-cruiser: layer boundaries of
// WeeklyReport (API modules, web slices, shared packages, tests and data).
import type { IConfiguration } from "dependency-cruiser";

import { standardLayerRules } from "./standards/layout.ts";

const API_MODULES = "^apps/api/src/modules/([^/]+)/";
const WEB_FEATURES = "^apps/web/src/features/([^/]+)/";

// Test helpers that the file name pattern of the standard does not know.
const TEST_HELPERS = String.raw`(?:-test-harness|\.test-support)\.tsx?$|(?:^|/)(?:test-utils|test-seams)/`;

type LayerRule = (typeof standardLayerRules)[number];

const withTestHelpers = (rule: LayerRule): LayerRule => {
  const testCode = (rule.from as { pathNot: string }).pathNot;
  return { ...rule, from: { pathNot: `${testCode}|${TEST_HELPERS}` } };
};

const config: IConfiguration = {
  forbidden: [
    ...standardLayerRules.map((rule) =>
      rule.name === "code-without-tests" ? withTestHelpers(rule) : rule,
    ),
    {
      name: "browser-components-without-node",
      severity: "error",
      comment: "Browser components take no Node core module.",
      from: { path: String.raw`\.browser\.tsx$` },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "tools-without-subjects",
      severity: "error",
      comment: "Shared packages do not depend on application code under apps/.",
      from: { path: "^(packages/shared|packages/ui|packages/report-persistence)/" },
      to: { path: "^apps/" },
    },
    {
      name: "subject-takes-own-and-tools",
      severity: "error",
      comment: "An API module imports only its own folder and public module barrels.",
      from: {
        path: API_MODULES,
        // Cross-module tests exercise internal adapters through test wiring.
        pathNot: String.raw`\.test\.ts$`,
      },
      to: {
        path: "^apps/api/src/modules/",
        pathNot: "^apps/api/src/modules/([^/]+/index\\.ts|$1/)",
      },
    },
    {
      name: "web-slice-takes-own-and-barrels",
      severity: "error",
      comment: "A web slice imports only its own folder and sibling public index/client barrels.",
      from: {
        path: WEB_FEATURES,
        // Cross-module tests exercise internal adapters through test wiring.
        pathNot: String.raw`\.test\.tsx?$|/tests/`,
      },
      to: {
        path: "^apps/web/src/features/",
        pathNot: "^apps/web/src/features/([^/]+/(index|client)\\.tsx?|$1/)",
      },
    },
    {
      name: "no-imported-tests",
      severity: "error",
      comment: "No module imports a test file, another test included.",
      from: {},
      to: { path: String.raw`\.(test|spec)\.(ts|tsx)$` },
    },
    {
      name: "data-without-processes",
      severity: "error",
      comment: "Seed/data modules do not spawn external processes.",
      from: {
        path: String.raw`(^|/)data/[^/]+\.ts$|-data\.ts$`,
      },
      to: { path: "^(node:)?child_process$" },
    },
  ],
  options: {
    // Type-only edges disappear at runtime and would introduce artificial cycles.
    tsPreCompilationDeps: false,
    tsConfig: { fileName: "tsconfig.base.json" },
    doNotFollow: { path: "node_modules" },
    exclude: {
      path: "(^|/)(node_modules|dist|coverage|\\.next|\\.turbo)(/|$)",
    },
  },
};

export default config;
