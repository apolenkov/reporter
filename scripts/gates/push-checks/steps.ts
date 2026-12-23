// One source of the full push-check composition and shared check definitions.
// Both `check:full` and the safe fallback of `check:push` execute this list.
export interface CheckStep {
  readonly id: string;
  readonly command: string;
  readonly args: readonly string[];
  readonly phase: number;
  readonly env?: Readonly<Record<string, string>>;
  readonly skipReason?: string;
}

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

const fullStep = (id: string, script: string): CheckStep => ({
  id,
  command: "pnpm",
  args: [script],
  phase: 2,
});

export const FULL_CHECK_STEPS: readonly CheckStep[] = [
  // ls-lint lists the ignored folders once, at its start: a .turbo folder that turbo
  // creates later in a fresh clone would fail it. The format check only shares the wait.
  { ...fullStep("lint:ls-lint", "lint:ls-lint"), phase: 0 },
  { ...fullStep("format:check", "format:check"), phase: 0 },
  DB_GENERATE_STEP,
  fullStep("standards:check", "standards:check"),
  fullStep("lint:eslint", "lint:eslint"),
  fullStep("lint:structure", "lint:structure"),
  fullStep("lint:stylelint", "lint:stylelint"),
  fullStep("lint:runtime-node", "lint:runtime-node"),
  fullStep("lint:cleanliness", "lint:cleanliness"),
  fullStep("lint:knip", "lint:knip"),
  fullStep("layers", "layers"),
  fullStep("copies", "copies"),
  fullStep("typecheck", "typecheck"),
  fullStep("spec:check", "spec:check"),
  fullStep(AUDIT, AUDIT),
  fullStep(HISTORY_SCAN, HISTORY_SCAN),
  // Tests create temporary source probes, so they run after the read-only checks.
  { ...fullStep(TEST, TEST), phase: 3 },
  { ...fullStep(BUILD, BUILD), phase: 4 },
];

// A push leaves these to the one full run of a wave: the whole test suite, the build, the history scan and the audit.
const FULL_RUN_ONLY: ReadonlySet<string> = new Set([AUDIT, HISTORY_SCAN, TEST, BUILD]);
export const PUSH_STATIC_STEPS: readonly CheckStep[] = FULL_CHECK_STEPS.filter(
  (step) => !FULL_RUN_ONLY.has(step.id),
);
