import { readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

import {
  affectedPackagesFor,
  type PushPlan,
  type SelectionInput,
  selectPushPlan,
  type WorkspacePackage,
} from "./selection.ts";
import { ESLINT_CACHE_LOCATION, ESLINT_NODE_OPTIONS, FULL_CHECK_STEPS } from "./steps.ts";

const packages: readonly WorkspacePackage[] = [
  {
    name: "@weeklyreport/api",
    dir: "apps/api",
    dependencies: [
      "@weeklyreport/migrator-runtime",
      "@weeklyreport/report-persistence",
      "@weeklyreport/shared",
    ],
  },
  {
    name: "@weeklyreport/web",
    dir: "apps/web",
    dependencies: ["@weeklyreport/api", "@weeklyreport/shared", "@weeklyreport/ui"],
  },
  { name: "@weeklyreport/migrator-runtime", dir: "packages/migrator-runtime", dependencies: [] },
  {
    name: "@weeklyreport/report-persistence",
    dir: "packages/report-persistence",
    dependencies: ["@weeklyreport/shared"],
  },
  { name: "@weeklyreport/shared", dir: "packages/shared", dependencies: ["@trpc/server", "zod"] },
  { name: "@weeklyreport/ui", dir: "packages/ui", dependencies: ["react"] },
];

const baseInput = (overrides: Partial<SelectionInput> = {}): SelectionInput => ({
  changedFiles: [],
  existingFiles: [],
  targetIsMain: false,
  originMainAvailable: true,
  packages,
  ...overrides,
});

const fastPlan = (plan: PushPlan) => {
  if (plan.kind !== "fast") throw new Error(`expected fast plan, got full: ${plan.reason}`);
  return plan;
};

const fullReason = (input: SelectionInput): string => {
  const plan = selectPushPlan(input);
  if (plan.kind !== "full") throw new Error("expected full plan");
  return plan.reason;
};

describe("fast branch push selection", () => {
  test("markdown changes in packages run changed checks and affected dependents", () => {
    const changedFiles = [
      "apps/web/notes/one.md",
      "apps/web/notes/two.md",
      "apps/web/notes/three.md",
      "packages/shared/README.md",
    ];
    const plan = fastPlan(selectPushPlan(baseInput({ changedFiles, existingFiles: changedFiles })));
    expect(plan.affectedPackages).toEqual([
      "@weeklyreport/api",
      "@weeklyreport/web",
      "@weeklyreport/report-persistence",
      "@weeklyreport/shared",
    ]);
    expect(plan.steps.map((step) => step.id)).toEqual([
      "format:changed",
      "eslint:changed",
      "stylelint:changed",
      "typecheck:affected",
      "secrets:commits",
      "boundaries",
      "test:affected",
    ]);
    expect(plan.steps[0]?.args).toEqual(expect.arrayContaining(changedFiles));
    expect(plan.steps[1]?.skipReason).toBe("no changed script files");
    expect(plan.steps[2]?.skipReason).toBe("no changed stylesheets");
    const typecheck = plan.steps[3];
    expect(typecheck?.skipReason).toBeUndefined();
    expect(typecheck?.args).toEqual(
      expect.arrayContaining([
        "--filter=@weeklyreport/api",
        "--filter=@weeklyreport/web",
        "--filter=@weeklyreport/report-persistence",
        "--filter=@weeklyreport/shared",
      ]),
    );
    expect(plan.steps[4]?.args).toEqual([
      "scripts/gates/secret-scan.ts",
      "--commits",
      "origin/main..HEAD",
    ]);
    expect(plan.steps[5]?.args).toEqual(["layers"]);
    const tests = plan.steps[6];
    expect(tests?.skipReason).toBeUndefined();
    expect(tests?.phase).toBe(3);
    expect(tests?.args).toEqual(
      expect.arrayContaining([
        "--filter=@weeklyreport/api",
        "--filter=@weeklyreport/web",
        "--filter=@weeklyreport/report-persistence",
        "--filter=@weeklyreport/shared",
      ]),
    );
  });

  test("code changes lint only changed files and include dependent packages", () => {
    const changedFiles = ["packages/shared/src/index.ts"];
    const plan = fastPlan(selectPushPlan(baseInput({ changedFiles, existingFiles: changedFiles })));
    expect(plan.affectedPackages).toContain("@weeklyreport/shared");
    expect(plan.affectedPackages).toContain("@weeklyreport/api");
    expect(plan.affectedPackages).toContain("@weeklyreport/web");
    expect(plan.affectedPackages).toContain("@weeklyreport/report-persistence");
    expect(plan.affectedPackages).not.toContain("@weeklyreport/ui");
    const eslint = plan.steps.find((step) => step.id === "eslint:changed");
    expect(eslint?.skipReason).toBeUndefined();
    expect(eslint?.args).toEqual(expect.arrayContaining(["--concurrency", "off"]));
    expect(eslint?.args).toEqual(expect.arrayContaining(["--cache"]));
    expect(eslint?.args).toEqual(expect.arrayContaining([ESLINT_CACHE_LOCATION]));
    expect(eslint?.env?.NODE_OPTIONS).toBe(ESLINT_NODE_OPTIONS);
    expect(eslint?.args).toContain("packages/shared/src/index.ts");
  });

  test("root documents stay on the fast path and report skipped package steps", () => {
    const changedFiles = ["README.md", "docs/sdlc.md"];
    const plan = fastPlan(selectPushPlan(baseInput({ changedFiles, existingFiles: changedFiles })));
    expect(plan.affectedPackages).toEqual([]);
    expect(plan.steps.find((step) => step.id === "typecheck:affected")?.skipReason).toBe(
      "no affected workspace packages",
    );
    expect(plan.steps.find((step) => step.id === "test:affected")?.skipReason).toBe(
      "no affected workspace packages",
    );
    expect(plan.steps.find((step) => step.id === "format:changed")?.skipReason).toBeUndefined();
    expect(plan.steps.find((step) => step.id === "secrets:commits")?.skipReason).toBeUndefined();
    expect(plan.steps.find((step) => step.id === "boundaries")?.skipReason).toBeUndefined();
  });

  test("deleted files still mark their package as affected", () => {
    const affected = affectedPackagesFor(["apps/web/src/old.ts"], packages);
    expect(affected).toContain("@weeklyreport/web");
  });
});

describe("full fallback reasons", () => {
  test.each([
    ["push to main", baseInput({ targetIsMain: true }), /push targets main/u],
    [
      "missing origin/main",
      baseInput({ originMainAvailable: false }),
      /origin\/main is not available/u,
    ],
    [
      "git error",
      baseInput({ gitError: "no merge base" }),
      /git comparison failed: no merge base/u,
    ],
    [
      "lockfile",
      baseInput({ changedFiles: ["pnpm-lock.yaml"], existingFiles: ["pnpm-lock.yaml"] }),
      /lockfile: pnpm-lock\.yaml/u,
    ],
    [
      "root config",
      baseInput({ changedFiles: ["turbo.json"], existingFiles: ["turbo.json"] }),
      /configuration: turbo\.json/u,
    ],
    [
      "package config",
      baseInput({
        changedFiles: ["packages/shared/package.json"],
        existingFiles: ["packages/shared/package.json"],
      }),
      /configuration: packages\/shared\/package\.json/u,
    ],
    [
      "database schema",
      baseInput({
        changedFiles: ["prisma/schema.prisma"],
        existingFiles: ["prisma/schema.prisma"],
      }),
      /database schema: prisma\/schema\.prisma/u,
    ],
    [
      "check script",
      baseInput({
        changedFiles: ["scripts/gates/secret-scan.ts"],
        existingFiles: ["scripts/gates/secret-scan.ts"],
      }),
      /check definition: scripts\/gates\/secret-scan\.ts/u,
    ],
    [
      "eslint config",
      baseInput({
        changedFiles: ["eslint-config/core.ts"],
        existingFiles: ["eslint-config/core.ts"],
      }),
      /check definition: eslint-config\/core\.ts/u,
    ],
    [
      "root script outside packages",
      baseInput({
        changedFiles: ["scripts/build-images.ts"],
        existingFiles: ["scripts/build-images.ts"],
      }),
      /changed paths outside workspace packages: scripts\/build-images\.ts/u,
    ],
    [
      "nested tsconfig",
      baseInput({
        changedFiles: ["apps/web/tsconfig.json"],
        existingFiles: ["apps/web/tsconfig.json"],
      }),
      /configuration: apps\/web\/tsconfig\.json/u,
    ],
  ])("%s forces full checks", (_label, input, pattern) => {
    expect(fullReason(input)).toMatch(pattern);
  });
});

describe("single full check composition", () => {
  test("full steps retain every previous check", () => {
    expect(FULL_CHECK_STEPS.map((step) => step.id)).toEqual([
      "db:generate",
      "format:check",
      "lint:ls-lint",
      "lint:eslint",
      "lint:structure",
      "lint:stylelint",
      "lint:runtime-node",
      "lint:cleanliness",
      "lint:knip",
      "layers",
      "copies",
      "typecheck",
      "spec:check",
      "audit:dependencies",
      "scan:secrets",
      "test",
    ]);
    expect(FULL_CHECK_STEPS.find((step) => step.id === "test")?.phase).toBe(3);
  });

  test("package scripts share the runner and keep the lint guardrails", () => {
    const manifest = JSON.parse(
      readFileSync(new URL("../../../package.json", import.meta.url), "utf8"),
    ) as { readonly scripts: Readonly<Record<string, string>> };
    expect(manifest.scripts["check:push"]).toBe(
      "node --import tsx scripts/gates/push-checks/check-push.ts",
    );
    expect(manifest.scripts["check:full"]).toBe(
      "node --import tsx scripts/gates/push-checks/check-push.ts --full",
    );
    const eslint = manifest.scripts["lint:eslint"] ?? "";
    expect(eslint).toContain(`NODE_OPTIONS=${ESLINT_NODE_OPTIONS}`);
    expect(eslint).toContain("--concurrency off");
    expect(eslint).toContain("--cache");
    expect(eslint).toContain(ESLINT_CACHE_LOCATION);
  });
});
