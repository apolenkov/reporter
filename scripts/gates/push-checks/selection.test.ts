import { readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

import {
  affectedPackagesFor,
  PROTECTED_DOCUMENTS,
  type PushPlan,
  type SelectionInput,
  selectPushPlan,
  type WorkspacePackage,
} from "./selection.ts";
import {
  ESLINT_CACHE_LOCATION,
  ESLINT_NODE_OPTIONS,
  FULL_CHECK_STEPS,
  PUSH_STATIC_STEPS,
} from "./steps.ts";

const packages: readonly WorkspacePackage[] = [
  {
    name: "@weeklyreport/api",
    dir: "apps/api",
    dependencies: [
      "@weeklyreport/migrator-runtime",
      "@weeklyreport/report-persistence",
      "@weeklyreport/shared",
    ],
    hasTestScript: true,
    fileReadingTests: [],
  },
  {
    name: "@weeklyreport/web",
    dir: "apps/web",
    dependencies: ["@weeklyreport/api", "@weeklyreport/shared", "@weeklyreport/ui"],
    hasTestScript: true,
    fileReadingTests: [],
  },
  {
    name: "@weeklyreport/migrator-runtime",
    dir: "packages/migrator-runtime",
    dependencies: [],
    hasTestScript: false,
    fileReadingTests: [],
  },
  {
    name: "@weeklyreport/report-persistence",
    dir: "packages/report-persistence",
    dependencies: ["@weeklyreport/shared"],
    hasTestScript: true,
    fileReadingTests: [],
  },
  {
    name: "@weeklyreport/shared",
    dir: "packages/shared",
    dependencies: ["@trpc/server", "zod"],
    hasTestScript: true,
    fileReadingTests: [],
  },
  {
    name: "@weeklyreport/ui",
    dir: "packages/ui",
    dependencies: ["react"],
    hasTestScript: false,
    fileReadingTests: [],
  },
];

const baseInput = (overrides: Partial<SelectionInput> = {}): SelectionInput => ({
  changedFiles: [],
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

const changedInput = (changedFiles: readonly string[]): SelectionInput =>
  baseInput({ changedFiles });

const testIds = (changedFiles: readonly string[]): readonly string[] =>
  fastPlan(selectPushPlan(changedInput(changedFiles)))
    .steps.filter((step) => step.id.startsWith("test:") && step.skipReason === undefined)
    .map((step) => step.id);

const TOOLING = [
  "test:cleanliness",
  "test:operations",
  "test:eslint-suppressions",
  "test:push-checks",
];

describe("affected-scope push selection", () => {
  test("web src changes run the static checks, the secret scan and related web tests only", () => {
    const plan = fastPlan(selectPushPlan(changedInput(["apps/web/src/app/auth/error/page.tsx"])));
    expect(plan.affectedPackages).toEqual(["@weeklyreport/web"]);
    expect(plan.directPackages).toEqual(["@weeklyreport/web"]);
    expect(plan.dependentPackages).toEqual([]);
    expect(plan.steps.map((step) => step.id)).toEqual([
      ...PUSH_STATIC_STEPS.map((step) => step.id),
      "secrets:commits",
      "test:changed:@weeklyreport/web",
      "test:dependents",
    ]);
    expect(plan.steps.find((step) => step.id === "secrets:commits")?.args).toEqual([
      "scripts/gates/secret-scan.ts",
      "--commits",
      "origin/main..HEAD",
    ]);
    const related = plan.steps.find((step) => step.id === "test:changed:@weeklyreport/web");
    expect(related?.args).toEqual(["--dir", "apps/web", "run", "test", "--changed", "origin/main"]);
    expect(plan.steps.find((step) => step.id === "test:dependents")?.skipReason).toBe(
      "no dependent packages",
    );
  });

  test("shared src changes keep dependent package tests complete", () => {
    const plan = fastPlan(selectPushPlan(changedInput(["packages/shared/src/index.ts"])));
    expect(plan.affectedPackages).toEqual([
      "@weeklyreport/api",
      "@weeklyreport/web",
      "@weeklyreport/report-persistence",
      "@weeklyreport/shared",
    ]);
    expect(plan.directPackages).toEqual(["@weeklyreport/shared"]);
    expect(plan.dependentPackages).toEqual([
      "@weeklyreport/api",
      "@weeklyreport/web",
      "@weeklyreport/report-persistence",
    ]);
    const related = plan.steps.find((step) => step.id === "test:changed:@weeklyreport/shared");
    expect(related?.args).toEqual([
      "--dir",
      "packages/shared",
      "run",
      "test",
      "--changed",
      "origin/main",
    ]);
    const dependents = plan.steps.find((step) => step.id === "test:dependents");
    expect(dependents?.skipReason).toBeUndefined();
    expect(dependents?.args).toEqual(expect.arrayContaining(["--filter=@weeklyreport/api"]));
    expect(dependents?.args).toEqual(expect.arrayContaining(["--filter=@weeklyreport/web"]));
    expect(dependents?.args).toEqual(
      expect.arrayContaining(["--filter=@weeklyreport/report-persistence"]),
    );
    expect(dependents?.args).not.toContain("--changed");
  });

  test("a package edited directly uses related tests even when shared changed", () => {
    const plan = fastPlan(
      selectPushPlan(
        changedInput([
          "packages/shared/src/index.ts",
          "apps/web/src/shared/ui/tabs/tab-count-pill.tsx",
        ]),
      ),
    );
    expect(plan.directPackages).toEqual(["@weeklyreport/web", "@weeklyreport/shared"]);
    expect(plan.dependentPackages).toEqual([
      "@weeklyreport/api",
      "@weeklyreport/report-persistence",
    ]);
    expect(plan.steps.some((step) => step.id === "test:changed:@weeklyreport/web")).toBe(true);
    expect(plan.steps.some((step) => step.id === "test:changed:@weeklyreport/shared")).toBe(true);
  });

  test.each([
    "openspec/changes/example/tasks.md",
    "openspec/specs/ci-merge-gate/spec.md",
    "docs/sdlc.md",
    "REVIEW.md",
    "pnpm-lock.yaml",
    "package.json",
  ])("%s runs no tests on push; the full run covers it", (path) => {
    expect(testIds([path])).toEqual([]);
  });

  test.each([
    "scripts/gates/secret-scan.ts",
    "deploy/helm/weeklyreport/values.yaml",
    "Dockerfile.web",
  ])("%s runs the root tooling tests", (path) => {
    expect(testIds([path])).toEqual(TOOLING);
  });

  test("every document read by checks runs the root tooling tests", () => {
    for (const path of PROTECTED_DOCUMENTS) expect(testIds([path])).toEqual(TOOLING);
  });

  test("end-to-end set-up and database files run their own tests", () => {
    expect(testIds(["e2e/setup/lane/prepare.ts"])).toEqual(["test:e2e-setup"]);
    expect(testIds(["prisma/schema.prisma"])).toEqual(["test:prisma"]);
  });

  test("a package file outside src runs that package's tests", () => {
    expect(testIds(["apps/web/next.config.ts"])).toEqual(["test:changed:@weeklyreport/web"]);
  });

  test("tests that open files run for any change of their package", () => {
    const withReaders = packages.map((pkg) =>
      pkg.name === "@weeklyreport/web"
        ? { ...pkg, fileReadingTests: ["src/styles/app.scroll-padding.test.ts"] }
        : pkg,
    );
    const stepsFor = (changedFiles: readonly string[]) =>
      fastPlan(selectPushPlan({ ...changedInput(changedFiles), packages: withReaders })).steps;
    for (const path of ["apps/web/src/styles/app.css", "apps/web/src/app/page.tsx"]) {
      expect(stepsFor([path]).find((step) => step.id === "test:files:@weeklyreport/web")).toEqual({
        id: "test:files:@weeklyreport/web",
        command: "pnpm",
        args: [
          "--dir",
          "apps/web",
          "exec",
          "vitest",
          "related",
          "src/styles/app.scroll-padding.test.ts",
          "--run",
        ],
        phase: 3,
      });
    }
    expect(
      stepsFor(["apps/api/src/index.ts"]).some((step) => step.id.startsWith("test:files:")),
    ).toBe(false);
  });

  test("a package README stays fast and marks its package", () => {
    const plan = fastPlan(selectPushPlan(changedInput(["apps/web/README.md"])));
    expect(plan.directPackages).toEqual(["@weeklyreport/web"]);
  });

  test("a direct package without tests reports the skipped test step", () => {
    const plan = fastPlan(selectPushPlan(changedInput(["packages/ui/src/lib/utils.ts"])));
    expect(plan.directPackages).toEqual(["@weeklyreport/ui"]);
    expect(plan.steps.find((step) => step.id === "test:changed:@weeklyreport/ui")?.skipReason).toBe(
      "package has no test script",
    );
  });

  test("deleted source paths still mark their package as affected", () => {
    const affected = affectedPackagesFor(["apps/web/src/old.ts"], packages);
    expect(affected).toEqual(["@weeklyreport/web"]);
  });
});

describe("full fallback reasons", () => {
  test.each([
    ["missing origin/main", baseInput({ originMainAvailable: false }), /origin\/main/u],
    [
      "git error",
      baseInput({ gitError: "no merge base" }),
      /git comparison failed: no merge base/u,
    ],
  ])("%s forces full checks", (_label, input, pattern) => {
    expect(fullReason(input)).toMatch(pattern);
  });
});

describe("single full check composition", () => {
  test("full steps retain every previous check", () => {
    expect(FULL_CHECK_STEPS.map((step) => step.id)).toEqual([
      "db:generate",
      "standards:check",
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
      "build",
    ]);
    expect(FULL_CHECK_STEPS.find((step) => step.id === "test")?.phase).toBe(3);
  });

  test("a push keeps every static check and leaves the rest to the full run", () => {
    const kept = new Set(PUSH_STATIC_STEPS.map((step) => step.id));
    const left = FULL_CHECK_STEPS.map((step) => step.id).filter((id) => !kept.has(id));
    expect(left).toEqual(["audit:dependencies", "scan:secrets", "test", "build"]);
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
