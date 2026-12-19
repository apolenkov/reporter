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

const fullStep = (id: string, script: string): CheckStep => ({
  id,
  command: "pnpm",
  args: [script],
  phase: 2,
});

export const FULL_CHECK_STEPS: readonly CheckStep[] = [
  DB_GENERATE_STEP,
  fullStep("standards:check", "standards:check"),
  fullStep("format:check", "format:check"),
  fullStep("lint:ls-lint", "lint:ls-lint"),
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
  fullStep("audit:dependencies", "audit:dependencies"),
  fullStep("scan:secrets", "scan:secrets"),
  // Tests create temporary source probes, so they run after the read-only checks.
  { ...fullStep("test", "test"), phase: 3 },
];
