import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { linkSync, mkdirSync, readFileSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, test } from "vitest";

import {
  backupDockerfile,
  backupPairScript,
  createPairFixture,
  dumpWriterStub,
  pairEntries,
  readProbeLines,
  removeFixtureRoots,
  restorePairScript,
  runBackupPair,
  sha256Hex,
  writerLock,
  writeStub,
} from "./backup-pair.fixtures.ts";

afterEach(removeFixtureRoots);

const parseManifest = (content: string): Map<string, string> => {
  const entries = new Map<string, string>();
  for (const line of content.trim().split("\n")) {
    const idx = line.indexOf("=");
    assert.ok(idx > 0, `invalid manifest line: ${line}`);
    entries.set(line.slice(0, idx), line.slice(idx + 1));
  }
  return entries;
};

test("pair scripts are executable and baked into Dockerfile.backup without dropping existing copy", () => {
  assert.notEqual(statSync(backupPairScript).mode & 0o111, 0);
  assert.notEqual(statSync(restorePairScript).mode & 0o111, 0);
  const dockerfile = readFileSync(backupDockerfile, "utf8");
  assert.match(
    dockerfile,
    /COPY backup-loop\.sh backup-health\.sh restore\.sh \/usr\/local\/bin\//u,
  );
  assert.match(dockerfile, /COPY backup-pair\.sh restore-pair\.sh \/usr\/local\/bin\//u);
  assert.match(dockerfile, /\/usr\/local\/bin\/backup-pair\.sh/u);
  assert.match(dockerfile, /\/usr\/local\/bin\/restore-pair\.sh/u);
});

test("rejects missing required variables, invalid retention, invalid port, and missing PDF_DIR", () => {
  const fixture = createPairFixture();
  for (const overrides of [
    { PGHOST: "" },
    { PDF_DIR: "" },
    { PDF_DIR: join(fixture.root, "missing-pdfs") },
    { BACKUP_RETENTION_DAYS: "0" },
    { BACKUP_RETENTION_DAYS: "abc" },
    { BACKUP_RETENTION_DAYS: "1234567890" },
    { PGPORT: "70000" },
  ]) {
    const result = runBackupPair(fixture, overrides);
    assert.notEqual(result.status, 0);
    assert.deepEqual(readProbeLines(fixture.probeLog), []);
    assert.deepEqual(pairEntries(fixture.backupDir), []);
  }
});

test("held writer lock exits 75 before dumping or touching backup dir", () => {
  const fixture = createPairFixture({
    flockBody: "exit 1",
  });
  const result = runBackupPair(fixture);
  assert.equal(result.status, 75, result.stderr);
  assert.match(result.stdout, /another backup writer holds/u);
  assert.deepEqual(readProbeLines(fixture.probeLog), []);
  assert.deepEqual(pairEntries(fixture.backupDir), []);
});

test("sweeps abandoned partial bundles and publishes an atomic private pair bundle", () => {
  const fixture = createPairFixture();
  const abandoned = join(fixture.backupDir, "weeklyreport-pair-20260101T000000Z.partial.stale1");
  mkdirSync(abandoned);
  writeFileSync(join(abandoned, "database.dump"), "incomplete");

  const nestedDir = join(fixture.pdfDir, "2026", "week-01");
  mkdirSync(nestedDir, { recursive: true });
  writeFileSync(join(fixture.pdfDir, "summary.pdf"), "pdf-summary-content");
  writeFileSync(join(nestedDir, "team.pdf"), "pdf-team-content");

  const result = runBackupPair(fixture, { DUMP_PAYLOAD: "fixture-db-payload" });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.ok(!(result.stdout + result.stderr).includes(fixture.secret));

  const entries = pairEntries(fixture.backupDir);
  assert.equal(entries.length, 1);
  const bundleName = entries[0] ?? "";
  assert.match(bundleName, /^weeklyreport-pair-.*-[A-Za-z0-9]+$/u);
  assert.doesNotMatch(bundleName, /\.partial/u);

  const bundleDir = join(fixture.backupDir, bundleName);
  assert.equal(statSync(bundleDir).mode & 0o777, 0o700);
  for (const name of ["database.dump", "pdfs.tar.gz", "manifest.env", "manifest.sha256"]) {
    assert.equal(statSync(join(bundleDir, name)).mode & 0o777, 0o600, name);
  }

  const dbBytes = readFileSync(join(bundleDir, "database.dump"));
  const pdfBytes = readFileSync(join(bundleDir, "pdfs.tar.gz"));
  const manifestRaw = readFileSync(join(bundleDir, "manifest.env"), "utf8");
  assert.ok(!manifestRaw.includes(fixture.secret));
  const manifest = parseManifest(manifestRaw);

  assert.equal(manifest.get("FORMAT_VERSION"), "1");
  assert.equal(manifest.get("DATABASE"), "weeklyreport_test");
  assert.equal(manifest.get("DB_FILE"), "database.dump");
  assert.equal(manifest.get("PDF_FILE"), "pdfs.tar.gz");
  assert.equal(manifest.get("DB_SHA256"), sha256Hex(dbBytes));
  assert.equal(manifest.get("PDF_SHA256"), sha256Hex(pdfBytes));
  assert.equal(manifest.get("DB_BYTES"), String(dbBytes.byteLength));
  assert.equal(manifest.get("PDF_BYTES"), String(pdfBytes.byteLength));
  assert.equal(manifest.get("PDF_FILE_COUNT"), "2");

  const expectedSha = `${sha256Hex(dbBytes)}  database.dump\n${sha256Hex(pdfBytes)}  pdfs.tar.gz\n`;
  assert.equal(readFileSync(join(bundleDir, "manifest.sha256"), "utf8"), expectedSha);
});

test("supports an empty PDF directory", () => {
  const fixture = createPairFixture();
  const result = runBackupPair(fixture, { DUMP_PAYLOAD: "empty-pdf-db" });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  const [bundleName] = pairEntries(fixture.backupDir);
  assert.ok(bundleName);
  const manifest = parseManifest(
    readFileSync(join(fixture.backupDir, bundleName, "manifest.env"), "utf8"),
  );
  assert.equal(manifest.get("PDF_FILE_COUNT"), "0");
});

test("failed pg_dump or failed tar removes partial bundle and skips retention", () => {
  const oldTime = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const dbFail = createPairFixture();
  writeStub(dbFail.bin, "pg_dump", dumpWriterStub(dbFail.probeLog, 1));
  const oldDbBundle = join(dbFail.backupDir, "weeklyreport-pair-20250101T000000Z-keep01");
  mkdirSync(oldDbBundle);
  utimesSync(oldDbBundle, oldTime, oldTime);
  const dbRes = runBackupPair(dbFail);
  assert.equal(dbRes.status, 1);
  assert.match(dbRes.stdout, /pg_dump did not complete/u);
  assert.deepEqual(pairEntries(dbFail.backupDir), ["weeklyreport-pair-20250101T000000Z-keep01"]);

  const tarFail = createPairFixture();
  writeStub(tarFail.bin, "tar", "exit 1");
  const oldTarBundle = join(tarFail.backupDir, "weeklyreport-pair-20250101T000000Z-keep02");
  mkdirSync(oldTarBundle);
  utimesSync(oldTarBundle, oldTime, oldTime);
  const tarRes = runBackupPair(tarFail);
  assert.equal(tarRes.status, 1);
  assert.match(tarRes.stdout, /PDF archive did not complete/u);
  assert.deepEqual(pairEntries(tarFail.backupDir), ["weeklyreport-pair-20250101T000000Z-keep02"]);
});

test("retention prunes old published bundles while preserving fresh ones and writer lock", () => {
  const fixture = createPairFixture();
  const oldBundle = join(fixture.backupDir, "weeklyreport-pair-20250101T000000Z-oldone");
  mkdirSync(oldBundle);
  const oldTime = new Date(Date.now() - 20 * 24 * 60 * 60 * 1000);
  utimesSync(oldBundle, oldTime, oldTime);

  const result = runBackupPair(fixture, { BACKUP_RETENTION_DAYS: "7" });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  const entries = pairEntries(fixture.backupDir);
  assert.equal(entries.length, 1);
  assert.ok(!entries.includes("weeklyreport-pair-20250101T000000Z-oldone"));
  assert.ok(statSync(join(fixture.backupDir, writerLock)).isFile());
});

test("SIGTERM during pg_dump exits 143 and removes partial bundle directory", async () => {
  const fixture = createPairFixture();
  writeStub(
    fixture.bin,
    "pg_dump",
    `printf '%s\\n' 'pg_dump' >> '${fixture.probeLog}'\nexec /bin/sleep 60`,
  );
  const child = spawn("/bin/sh", [backupPairScript], {
    env: fixture.baseEnv,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const exited = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>(
    (resolveExit, rejectExit) => {
      child.once("error", rejectExit);
      child.once("exit", (code, signal) => {
        resolveExit({ code, signal });
      });
    },
  );
  try {
    const deadline = Date.now() + 5000;
    while (!readProbeLines(fixture.probeLog).includes("pg_dump")) {
      assert.ok(Date.now() < deadline, "pg_dump never started");
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 20));
    }
    child.kill("SIGTERM");
    const outcome = await exited;
    assert.equal(outcome.signal, null);
    assert.equal(outcome.code, 143);
    assert.deepEqual(pairEntries(fixture.backupDir), []);
  } finally {
    try {
      process.kill(-(child.pid ?? 0), "SIGKILL");
    } catch {
      // Process group already stopped.
    }
  }
}, 20_000);

test("created bundle passes tar listing without symlink errors", () => {
  const fixture = createPairFixture();
  writeFileSync(join(fixture.pdfDir, "report.pdf"), "sample");
  const res = runBackupPair(fixture);
  assert.equal(res.status, 0, res.stderr);
  const [bundleName] = pairEntries(fixture.backupDir);
  assert.ok(bundleName);
  const check = spawnSync(
    "/usr/bin/tar",
    ["-tzf", join(fixture.backupDir, bundleName, "pdfs.tar.gz")],
    {
      encoding: "utf8",
    },
  );
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /report\.pdf/u);
});

test("requires drained writers and rejects unfinished hardlink publication before pg_dump", () => {
  const fixture = createPairFixture();
  for (const value of ["", "no"]) {
    assert.equal(runBackupPair(fixture, { PAIR_WRITERS_STOPPED: value }).status, 2);
  }
  const attempt = join(fixture.pdfDir, ".attempt");
  writeFileSync(attempt, "pending");
  linkSync(attempt, join(fixture.pdfDir, "published.pdf"));
  assert.equal(runBackupPair(fixture).status, 1);
  assert.deepEqual(readProbeLines(fixture.probeLog), []);
  assert.deepEqual(pairEntries(fixture.backupDir), []);
});

test("manifest counts archived files even if the source changes after tar closes", () => {
  const fixture = createPairFixture();
  writeFileSync(join(fixture.pdfDir, "snapshot.pdf"), "saved");
  writeStub(
    fixture.bin,
    "tar",
    `/usr/bin/tar "$@" || exit 1
if [ "$1" = "-czf" ]; then echo late > "$PDF_DIR/late.pdf"; fi`,
  );
  const result = runBackupPair(fixture);
  assert.equal(result.status, 0, result.stdout);
  const [name] = pairEntries(fixture.backupDir);
  assert.ok(name);
  const manifest = readFileSync(join(fixture.backupDir, name, "manifest.env"), "utf8");
  assert.equal(parseManifest(manifest).get("PDF_FILE_COUNT"), "1");
});
