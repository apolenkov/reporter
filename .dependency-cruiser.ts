// Rules of module dependencies for dependency-cruiser: layer boundaries of
// WeeklyReport (API modules, web slices, shared packages, tests and data).
import type { IConfiguration } from "dependency-cruiser";

const API_MODULES = "^apps/api/src/modules/([^/]+)/";
const WEB_FEATURES = "^apps/web/src/features/([^/]+)/";

const config: IConfiguration = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment: "Layers depend only on lower layers, so modules form no cycle.",
      from: {},
      to: { circular: true },
    },
    {
      name: "browser-without-node",
      severity: "error",
      comment: "Browser code takes no Node core module.",
      from: { path: String.raw`\.browser\.tsx?$` },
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
        pathNot: String.raw`\.(test|spec)\.(ts|tsx)$|/tests/`,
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
        pathNot: String.raw`\.(test|spec)\.(ts|tsx)$|/tests/|\/__fixtures__\/|\/fixtures\/|\/test-utils\/`,
      },
      to: {
        path: "^apps/web/src/features/",
        pathNot: "^apps/web/src/features/([^/]+/(index|client)\\.tsx?|$1/)",
      },
    },
    {
      name: "code-without-tests",
      severity: "error",
      comment: "Working code does not import a test.",
      from: { pathNot: String.raw`\.(test|spec)\.(ts|tsx)$` },
      to: { path: String.raw`\.(test|spec)\.(ts|tsx)$` },
    },
    {
      name: "data-without-processes",
      severity: "error",
      comment: "Seed/data modules do not spawn external processes.",
      from: {
        path: String.raw`(^|/)data/[^/]+\.ts$|-data\.ts$`,
        pathNot: String.raw`\.(test|spec)\.(ts|tsx)$`,
      },
      to: { path: "^(node:)?child_process$" },
    },
  ],
  options: {
    tsPreCompilationDeps: false,
    tsConfig: { fileName: "tsconfig.base.json" },
    doNotFollow: { path: "node_modules" },
    exclude: {
      path: "(^|/)(node_modules|dist|coverage|\\.next|\\.turbo|snapshots|fixtures)(/|$)",
    },
  },
};

export default config;
