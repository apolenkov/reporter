// What a push checks on this machine: a secret scan, linters, types, specifications and the tests of the affected
// packages. The full run (`check:full`, integration tests, browser, images) happens once per wave on this
// machine; GitHub CI is a manual backup.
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

function addAffectedDependents(
  packages: readonly WorkspacePackage[],
  affected: Set<string>,
): boolean {
  let grew = false;
  for (const pkg of packages) {
    const isDependent = pkg.dependencies.some((dependency) => affected.has(dependency));
    if (!affected.has(pkg.name) && isDependent) {
      affected.add(pkg.name);
      grew = true;
    }
  }
  return grew;
}

export const affectedPackagesFor = (
  changedFiles: readonly string[],
  packages: readonly WorkspacePackage[],
): readonly string[] => {
  const direct = new Set(directPackagesFor(changedFiles, packages));
  const affected = new Set(direct);
  let grew = true;
  while (grew) {
    grew = addAffectedDependents(packages, affected);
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

/**
 * Root tests belong to no package and read files all over the repository, sources included, so every push runs them.
 * A list of the files they read would go stale without anyone noticing.
 */
const ROOT_TESTS: readonly string[] = [
  "test:cleanliness",
  "test:operations",
  "test:eslint-rules",
  "test:e2e-setup",
  "test:push-checks",
];

const rootTestSteps: readonly CheckStep[] = [
  ...ROOT_TESTS.map((id) => ({ id, command: "pnpm", args: [id], phase: 3 })),
  {
    id: "test:prisma",
    command: "pnpm",
    args: ["exec", "vitest", "run", "--config", "vitest.prisma.config.ts"],
    phase: 3,
  },
];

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
      ...rootTestSteps,
    ],
  };
};
