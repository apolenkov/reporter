// What a push checks on this machine: a secret scan, linters, types, specifications and the tests of the affected
// packages. The full set (`check:full`) runs once per wave on this machine; GitHub CI only runs what needs Docker or
// a database.
import { type CheckStep, PUSH_STATIC_STEPS } from "./steps.ts";

export interface WorkspacePackage {
  readonly name: string;
  readonly dir: string;
  readonly dependencies: readonly string[];
  readonly hasTestScript: boolean;
  /** Tests and test helpers, relative to the package, that read files the import graph cannot see. */
  readonly fileReadingTests: readonly string[];
}

export interface SelectionInput {
  readonly changedFiles: readonly string[];
  readonly originMainAvailable: boolean;
  readonly gitError?: string;
  readonly packages: readonly WorkspacePackage[];
}

export interface FullPlan {
  readonly kind: "full";
  readonly reason: string;
}

export interface FastPlan {
  readonly kind: "fast";
  readonly affectedPackages: readonly string[];
  readonly directPackages: readonly string[];
  readonly dependentPackages: readonly string[];
  readonly steps: readonly CheckStep[];
}

export type PushPlan = FullPlan | FastPlan;

export const PROTECTED_DOCUMENTS: readonly string[] = [
  "README.md",
  "docs/gitlab-ci.md",
  "docs/onboarding.md",
  "docs/onboarding-database.md",
  "docs/onboarding-environment.md",
  "docs/onboarding-openspec.md",
  "docs/operations-backups.md",
  "docs/operations-migrations.md",
  "docs/operations.md",
];

const SECRETS_ID = "secrets:commits";
const DEPENDENT_TESTS_ID = "test:dependents";

const packagesTouchedBy = (
  changedFiles: readonly string[],
  packages: readonly WorkspacePackage[],
): readonly WorkspacePackage[] =>
  packages.filter((pkg) =>
    changedFiles.some((path) => path === pkg.dir || path.startsWith(`${pkg.dir}/`)),
  );

export const directPackagesFor = (
  changedFiles: readonly string[],
  packages: readonly WorkspacePackage[],
): readonly string[] => packagesTouchedBy(changedFiles, packages).map((pkg) => pkg.name);

export const affectedPackagesFor = (
  changedFiles: readonly string[],
  packages: readonly WorkspacePackage[],
): readonly string[] => {
  const direct = new Set(directPackagesFor(changedFiles, packages));
  const affected = new Set(direct);
  let grew = true;
  while (grew) {
    grew = false;
    for (const pkg of packages) {
      const isDependent = pkg.dependencies.some((dependency) => affected.has(dependency));
      if (!affected.has(pkg.name) && isDependent) {
        affected.add(pkg.name);
        grew = true;
      }
    }
  }
  return packages.filter((pkg) => affected.has(pkg.name)).map((pkg) => pkg.name);
};

// Without a comparison with origin/main the affected packages are unknown, so everything runs here.
export const fullFallbackReason = (input: SelectionInput): string | undefined => {
  if (!input.originMainAvailable) return "origin/main is not available";
  if (input.gitError !== undefined) return `git comparison failed: ${input.gitError}`;
  return undefined;
};

const withSkip = (step: CheckStep, skipReason: string | undefined): CheckStep =>
  skipReason === undefined ? step : { ...step, skipReason };

const directTestSteps = (directPackages: readonly WorkspacePackage[]): readonly CheckStep[] =>
  directPackages.map((pkg) =>
    withSkip(
      {
        id: `test:changed:${pkg.name}`,
        command: "pnpm",
        args: ["--dir", pkg.dir, "run", "test", "--changed", "origin/main"],
        phase: 3,
      },
      pkg.hasTestScript ? undefined : "package has no test script",
    ),
  );

// `--changed` follows imports only, so tests that open files themselves always run.
const fileReadingTestSteps = (directPackages: readonly WorkspacePackage[]): readonly CheckStep[] =>
  directPackages
    .filter((pkg) => pkg.hasTestScript && pkg.fileReadingTests.length > 0)
    .map((pkg) => ({
      id: `test:files:${pkg.name}`,
      command: "pnpm",
      args: ["--dir", pkg.dir, "exec", "vitest", "related", ...pkg.fileReadingTests, "--run"],
      phase: 3,
    }));

const dependentTestStep = (dependentPackages: readonly string[]): CheckStep =>
  withSkip(
    {
      id: DEPENDENT_TESTS_ID,
      command: "pnpm",
      args: [
        "exec",
        "turbo",
        "run",
        "test",
        "--only",
        "--concurrency=2",
        ...dependentPackages.map((name) => `--filter=${name}`),
      ],
      phase: 3,
    },
    dependentPackages.length === 0 ? "no dependent packages" : undefined,
  );

interface RootSuite {
  readonly ids: readonly string[];
  readonly reads: (path: string) => boolean;
}

const startsWithAny = (path: string, prefixes: readonly string[]): boolean =>
  prefixes.some((prefix) => path.startsWith(prefix));

/** Root tests belong to no package; each runs when a change reaches what it reads. */
const ROOT_SUITES: readonly RootSuite[] = [
  {
    ids: ["test:cleanliness", "test:operations", "test:eslint-suppressions", "test:push-checks"],
    reads: (path) =>
      PROTECTED_DOCUMENTS.includes(path) ||
      startsWithAny(path, ["scripts/", "deploy/", ".github/", "Dockerfile", "eslint", "lefthook"]),
  },
  { ids: ["test:e2e-setup"], reads: (path) => path.startsWith("e2e/") },
];

const rootTestSteps = (changedFiles: readonly string[]): readonly CheckStep[] =>
  ROOT_SUITES.filter(({ reads }) => changedFiles.some((path) => reads(path))).flatMap(({ ids }) =>
    ids.map((id) => ({ id, command: "pnpm", args: [id], phase: 3 })),
  );

const prismaTestSteps = (changedFiles: readonly string[]): readonly CheckStep[] =>
  changedFiles.some((path) => startsWithAny(path, ["prisma/", "vitest.prisma"]))
    ? [
        {
          id: "test:prisma",
          command: "pnpm",
          args: ["exec", "vitest", "run", "--config", "vitest.prisma.config.ts"],
          phase: 3,
        },
      ]
    : [];

const SECRETS_STEP: CheckStep = {
  id: SECRETS_ID,
  command: "node",
  args: ["scripts/gates/secret-scan.ts", "--commits", "origin/main..HEAD"],
  phase: 2,
};

export const selectPushPlan = (input: SelectionInput): PushPlan => {
  const reason = fullFallbackReason(input);
  if (reason !== undefined) return { kind: "full", reason };
  const direct = packagesTouchedBy(input.changedFiles, input.packages);
  const directPackages = direct.map((pkg) => pkg.name);
  const affectedPackages = affectedPackagesFor(input.changedFiles, input.packages);
  const directSet = new Set(directPackages);
  const dependentPackages = affectedPackages.filter((name) => !directSet.has(name));
  return {
    kind: "fast",
    affectedPackages,
    directPackages,
    dependentPackages,
    // Tests create temporary source probes, so they run after the read-only checks.
    steps: [
      ...PUSH_STATIC_STEPS,
      SECRETS_STEP,
      ...directTestSteps(direct),
      ...fileReadingTestSteps(direct),
      dependentTestStep(dependentPackages),
      ...rootTestSteps(input.changedFiles),
      ...prismaTestSteps(input.changedFiles),
    ],
  };
};
