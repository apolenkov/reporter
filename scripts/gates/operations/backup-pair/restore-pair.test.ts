import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

import { afterEach, test } from "vitest";

import {
  createPairFixture,
  createTempDir,
  pairEntries,
  type PairFixture,
  readProbeLines,
  removeFixtureRoots,
  runBackupPair,
  runRestorePair,
  sha256Hex,
  writeStub,
} from "./backup-pair.fixtures.ts";

afterEach(removeFixtureRoots);

const makeBundle = (fixture: PairFixture, payload = "bundle-db-v1"): string => {
  const res = runBackupPair(fixture, { DUMP_PAYLOAD: payload });
  assert.equal(res.status, 0, `${res.stdout}\n${res.stderr}`);
  const [name] = pairEntries(fixture.backupDir);
  assert.ok(name);
  return join(fixture.backupDir, name);
};

const replacePdfArchive = (bundleDir: string, archivePath: string): void => {
  const manifestPath = join(bundleDir, "manifest.env");
  const shaPath = join(bundleDir, "manifest.sha256");
  const dbBytes = readFileSync(join(bundleDir, "database.dump"));
  const pdfBytes = readFileSync(archivePath);
  writeFileSync(join(bundleDir, "pdfs.tar.gz"), pdfBytes);
  const dbSha = sha256Hex(dbBytes);
  const pdfSha = sha256Hex(pdfBytes);
  const updated = readFileSync(manifestPath, "utf8")
    .replace(/^PDF_SHA256=.*$/mu, `PDF_SHA256=${pdfSha}`)
    .replace(/^PDF_BYTES=.*$/mu, `PDF_BYTES=${String(pdfBytes.byteLength)}`);
  writeFileSync(manifestPath, updated);
  writeFileSync(shaPath, `${dbSha}  database.dump\n${pdfSha}  pdfs.tar.gz\n`);
};

test("all three canonical restore guards block before reading bundle or touching PDF_DIR", () => {
  const fixture = createPairFixture();
  writeFileSync(join(fixture.pdfDir, "live.pdf"), "keep-me");
  const bundle = makeBundle(fixture);

  const wrongTarget = runRestorePair(fixture, bundle, {
    CONFIRM_RESTORE_TARGET: "test|other.example.com|5432|weeklyreport_test",
  });
  assert.equal(wrongTarget.status, 3);

  const missingConsent = runRestorePair(fixture, bundle, { RESTORE_CONSENT: "yes" });
  assert.equal(missingConsent.status, 3);
  assert.match(missingConsent.stderr, /explicit per-run destructive consent/u);

  const prodWithoutFlag = runRestorePair(fixture, bundle, {
    RESTORE_ENVIRONMENT: "production",
    CONFIRM_RESTORE_TARGET: "production|db.example.com|5432|weeklyreport_test",
  });
  assert.equal(prodWithoutFlag.status, 3);
  assert.match(prodWithoutFlag.stderr, /ALLOW_PROD_DESTRUCTIVE=yes/u);

  assert.deepEqual(
    readProbeLines(fixture.probeLog).filter((line) => line !== "pg_dump"),
    [],
  );
  assert.equal(readFileSync(join(fixture.pdfDir, "live.pdf"), "utf8"), "keep-me");
});

test("rejects invalid target settings and dangerous PDF_DIR paths with exit 2", () => {
  const fixture = createPairFixture();
  const bundle = makeBundle(fixture);
  for (const overrides of [
    { PGHOST: "bad host" },
    { PGPORT: "0" },
    { RESTORE_ENVIRONMENT: "staging" },
    { PDF_DIR: "/" },
    { PDF_DIR: "." },
    { PDF_DIR: ".." },
    { PDF_DIR: `${fixture.root}/a/../pdfs` },
    { PDF_DIR: join(fixture.root, "missing-parent", "pdfs") },
  ]) {
    const res = runRestorePair(fixture, bundle, overrides);
    assert.equal(res.status, 2, JSON.stringify(overrides));
  }
});

test("rejects missing or corrupted manifest and archive payloads before calling restore.sh", () => {
  const cases: readonly {
    readonly name: string;
    readonly mutate: (bundle: string) => void;
  }[] = [
    {
      name: "missing manifest.env",
      mutate: (b) => {
        rmSync(join(b, "manifest.env"));
      },
    },
    {
      name: "missing manifest.sha256",
      mutate: (b) => {
        rmSync(join(b, "manifest.sha256"));
      },
    },
    {
      name: "tampered database.dump",
      mutate: (b) => {
        writeFileSync(join(b, "database.dump"), "tampered-db");
      },
    },
    {
      name: "tampered pdfs.tar.gz",
      mutate: (b) => {
        writeFileSync(join(b, "pdfs.tar.gz"), "tampered-pdf");
      },
    },
    {
      name: "mismatched manifest.sha256",
      mutate: (b) => {
        writeFileSync(join(b, "manifest.sha256"), `${"0".repeat(64)}  database.dump\n`);
      },
    },
    {
      name: "wrong PDF_FILE_COUNT",
      mutate: (b) => {
        const path = join(b, "manifest.env");
        writeFileSync(
          path,
          readFileSync(path, "utf8").replace(/^PDF_FILE_COUNT=.*$/mu, "PDF_FILE_COUNT=99"),
        );
      },
    },
  ];

  for (const item of cases) {
    const fixture = createPairFixture();
    writeFileSync(join(fixture.pdfDir, "live.pdf"), "untouched");
    const bundle = makeBundle(fixture);
    item.mutate(bundle);
    const res = runRestorePair(fixture, bundle);
    assert.equal(res.status, 4, `${item.name}: ${res.stderr}`);
    const calls = readProbeLines(fixture.probeLog).filter((line) => line !== "pg_dump");
    if (item.name === "wrong PDF_FILE_COUNT") {
      // Only the non-destructive --list check may run before extracted file count verification.
      assert.ok(
        calls.every((line) => line.startsWith("--list ")),
        `${item.name}: unexpected call ${JSON.stringify(calls)}`,
      );
    } else {
      assert.deepEqual(calls, [], item.name);
    }
    assert.equal(readFileSync(join(fixture.pdfDir, "live.pdf"), "utf8"), "untouched", item.name);
  }
});

test("rejects symlink and parent-traversal entries inside pdfs.tar.gz with exit 4", () => {
  const fixture = createPairFixture();
  writeFileSync(join(fixture.pdfDir, "live.pdf"), "untouched");
  const bundle = makeBundle(fixture);

  // Symlink tarball
  const symSrc = createTempDir("tar-sym-");
  symlinkSync("/etc/passwd", join(symSrc, "evil.pdf"));
  const symTar = join(fixture.root, "sym.tar.gz");
  assert.equal(spawnSync("/usr/bin/tar", ["-czf", symTar, "-C", symSrc, "evil.pdf"]).status, 0);
  replacePdfArchive(bundle, symTar);
  assert.equal(runRestorePair(fixture, bundle).status, 4);
  assert.equal(readFileSync(join(fixture.pdfDir, "live.pdf"), "utf8"), "untouched");

  // Path traversal tarball via python tarfile for portable .. entry
  const travTar = join(fixture.root, "trav.tar.gz");
  const py = spawnSync(
    "/usr/bin/python3",
    [
      "-c",
      "import io, sys, tarfile; " +
        "tf = tarfile.open(sys.argv[1], 'w:gz'); " +
        "data = b'escape'; info = tarfile.TarInfo('../escape.pdf'); info.size = len(data); " +
        "tf.addfile(info, io.BytesIO(data)); tf.close()",
      travTar,
    ],
    { encoding: "utf8" },
  );
  assert.equal(py.status, 0, py.stderr);
  replacePdfArchive(bundle, travTar);
  assert.equal(runRestorePair(fixture, bundle).status, 4);
  assert.equal(readFileSync(join(fixture.pdfDir, "live.pdf"), "utf8"), "untouched");
});

test("unreadable pg_dump archive exits 4 before mutating live PDF_DIR", () => {
  const fixture = createPairFixture();
  writeFileSync(join(fixture.pdfDir, "live.pdf"), "untouched");
  const bundle = makeBundle(fixture);
  const res = runRestorePair(fixture, bundle, { FAIL_ARCHIVE_LIST: "yes" });
  assert.equal(res.status, 4, res.stderr);
  assert.equal(readFileSync(join(fixture.pdfDir, "live.pdf"), "utf8"), "untouched");
});

test("DB restore failure leaves live PDF_DIR intact and removes staging directory", () => {
  const fixture = createPairFixture();
  writeFileSync(join(fixture.pdfDir, "orig.pdf"), "v1");
  const bundle = makeBundle(fixture);
  writeFileSync(join(fixture.pdfDir, "orig.pdf"), "live-v2");
  writeFileSync(join(fixture.pdfDir, "extra.pdf"), "live-extra");

  const failingRestoreDb = join(fixture.root, "fail-restore.sh");
  writeStub(
    fixture.root,
    "fail-restore.sh",
    `[ "$(cat "$PDF_DIR/orig.pdf")" = v1 ] || exit 18
exit 17`,
  );
  const res = runRestorePair(fixture, bundle, { RESTORE_DB_SCRIPT: failingRestoreDb });
  assert.equal(res.status, 17, res.stderr);
  assert.deepEqual(readdirSync(fixture.pdfDir).sort(), ["extra.pdf", "orig.pdf"]);
  assert.equal(readFileSync(join(fixture.pdfDir, "orig.pdf"), "utf8"), "live-v2");
  assert.equal(readFileSync(join(fixture.pdfDir, "extra.pdf"), "utf8"), "live-extra");
});

test("full roundtrip restores DB via restore.sh and exact PDF tree for test and production", () => {
  for (const environment of ["test", "production"] as const) {
    const fixture = createPairFixture();
    const nested = join(fixture.pdfDir, "reports", "2026");
    mkdirSync(nested, { recursive: true });
    writeFileSync(join(fixture.pdfDir, "root.pdf"), "root-v1");
    writeFileSync(join(nested, "week.pdf"), "week-v1");

    const bundle = makeBundle(fixture, `db-${environment}`);

    // Mutate live PDF_DIR after backup.
    writeFileSync(join(fixture.pdfDir, "root.pdf"), "mutated");
    rmSync(join(nested, "week.pdf"));
    writeFileSync(join(fixture.pdfDir, "stale.pdf"), "remove-on-restore");

    const overrides: NodeJS.ProcessEnv =
      environment === "production"
        ? {
            RESTORE_ENVIRONMENT: "Production",
            PGHOST: "DB.EXAMPLE.COM.",
            PGDATABASE: "WEEKLYREPORT_TEST",
            CONFIRM_RESTORE_TARGET: "production|db.example.com|5432|weeklyreport_test",
            ALLOW_PROD_DESTRUCTIVE: "yes",
          }
        : {};

    const res = runRestorePair(fixture, bundle, overrides);
    assert.equal(res.status, 0, `${res.stdout}\n${res.stderr}`);
    assert.match(res.stdout, /\[restore-pair\] complete/u);
    assert.ok(!(res.stdout + res.stderr).includes(fixture.secret));

    const restoreCalls = readProbeLines(fixture.probeLog).filter((line) => line !== "pg_dump");
    // restore-pair.sh validates with --list once, then restore.sh validates with --list and restores.
    assert.equal(restoreCalls.length, 3);
    assert.match(restoreCalls[0] ?? "", /^--list /u);
    assert.match(restoreCalls[1] ?? "", /^--list /u);
    assert.match(restoreCalls[2] ?? "", /--single-transaction/u);

    assert.equal(readFileSync(join(fixture.pdfDir, "root.pdf"), "utf8"), "root-v1");
    assert.equal(readFileSync(join(nested, "week.pdf"), "utf8"), "week-v1");
    assert.equal(existsSync(join(fixture.pdfDir, "stale.pdf")), false);
  }
});

test("keeps the PVC mountpoint and replaces hidden entries without renaming its root", () => {
  const fixture = createPairFixture();
  const inode = statSync(fixture.pdfDir).ino;
  writeFileSync(join(fixture.pdfDir, ".saved"), "saved");
  const bundle = makeBundle(fixture);
  writeFileSync(join(fixture.pdfDir, "..stale"), "obsolete");
  writeStub(
    fixture.bin,
    "mv",
    `[ "$1" != "$PDF_DIR" ] || exit 16
exec /bin/mv "$@"`,
  );
  assert.equal(runRestorePair(fixture, bundle, { PAIR_WRITERS_STOPPED: "" }).status, 2);
  const result = runRestorePair(fixture, bundle);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(statSync(fixture.pdfDir).ino, inode);
  assert.deepEqual(readdirSync(fixture.pdfDir), [".saved"]);
});

test("partial PDF install rolls back before any destructive DB call", () => {
  const fixture = createPairFixture();
  writeFileSync(join(fixture.pdfDir, "a.pdf"), "snapshot");
  writeFileSync(join(fixture.pdfDir, "b.pdf"), "snapshot");
  const bundle = makeBundle(fixture);
  writeFileSync(join(fixture.pdfDir, "a.pdf"), "live");
  writeStub(
    fixture.bin,
    "mv",
    `case "$1" in */new/b.pdf) exit 1 ;; esac
exec /bin/mv "$@"`,
  );
  const result = runRestorePair(fixture, bundle);
  assert.equal(result.status, 5, result.stderr);
  assert.equal(readFileSync(join(fixture.pdfDir, "a.pdf"), "utf8"), "live");
  assert.deepEqual(readdirSync(fixture.pdfDir).sort(), ["a.pdf", "b.pdf"]);
  assert.ok(
    readProbeLines(fixture.probeLog).every(
      (line) => line === "pg_dump" || line.startsWith("--list "),
    ),
  );
});
