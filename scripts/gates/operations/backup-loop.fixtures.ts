import assert from "node:assert/strict";
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// Shared stubs and runners for backup-loop test files; not a test file itself.
export const backupScript = resolve("deploy/postgres/backup-loop.sh");
export const backupHealthScript = resolve("deploy/postgres/backup-health.sh");
const fixtureCredential = "fixture-only";
/** Mode for the command stubs so the shell can run them. */
const EXECUTABLE_MODE = 0o755;
/** A stubbed backup run that outlives this is the retry loop spinning; the timeout fails it. */
const DEFAULT_SPAWN_TIMEOUT_MS = 500;
export const writerLock = ".backup-writer.lock";
export const fixtureRoots = new Set<string>();

export const removeFixtureRoots = (): void => {
  for (const root of fixtureRoots) {
    rmSync(root, { recursive: true, force: true });
  }
  fixtureRoots.clear();
};

interface CommandStub {
  readonly name: string;
  readonly body: string;
}

export const writeCommandStub = (
  bin: string,
  probeLog: string,
  { name, body }: CommandStub,
): void => {
  const file = join(bin, name);
  writeFileSync(file, `#!/bin/sh\nprintf '%s\\n' '${name}' >> '${probeLog}'\n${body}\n`);
  chmodSync(file, EXECUTABLE_MODE);
};

export interface BackupCommandStubs {
  readonly pgDump?: string;
  readonly sleep?: string;
  readonly additional?: Readonly<Record<string, string>>;
  readonly timeoutMs?: number;
}

const installCommandStubs = (
  bin: string,
  probeLog: string,
  commandStubs: BackupCommandStubs,
): void => {
  // If validation regresses, these stubs turn the retry loop into a hot loop;
  // the spawn timeout then makes that regression observable.
  writeCommandStub(bin, probeLog, { name: "pg_dump", body: commandStubs.pgDump ?? "exit 1" });
  writeCommandStub(bin, probeLog, { name: "sleep", body: commandStubs.sleep ?? "exit 0" });
  // Hosts such as macOS lack flock(1); a silent grant keeps call logs exact.
  // Tests that exercise the lock replace it through `additional`.
  writeFileSync(join(bin, "flock"), "#!/bin/sh\nexit 0\n");
  chmodSync(join(bin, "flock"), EXECUTABLE_MODE);
  for (const [name, body] of Object.entries(commandStubs.additional ?? {})) {
    writeCommandStub(bin, probeLog, { name, body });
  }
};

interface BackupPaths {
  readonly directory: string;
  readonly bin: string;
  readonly path: string;
}

const backupEnvironment =
  ({ directory, bin, path }: BackupPaths, overrides: NodeJS.ProcessEnv) =>
  (extraEnv: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv => ({
    ...process.env,
    PATH: `${bin}:${path}`,
    PGHOST: "postgres",
    PGUSER: "backup",
    PGPASSWORD: fixtureCredential,
    PGDATABASE: "weeklyreport",
    BACKUP_DIR: join(directory, "backups"),
    BACKUP_INTERVAL_SECONDS: "3600",
    BACKUP_RETENTION_DAYS: "14",
    ...overrides,
    ...extraEnv,
  });

export const createBackupFixture = (
  overrides: NodeJS.ProcessEnv,
  commandStubs: BackupCommandStubs,
): {
  directory: string;
  environment: (extraEnv?: NodeJS.ProcessEnv) => NodeJS.ProcessEnv;
  probeLog: string;
  timeoutMs: number;
} => {
  const directory = mkdtempSync(join(tmpdir(), "backup-loop-"));
  fixtureRoots.add(directory);
  const probeLog = join(directory, "probe.log");
  const bin = join(directory, "bin");
  mkdirSync(bin);
  const path = process.env.PATH;
  assert.ok(path);
  installCommandStubs(bin, probeLog, commandStubs);
  const environment = backupEnvironment({ directory, bin, path }, overrides);
  return {
    directory,
    environment,
    probeLog,
    timeoutMs: commandStubs.timeoutMs ?? DEFAULT_SPAWN_TIMEOUT_MS,
  };
};

export const runBackup = (
  overrides: NodeJS.ProcessEnv,
  commandStubs: BackupCommandStubs = {},
): {
  calls: string;
  directory: string;
  result: SpawnSyncReturns<string>;
  runAgain: (extraEnv?: NodeJS.ProcessEnv) => SpawnSyncReturns<string>;
} => {
  const { directory, environment, probeLog, timeoutMs } = createBackupFixture(
    overrides,
    commandStubs,
  );
  const runAgain = (extraEnv: NodeJS.ProcessEnv = {}) =>
    spawnSync("/bin/sh", [backupScript], {
      env: environment(extraEnv),
      encoding: "utf8",
      timeout: timeoutMs,
    });
  const result = runAgain();
  let calls = "";
  try {
    calls = readFileSync(probeLog, "utf8");
  } catch {
    // Validation should fail before any external command is called.
  }
  return { calls, directory, result, runAgain };
};

// The persistent writer lock is not a backup artifact.
export const backupEntries = (directory: string): string[] =>
  readdirSync(directory).filter((name) => name !== writerLock);

export const oneShot = {
  BACKUP_RUN_ONCE: "true",
  BACKUP_INTERVAL_SECONDS: undefined,
};

export const finiteDump = `for argument in "$@"; do
  case "$argument" in
    --file=*) output_file="$(printf '%s' "$argument" | sed 's/^--file=//')" ;;
  esac
done
printf '%s' "$BACKUP_PAYLOAD" > "$output_file"`;
