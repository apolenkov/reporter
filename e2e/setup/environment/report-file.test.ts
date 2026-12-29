import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";

import { pdfExportJobSchema } from "@weeklyreport/shared";

import {
  completedArtifact,
  PDF_MIN_BYTES,
  reportFile,
  saveReport,
} from "../../pdf-export/report-file.js";
import { E2E_BASE_URL } from "./base-url.js";
import { pageValue } from "./page-value.js";

const body = `%PDF-1.7\n${" ".repeat(PDF_MIN_BYTES)}\n%%EOF\n`;
const digest = (text: string): string => createHash("sha256").update(text).digest("hex");
const artifact = { path: "/pdfs/sample.pdf", artifactName: "sample.pdf", checksum: digest(body) };

function browser(text: string, fail = false) {
  const calls: (readonly string[])[] = [];
  return {
    calls,
    run: async (args: readonly string[]): Promise<Record<string, unknown>> => {
      calls.push(args);
      if (args[0] === "download") {
        if (fail) throw new Error("download unavailable");
        const path = args[2];
        assert.ok(path);
        await writeFile(path, text, { flag: "wx" });
      } else {
        assert.equal(args[0], "eval");
      }
      return {};
    },
  };
}

void test("the completed file belongs to the requested report and job", () => {
  const request = pdfExportJobSchema.parse({
    jobId: "00000000-0000-4000-8000-000000000001",
    reportId: "00000000-0000-4000-8000-000000000002",
    generation: 1,
    requestedAt: new Date(),
    status: "queued",
    completedAt: null,
    checksum: null,
    templateVersion: "sample",
    artifactUrl: null,
  });
  const artifactName = `${request.jobId}.pdf`;
  const path = `/pdfs/${artifactName}`;
  const checksum = digest(body);
  const finished = pdfExportJobSchema.parse({
    ...request,
    status: "completed",
    completedAt: new Date(),
    artifactUrl: path,
    checksum,
  });
  assert.deepEqual(completedArtifact(request, finished), { path, artifactName, checksum });
  for (const change of [
    { jobId: request.reportId },
    { generation: request.generation + 1 },
    { reportId: request.jobId },
    { artifactUrl: "/pdfs/other.pdf" },
    { checksum: null },
  ]) {
    assert.throws(() => completedArtifact(request, { ...finished, ...change }));
  }
});

void test("a rejected download leaves the previous capture unchanged", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "report-file-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const target = { directory, kind: "long", locale: "en" } as const;
  const file = reportFile(target);
  const path = join(directory, file);
  await writeFile(path, "previous");
  const wrongFormat = "text".repeat(PDF_MIN_BYTES);
  const failed = browser(body, true);
  await assert.rejects(saveReport(target, failed, artifact), /download unavailable/u);
  assert.deepEqual(
    failed.calls.map(([op]) => op),
    ["eval", "download"],
  );
  for (const invalid of [wrongFormat, "%PDF-"]) {
    await assert.rejects(
      saveReport(target, browser(invalid), { ...artifact, checksum: digest(invalid) }),
    );
  }
  await assert.rejects(
    saveReport(target, browser(body), { ...artifact, checksum: digest("other") }),
    /PDF checksum/u,
  );
  assert.deepEqual(await readdir(directory), [file]);
  assert.equal(await readFile(path, "utf8"), "previous");
});

void test("all four local names retain the verified PDF bytes on a repeat run", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "report-repeat-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const previous = join(directory, "previous");
  await writeFile(previous, "old");
  for (const kind of ["short", "long"] as const) {
    for (const locale of ["ru", "en"] as const) {
      const file = `report-export-${kind}-${locale}.pdf`;
      const path = join(directory, file);
      await symlink(previous, path);
      const target = { directory, kind, locale };
      const head = browser(body);
      const saved = await saveReport(target, head, artifact);
      assert.deepEqual(
        head.calls.map(([op]) => op),
        ["eval", "download"],
      );
      const [prepare, download] = head.calls;
      assert.ok(prepare?.[1]);
      assert.ok(!prepare[1].includes("createElement"));
      assert.ok(prepare[1].includes(pageValue(E2E_BASE_URL)));
      assert.equal(download?.[1], `a[download][href="${artifact.path}"]`);
      const copy = download[2];
      assert.ok(copy);
      assert.equal(dirname(dirname(copy)), directory);
      assert.equal(saved.pdf.toString("utf8"), body);
      assert.equal(saved.file, file);
      assert.equal(await readFile(path, "utf8"), body);
    }
  }
  assert.equal(await readFile(previous, "utf8"), "old");
});
