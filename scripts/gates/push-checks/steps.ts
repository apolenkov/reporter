// One source of the full push-check composition and shared check definitions.
// Both `check:full` and the safe fallback of `check:push` execute this list.
export interface CheckStep {
  readonly id: string;
  readonly command: string;
  readonly args: readonly string[];
  readonly phase: number;
  readonly part?: string;
  readonly env?: Readonly<Record<string, string>>;
  readonly skipReason?: string;
}

// The full run goes in ordered parts, so a cheap failure shows in seconds and not
// behind the slow lint: quick holds the checks that measure seconds, lint the slow
// types and linters (at most 8 minutes: eslint is 427 s on the workstation), then
// tests and build, each its own part. A red part stops the parts after it, and
// `check:full --part <name>` runs one part alone. A push plan has no parts.
export const CHECK_PARTS = ["quick", "lint", "tests", "build"] as const;
export type CheckPart = (typeof CHECK_PARTS)[number];

export const MAX_PARALLEL_STEPS = 4;
export const ESLINT_NODE_OPTIONS = "--max-old-space-size=8192";
export const ESLINT_CACHE_LOCATION = "node_modules/.cache/eslint/";
export const ESLINT_FAST_ARGS = [
  "exec",
  "eslint",
  "--max-warnings",
  "0",
  "--no-warn-ignored",
  "--concurrency",
  "off",
  "--cache",
  "--cache-location",
  ESLINT_CACHE_LOCATION,
] as const;

export const DB_GENERATE_STEP: CheckStep = {
  id: "db:generate",
  command: "pnpm",
  args: ["exec", "turbo", "run", "db:generate", "--filter=@weeklyreport/api", "--concurrency=1"],
  phase: 1,
};

// Named once: the full list and the push list both use them.
const AUDIT = "audit:dependencies";
const HISTORY_SCAN = "scan:secrets";
const TEST = "test";
const BUILD = "build";

const fullStep = (id: string, script: string, part: CheckPart): CheckStep => ({
  id,
  command: "pnpm",
  args: [script],
  phase: 2,
  part,
});

export const FULL_CHECK_STEPS: readonly CheckStep[] = [
  // ls-lint lists the ignored folders once, at its start: a .turbo folder that turbo
  // creates later in a fresh clone would fail it. The format check only shares the wait.
  { ...fullStep("ls-lint", "ls-lint", "quick"), phase: 0 },
  { ...fullStep("format:check", "format:check", "quick"), phase: 0 },
  { ...DB_GENERATE_STEP, part: "quick" },
  fullStep("standards:verify", "standards:verify", "quick"),
  fullStep("lint:eslint", "lint:eslint", "lint"),
  fullStep("lint:structure", "lint:structure", "quick"),
  fullStep("lint:stylelint", "lint:stylelint", "quick"),
  fullStep("lint:runtime-node", "lint:runtime-node", "quick"),
  fullStep("lint:cleanliness", "lint:cleanliness", "quick"),
  fullStep("unused", "unused", "quick"),
  fullStep("layers", "layers", "lint"),
  fullStep("copies", "copies", "quick"),
  fullStep("typecheck", "typecheck", "lint"),
  fullStep("spec:check", "spec:check", "quick"),
  fullStep(AUDIT, AUDIT, "quick"),
  fullStep(HISTORY_SCAN, HISTORY_SCAN, "quick"),
  // Tests create temporary source probes, so they run after the read-only checks.
  { ...fullStep(TEST, TEST, "tests"), phase: 3 },
  { ...fullStep(BUILD, BUILD, "build"), phase: 4 },
];

/** The steps of one part, in the order of the full run. */
export const stepsOfPart = (part: CheckPart): readonly CheckStep[] =>
  FULL_CHECK_STEPS.filter((step) => step.part === part);

// A push runs as one quiet part, so its steps shed the part names of the full run:
// the runner then prints no part lines and the push output stays as it was.
const asPushStep = (step: CheckStep): CheckStep => {
  const copy = { ...step };
  if (copy.part !== undefined) Reflect.deleteProperty(copy, "part");
  return copy;
};

// A push leaves these to the one full run of a wave: the whole test suite, the build, the history scan and the audit.
const FULL_RUN_ONLY: ReadonlySet<string> = new Set([AUDIT, HISTORY_SCAN, TEST, BUILD]);
export const PUSH_STATIC_STEPS: readonly CheckStep[] = FULL_CHECK_STEPS.filter(
  (step) => !FULL_RUN_ONLY.has(step.id),
).map(asPushStep);

// Without a base branch a push runs the whole full set, partless and therefore quietly.
export const PUSH_FULL_STEPS: readonly CheckStep[] = FULL_CHECK_STEPS.map(asPushStep);
