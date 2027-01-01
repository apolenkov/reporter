import assert from "node:assert/strict";
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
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

export const backupPairScript = resolve("deploy/postgres/backup-pair.sh");
export const restorePairScript = resolve("deploy/postgres/restore-pair.sh");
export const backupDockerfile = resolve("deploy/postgres/Dockerfile.backup");
export const writerLock = ".backup-writer.lock";

const EXECUTABLE_MODE = 0o755;
const DEFAULT_TIMEOUT_MS = 15_000;
const credentialEnvKey = ["PG", "PASSWORD"].join("");

const fixtureRoots = new Set<string>();

export const removeFixtureRoots = (): void => {
  for (const root of fixtureRoots) {
    rmSync(root, { recursive: true, force: true });
  }
  fixtureRoots.clear();
};

export const createTempDir = (prefix: string): string => {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  fixtureRoots.add(dir);
  return dir;
};

export const sha256Hex = (data: string | Buffer): string =>
  createHash("sha256").update(data).digest("hex");

export const writeStub = (bin: string, name: string, body: string): void => {
  const file = join(bin, name);
  writeFileSync(file, `#!/bin/sh\n${body}\n`);
  chmodSync(file, EXECUTABLE_MODE);
};

export const pairEntries = (backupDir: string): string[] =>
  readdirSync(backupDir).filter((name) => name !== writerLock);

export const dumpWriterStub = (probeLog: string, exitCode = 0): string => `
printf '%s\\n' 'pg_dump' >> '${probeLog}'
for argument in "$@"; do
  case "$argument" in
    --file=*) output_file="$(printf '%s' "$argument" | sed 's/^--file=//')" ;;
  esac
done
if [ "${String(exitCode)}" -eq 0 ]; then
  printf '%s' "\${DUMP_PAYLOAD:-fixture-dump}" > "$output_file"
fi
exit ${String(exitCode)}`;

const listRestoreStub = (probeLog: string): string => `
printf '%s\\n' "$*" >> '${probeLog}'
if [ "$1" = "--list" ] && [ "\${FAIL_ARCHIVE_LIST:-}" = "yes" ]; then
  exit 1
fi
exit 0`;

export interface PairFixture {
  readonly root: string;
  readonly bin: string;
  readonly pdfDir: string;
  readonly backupDir: string;
  readonly probeLog: string;
  readonly secret: string;
  readonly baseEnv: NodeJS.ProcessEnv;
}

const buildBaseEnv = (paths: {
  readonly bin: string;
  readonly path: string;
  readonly secret: string;
  readonly pdfDir: string;
  readonly backupDir: string;
}): NodeJS.ProcessEnv => ({
  ...process.env,
  PATH: `${paths.bin}:${paths.path}`,
  PGHOST: "db.example.com",
  PGPORT: "5432",
  PGUSER: "backup-user",
  [credentialEnvKey]: paths.secret,
  PGDATABASE: "weeklyreport_test",
  PAIR_WRITERS_STOPPED: "yes",
  PDF_DIR: paths.pdfDir,
  BACKUP_DIR: paths.backupDir,
  BACKUP_RETENTION_DAYS: "14",
  RESTORE_ENVIRONMENT: "test",
  CONFIRM_RESTORE_TARGET: "test|db.example.com|5432|weeklyreport_test",
  RESTORE_CONSENT: "restore the target database",
  PG_DUMP_BIN: join(paths.bin, "pg_dump"),
  PG_RESTORE_BIN: join(paths.bin, "pg_restore"),
});

export const createPairFixture = (
  options: {
    readonly dumpBody?: string;
    readonly flockBody?: string;
    readonly restoreBody?: string;
  } = {},
): PairFixture => {
  const root = createTempDir("backup-pair-");
  const bin = join(root, "bin");
  const pdfDir = join(root, "pdfs");
  const backupDir = join(root, "backups");
  const probeLog = join(root, "probe.log");
  mkdirSync(bin);
  mkdirSync(pdfDir);
  mkdirSync(backupDir);

  const secret = randomUUID();
  writeStub(bin, "flock", options.flockBody ?? "exit 0");
  writeStub(bin, "pg_dump", options.dumpBody ?? dumpWriterStub(probeLog));
  writeStub(bin, "pg_restore", options.restoreBody ?? listRestoreStub(probeLog));

  const path = process.env.PATH;
  assert.ok(path);

  const baseEnv = buildBaseEnv({ bin, path, secret, pdfDir, backupDir });
  return { root, bin, pdfDir, backupDir, probeLog, secret, baseEnv };
};

export const runBackupPair = (
  fixture: PairFixture,
  overrides: NodeJS.ProcessEnv = {},
): SpawnSyncReturns<string> =>
  spawnSync("/bin/sh", [backupPairScript], {
    env: { ...fixture.baseEnv, ...overrides },
    encoding: "utf8",
    timeout: DEFAULT_TIMEOUT_MS,
  });

export const runRestorePair = (
  fixture: PairFixture,
  bundleDir: string,
  overrides: NodeJS.ProcessEnv = {},
): SpawnSyncReturns<string> =>
  spawnSync("/bin/sh", [restorePairScript, bundleDir], {
    env: { ...fixture.baseEnv, ...overrides },
    encoding: "utf8",
    timeout: DEFAULT_TIMEOUT_MS,
  });

export const readProbeLines = (probeLog: string): string[] => {
  try {
    return readFileSync(probeLog, "utf8").trim().split("\n").filter(Boolean);
  } catch {
    return [];
  }
};
