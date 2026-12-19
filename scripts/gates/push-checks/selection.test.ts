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

const changedInput = (changedFiles: readonly string[]): SelectionInput =>
  baseInput({ changedFiles, existingFiles: changedFiles });

describe("allowlisted fast branch push selection", () => {
  test("web src changes run related web tests only and all affected checks", () => {
    const changedFiles = [
      "apps/web/src/app/auth/error/page.tsx",
      "apps/web/src/shared/ui/tabs/tab-count-pill.tsx",
      "apps/web/src/app/monitoring/sentry-tunnel-quota.ts",
    ];
    const plan = fastPlan(selectPushPlan(changedInput(changedFiles)));
    expect(plan.affectedPackages).toEqual(["@weeklyreport/web"]);
    expect(plan.directPackages).toEqual(["@weeklyreport/web"]);
    expect(plan.dependentPackages).toEqual([]);
    expect(plan.steps.map((step) => step.id)).toEqual([
      "format:changed",
      "eslint:changed",
      "stylelint:changed",
      "typecheck:affected",
      "secrets:commits",
      "boundaries",
      "test:changed:@weeklyreport/web",
      "test:dependents",
    ]);
    expect(plan.steps[0]?.args).toEqual(expect.arrayContaining(changedFiles));
    expect(plan.steps[1]?.args).toEqual(expect.arrayContaining(changedFiles));
    expect(plan.steps[1]?.args).toEqual(
      expect.arrayContaining(["--concurrency", "off", "--cache"]),
    );
    expect(plan.steps[1]?.args).toEqual(expect.arrayContaining([ESLINT_CACHE_LOCATION]));
    expect(plan.steps[1]?.env?.NODE_OPTIONS).toBe(ESLINT_NODE_OPTIONS);
    expect(plan.steps[2]?.skipReason).toBe("no changed stylesheets");
    expect(plan.steps[3]?.args).toEqual(expect.arrayContaining(["--filter=@weeklyreport/web"]));
    expect(plan.steps[4]?.args).toEqual([
      "scripts/gates/secret-scan.ts",
      "--commits",
      "origin/main..HEAD",
    ]);
    expect(plan.steps[5]?.args).toEqual(["layers"]);
    const related = plan.steps[6];
    expect(related?.skipReason).toBeUndefined();
    expect(related?.args).toEqual(["--dir", "apps/web", "run", "test", "--changed", "origin/main"]);
    expect(plan.steps[7]?.skipReason).toBe("no dependent packages");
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
    expect(plan.steps.find((step) => step.id === "typecheck:affected")?.args).toEqual(
      expect.arrayContaining(["--filter=@weeklyreport/shared"]),
    );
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

  test("ordinary root documents stay fast without package tests", () => {
    const changedFiles = ["CHANGELOG.md", "CONTRIBUTING.md", "docs/sdlc.md", "docs/quick-start.md"];
    const plan = fastPlan(selectPushPlan(changedInput(changedFiles)));
    expect(plan.affectedPackages).toEqual([]);
    expect(plan.directPackages).toEqual([]);
    expect(plan.dependentPackages).toEqual([]);
    expect(plan.steps.find((step) => step.id === "typecheck:affected")?.skipReason).toBe(
      "no affected workspace packages",
    );
    expect(plan.steps.find((step) => step.id === "test:dependents")?.skipReason).toBe(
      "no dependent packages",
    );
    expect(plan.steps.find((step) => step.id === "format:changed")?.skipReason).toBeUndefined();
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
    ["push to main", baseInput({ targetIsMain: true }), /push targets main/u],
    ["missing origin/main", baseInput({ originMainAvailable: false }), /origin\/main/u],
    [
      "git error",
      baseInput({ gitError: "no merge base" }),
      /git comparison failed: no merge base/u,
    ],
  ])("%s forces full checks", (_label, input, pattern) => {
    expect(fullReason(input)).toMatch(pattern);
  });

  test.each([
    "apps/web/next.config.ts",
    "apps/web/postcss.config.json",
    "apps/api/stryker.config.json",
    "apps/web/tsconfig.json",
    "apps/web/vitest.config.ts",
    "packages/shared/package.json",
    "openspec/specs/ci-merge-gate/spec.md",
    "openspec/changes/example/tasks.md",
    "pnpm-lock.yaml",
    "prisma/schema.prisma",
    "scripts/gates/secret-scan.ts",
    "deploy/helm/weeklyreport/values.yaml",
    "SECURITY.md",
    "REVIEW.md",
    "docs/operations.md",
    "README.md",
    "README.ru.md",
    "deploy/helm/weeklyreport/README.md",
    "openspec/specs/README.md",
  ])("%s forces full checks with a printed path", (path) => {
    expect(fullReason(changedInput([path]))).toContain(path);
  });

  test("every document read by checks forces full checks", () => {
    for (const path of PROTECTED_DOCUMENTS) {
      expect(fullReason(changedInput([path]))).toContain(path);
    }
  });

  test("config and check fixtures with mixed src changes still force full", () => {
    expect(fullReason(changedInput(["apps/web/src/a.ts", "apps/web/next.config.ts"]))).toContain(
      "apps/web/next.config.ts",
    );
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
