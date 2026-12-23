import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { type Cli, loadPasswords, parseCli } from "../config.ts";
import { matrix } from "../coverage.ts";
import { renderMarkdown } from "../report/report.ts";
import { readRoleOutputs } from "../report/role-outputs.ts";
import { type RoleResult, ROLES } from "../states/types.ts";
import { crawlRole, writeJson } from "../states/worker.ts";

function runChild(cli: Cli, name: string): Promise<void> {
  const { config } = cli;
  const args = [
    "--experimental-strip-types",
    import.meta.filename,
    ...["--role", name, "--url", config.url, "--out", config.out],
    ...["--widths", config.widths.join(","), "--secrets", cli.secrets],
    ...["--max-controls", String(config.maxControls)],
    ...["--max-pages", String(config.maxPages)],
    ...["--max-depth", String(config.maxDepth)],
    config.mode === "full" ? "--full" : "--quick",
    ...(cli.fixtureManifest ? ["--fixture-manifest", cli.fixtureManifest] : []),
    ...(config.allowSynthetic ? ["--synthetic"] : []),
    ...(cli.adminStateTabs ? ["--admin-state-tabs"] : []),
    ...(config.video ? [] : ["--no-video"]),
  ];
  return new Promise((resolve, reject) => {
    spawn(process.execPath, args, { stdio: "inherit" })
      .on("error", reject)
      .on("exit", (code) => {
        if (code === 0) resolve();
        else reject(new Error(`role ${name} exited with ${String(code)}`));
      });
  });
}

/** Runs the roles with at most `limit` children at once; the stand throttles by IP. */
async function runPool(cli: Cli): Promise<readonly PromiseSettledResult<void>[]> {
  const queue = [...cli.roles];
  const results: PromiseSettledResult<void>[] = [];
  const lane = async (): Promise<void> => {
    for (let name = queue.shift(); name !== undefined; name = queue.shift()) {
      results.push(...(await Promise.allSettled([runChild(cli, name)])));
    }
  };
  await Promise.all(Array.from({ length: cli.parallel }, lane));
  return results;
}

function childMode(cli: Cli, roleName: string): void {
  const role = ROLES.find((r) => r.name === roleName);
  const password = role ? loadPasswords(cli.secrets)[role.passwordKey] : undefined;
  if (!role || !password) throw new Error(`No role or password for ${roleName}`);
  const start = performance.now();
  const runs = crawlRole(cli.config, role, password);
  const result: RoleResult = {
    role: role.name,
    ms: Math.round(performance.now() - start),
    runs,
  };
  writeJson(join(cli.config.out, `role-${role.name}.json`), result);
}

const INCOMPLETE_KINDS: ReadonlySet<string> = new Set([
  "page-aborted",
  "session-lost",
  "rate-limited",
  "coverage-incomplete",
]);

/** A run that reports one of these kinds, or a page that errored, did not cover what it should. */
function hasCoverageGap(result: RoleResult): boolean {
  return result.runs.some(
    (run) =>
      run.findings.some((finding) => INCOMPLETE_KINDS.has(finding.kind)) ||
      run.pages.some((page) => page.completion === "error"),
  );
}

type ReportMeta = Parameters<typeof renderMarkdown>[0];

function writeReport(out: string, meta: ReportMeta, results: readonly RoleResult[]): void {
  writeJson(join(out, "report.json"), {
    ...meta,
    results,
    matrix: matrix(results),
  });
  writeFileSync(join(out, "report.md"), renderMarkdown(meta, results));
  console.log(`Report: ${join(out, "report.md")} (${meta.wallMs} ms)`);
}

async function parentMode(cli: Cli): Promise<void> {
  const { config } = cli;
  const started = new Date().toISOString();
  const start = performance.now();
  for (const role of cli.roles) rmSync(join(config.out, `role-${role}.json`), { force: true });
  const settled = await runPool(cli);
  const wallMs = Math.round(performance.now() - start);
  const { results, missing } = readRoleOutputs(config.out, cli.roles);
  const meta = {
    url: config.url,
    started,
    wallMs,
    parallel: cli.parallel,
    mode: config.mode,
    state: config.state,
    missing,
  };
  writeReport(config.out, meta, results);
  const failed = settled.filter((s) => s.status === "rejected");
  if (failed.length > 0 || missing.length > 0 || results.some(hasCoverageGap))
    throw new Error(
      `Incomplete crawl: ${failed.length} failed role process(es), ${missing.length} missing role output(s); see report`,
    );
}

const cli = parseCli(process.argv.slice(2));
mkdirSync(cli.config.out, { recursive: true });
if (cli.role) childMode(cli, cli.role);
else await parentMode(cli);
