import { type Call, createStand } from "./tester-kit-stand.fixtures.ts";

// External tools of full-run.ts. Sibling scripts are recorded and skipped; only
// the reset hooks re-enter full-run.ts on the real Node, with the same PATH.
const NODE = `case "$1" in
  */full-run.ts) exec "${process.execPath}" "$@" ;;
  */reset.ts)
    bump reset
    rec reset-env "$WR_PRE_RESET_HOOK" "$WR_POST_RESET_HOOK" "$WR_RUN_DIR" "$WR_TESTER_LOCK_OWNER"
    if [ -n "$RUN_HOOKS" ]; then /bin/sh -c "$WR_PRE_RESET_HOOK" && /bin/sh -c "$WR_POST_RESET_HOOK" || exit 1; fi
    if [ "$n" = "\${FAIL_RESET:-0}" ]; then exit 6; fi ;;
  */start.ts) [ -n "$KEEP_OFF" ] || : > "$ROOT/started"; exit "\${START_STATUS:-0}" ;;
  */walk.ts) rec walk-env "$WR_PRE_RESET_HOOK"; exit "\${WALK_STATUS:-0}" ;;
  */dogfood.ts) exit "\${DOGFOOD_STATUS:-0}" ;;
  --experimental-strip-types)
    case "$2" in
      scripts/ui-crawl/report/scenario.ts)
        owner=""; [ -f "$STATE_DIR/mutation.lock/owner" ] && owner=$(/bin/cat "$STATE_DIR/mutation.lock/owner")
        rec scenario-env "$PWD" "$owner" "$PPID"
        echo "scenario output"
        if [ -n "$TERMINATE" ]; then kill -TERM "$PPID"; /bin/sleep 1; fi
        exit "\${SCENARIO_STATUS:-0}" ;;
      scripts/full-run/analyze.ts) rec analyze-env "$PWD" "$WR_PRE_RESET_HOOK"; exit "\${ANALYZE_STATUS:-0}" ;;
      scripts/full-run/explain.ts) exit "\${EXPLAIN_STATUS:-0}" ;;
      *) unexpected "$@" ;;
    esac ;;
  *) unexpected "$@" ;;
esac`;

const KUBECTL = `case "$*" in
  "config current-context") echo "\${CONTEXT:-orbstack}" ;;
  *"SHOW shared_preload_libraries"*)
    if [ -z "$COLLECTION_OFF" ] || [ -f "$ROOT/started" ]; then echo "pg_stat_statements,auto_explain"; fi ;;
  *"printenv NODE_V8_COVERAGE"*) exit "\${COVERAGE_STATUS:-0}" ;;
  *"get deploy/api"*) printf '%s' "$IMAGE" ;;
  "--context=orbstack -n wr-tester exec deploy/api -- node -e"*) exit "\${GUARD_STATUS:-0}" ;;
  *"pg_stat_statements_reset"*) exit "\${HOOK_POST_STATUS:-0}" ;;
  *"json_build_object"*) echo '{"statements":[]}'; exit "\${STATS_STATUS:-0}" ;;
  *"pg_rotate_logfile"*|*"CREATE EXTENSION"*) ;;
  *"restartCount"*)
    bump restart
    if [ "$n" -gt "\${RESTART_AFTER:-1}" ]; then printf 1; else printf 0; fi ;;
  *"kill -TERM 1"*|*"rm -rf /app/data/pdfs/cov"*) ;;
  *"tar cf - -C /app/data/pdfs/cov ."*) echo archive ;;
  *"localhost:3001/metrics"*) echo "metric 1" ;;
  *"wr-run.log"*) echo "run log"; echo hidden >&2 ;;
  *" logs "*) echo "log $4"; echo "log error" >&2; exit "\${LOGS_STATUS:-0}" ;;
  *) unexpected "$@" ;;
esac`;

export function createFullRunStand(): {
  root: string;
  bin: string;
  state: string;
  stub: (name: string, body: string) => void;
  run: (
    script: string,
    args?: readonly string[],
    environment?: Record<string, string>,
  ) => {
    calls: Call[];
    pid: number;
    output: (string | null)[];
    stdout: string;
    stderr: string;
    status: number | null;
    signal: NodeJS.Signals | null;
    error?: Error;
  };
  remove: () => void;
} {
  const stand = createStand();
  stand.stub("node", NODE);
  stand.stub("kubectl", KUBECTL);
  stand.stub(
    "memory_pressure",
    `bump memory
free=45; [ "$n" -le "\${LOW_MEMORY:-0}" ] && free=9
echo "System-wide memory free percentage: $free%"`,
  );
  stand.stub(
    "curl",
    `bump curl
if [ "$n" -gt "\${UNHEALTHY:-0}" ]; then printf 200; else printf 503; fi`,
  );
  stand.stub("tee", 'exec /usr/bin/tee "$@"');
  stand.stub(
    "tar",
    `/bin/cat > /dev/null
bump tar
[ "$n" -gt "\${TAR_FAILS:-0}" ] || exit 2
: > "$4/coverage-1.json"; : > "$4/.hidden"`,
  );
  stand.stub(
    "pnpm",
    `rec pnpm-env "$PWD" "$WR_PRE_RESET_HOOK"; echo "[]"; exit "\${PNPM_STATUS:-0}"`,
  );
  return stand;
}

// One readable line per external step, in the order they ran.
export function steps(calls: readonly Call[], run: string): string[] {
  return calls.flatMap(([name, ...args]) => {
    const line = args.join(" ").replaceAll(run, "RUN");
    if (name === "node") {
      return [line.replace(/^.*\/deploy\/tester-kit\//u, "")];
    }
    if (name === "sleep") return [`sleep ${line}`];
    if (name === "memory_pressure" || name === "curl") return [name];
    if (name === "pnpm") return [`pnpm ${line}`];
    return [];
  });
}
