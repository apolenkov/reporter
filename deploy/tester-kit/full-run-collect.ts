// Evidence collection around a reset, run by full-run.ts as the reset hooks.
import { closeSync, mkdirSync, openSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

import { capture, check, exit, output, pause, pipeline, run, say, warn } from "../shared/proc.ts";
import { env } from "../shared/secrets.ts";
import { NS, REPO } from "./env.ts";

const RESTART_ATTEMPTS = 60;
const COPY_WAIT = 2;

const kubectl = (args: string): string[] => ["-n", NS, ...args.split(" ")];

export const psql = (...args: string[]): string[] => [
  ...kubectl(
    "exec -i postgres-0 -- psql -U weeklyreport -d weeklyreport_e2e -v ON_ERROR_STOP=1 -Atq",
  ),
  ...args,
];

const CREATE_STATEMENTS = "CREATE EXTENSION IF NOT EXISTS pg_stat_statements";

// Statistics snapshot as one JSON document (statements, tables, indexes).
const SNAPSHOT_SQL = `SELECT json_build_object(
 'statements', (SELECT coalesce(json_agg(s), '[]') FROM (SELECT query, calls, total_exec_time, mean_exec_time, max_exec_time, rows,
    shared_blks_hit, shared_blks_read FROM pg_stat_statements WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())) s),
 'tables', (SELECT coalesce(json_agg(t), '[]') FROM (SELECT relname, seq_scan, seq_tup_read, idx_scan,
    (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM %I', relname), false, true, '')))[1]::text::int AS n_live_tup FROM pg_stat_user_tables) t),
 'indexes', (SELECT coalesce(json_agg(i), '[]') FROM (SELECT relname, indexrelname, idx_scan FROM pg_stat_user_indexes) i))`;

async function toFile(
  args: readonly string[],
  file: string,
  errors: "ignore" | "merge" | "inherit" = "inherit",
): Promise<number> {
  const descriptor = openSync(file, "w");
  const status = await run("kubectl", args, {
    stdout: descriptor,
    stderr: errors === "merge" ? descriptor : errors,
  });
  closeSync(descriptor);
  return status;
}

export { toFile as kubectlToFile };

// Read without an existence check first: a missing counter is segment zero.
function readSegment(file: string): number {
  try {
    return Number(readFileSync(file, "utf8"));
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return 0;
    }
    throw error;
  }
}

function nextSegment(runDirectory: string): string {
  const file = `${runDirectory}/.seg`;
  const previous = readSegment(file);
  writeFileSync(file, `${previous + 1}\n`);
  return String(previous).padStart(2, "0");
}

const restartCount = (): Promise<string> =>
  output("kubectl", [
    ...kubectl("get pod -l app.kubernetes.io/component=api -o"),
    'jsonpath={.items[0].status.containerStatuses[?(@.name=="api")].restartCount}',
  ]);

const inApi = (...command: string[]): string[] => [
  ...kubectl("exec deploy/api -c api --"),
  ...command,
];

async function restartApiContainer(): Promise<void> {
  const before = await restartCount();
  await run("kubectl", inApi("sh", "-c", "kill -TERM 1"));
  for (let attempt = 0; attempt < RESTART_ATTEMPTS; attempt += 1) {
    if ((await restartCount()) !== before) break;
    await pause(1);
  }
}

async function copyCoverage(target: string): Promise<void> {
  for (let attempt = 0; attempt < RESTART_ATTEMPTS; attempt += 1) {
    const archive = inApi("tar", "cf", "-", "-C", "/app/data/pdfs/cov", ".");
    const status = await pipeline(
      ["kubectl", archive, { stderr: "ignore" }],
      ["tar", ["xf", "-", "-C", target], { stderr: "ignore" }],
    );
    if (status === 0) break;
    await pause(COPY_WAIT);
  }
}

// Coverage is written when node exits: stop pid 1 gracefully, the container restarts in the same pod
// and keeps the emptyDir.
async function collectCoverage(target: string): Promise<void> {
  await restartApiContainer();
  await copyCoverage(target);
  await run("kubectl", inApi("sh", "-c", "rm -rf /app/data/pdfs/cov/*"));
}

/** Runs inside reset.ts before the api is stopped and the database is wiped. */
export async function hookPre(): Promise<void> {
  const runDirectory = env("WR_RUN_DIR");
  const segment = nextSegment(runDirectory);
  const directory = `${runDirectory}/segments`;
  const coverage = `${directory}/cov-${segment}`;
  mkdirSync(coverage, { recursive: true });
  await check("kubectl", psql("-c", CREATE_STATEMENTS), { stdout: "ignore" });
  const stats = `${directory}/stats-${segment}.json`;
  const status = await toFile(psql("-c", SNAPSHOT_SQL), stats);
  if (status !== 0) exit(status);
  await toFile(kubectl("logs deploy/api -c api"), `${directory}/api-${segment}.log`, "merge");
  // Plans of the heaviest statements on this segment's data, before the wipe.
  const explain = [
    "--experimental-strip-types",
    "scripts/full-run/explain.ts",
    `${directory}/explain-${segment}.json`,
  ];
  if ((await run("node", explain, { cwd: REPO })) !== 0) {
    warn(`explain failed for segment ${segment}`);
  }
  // Prometheus counters: the only record of HTTP routes the access log hides (2xx/3xx are not logged).
  const metrics =
    "fetch('http://localhost:3001/metrics').then(async r=>process.stdout.write(await r.text()))";
  await toFile(inApi("node", "-e", metrics), `${directory}/metrics-${segment}.txt`, "ignore");
  await collectCoverage(coverage);
  const files = readdirSync(coverage).filter((name) => !name.startsWith("."));
  say(`Segment ${segment} collected: ${files.length} coverage files`);
}

/** Runs inside reset.ts right after migrate and seed: the extension is dropped with the schema. */
export async function hookPost(): Promise<void> {
  const statements = [
    CREATE_STATEMENTS,
    "SELECT pg_stat_statements_reset()",
    "SELECT pg_stat_reset()",
  ].flatMap((statement) => ["-c", statement]);
  const result = await capture("kubectl", psql(...statements));
  if (result.status !== 0) exit(result.status);
}
