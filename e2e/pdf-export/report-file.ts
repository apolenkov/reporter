import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rename, rm } from "node:fs/promises";
import { join } from "node:path";

import type { PdfExportJob } from "@weeklyreport/shared";

import type { ShotBrowser } from "../screens/browser-runner.js";
import { E2E_BASE_URL } from "../setup/environment/base-url.js";
import { pageValue } from "../setup/environment/page-value.js";

const REPORT_FILES = {
  short: { ru: "report-export-short-ru.pdf", en: "report-export-short-en.pdf" },
  long: { ru: "report-export-long-ru.pdf", en: "report-export-long-en.pdf" },
} as const;

export interface ReportTarget {
  readonly directory: string;
  readonly kind: keyof typeof REPORT_FILES;
  readonly locale: "ru" | "en";
}

const PDF_MAGIC = "%PDF-";
export const PDF_MIN_BYTES = 1000;

/** Only the local run chooses the destination, including the names used by the typesetting check. */
export const reportFile = ({ kind, locale }: ReportTarget): string => REPORT_FILES[kind][locale];

interface Artifact {
  readonly path: string;
  readonly artifactName: string;
  readonly checksum: string;
}

/** The status must refer to the exact request, even when two exports are running together. */
export function completedArtifact(
  request: Pick<PdfExportJob, "jobId" | "reportId" | "generation">,
  finished: PdfExportJob,
): Artifact {
  assert.equal(finished.status, "completed");
  assert.equal(finished.jobId, request.jobId);
  assert.equal(finished.reportId, request.reportId);
  assert.equal(finished.generation, request.generation);
  const artifactName = `${request.jobId}.pdf`;
  const path = `/pdfs/${artifactName}`;
  assert.equal(finished.artifactUrl, path);
  assert.ok(finished.checksum, "expected the published PDF checksum");
  return { path, artifactName, checksum: finished.checksum };
}

// Use the fallback link rendered by the application after the automatic download.
async function downloadReport(
  head: Pick<ShotBrowser, "run">,
  path: string,
  copy: string,
): Promise<void> {
  await head.run([
    "eval",
    `if (location.origin !== ${pageValue(E2E_BASE_URL)}) throw new Error("Unexpected report origin")`,
  ]);
  await head.run(["download", `a[download][href="${path}"]`, copy]);
}

async function verifiedPdf(copy: string, checksum: string): Promise<Buffer> {
  const bytes = await readFile(copy);
  assert.ok(bytes.length > PDF_MIN_BYTES, "incomplete PDF");
  assert.equal(bytes.toString("latin1", 0, PDF_MAGIC.length), PDF_MAGIC);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), checksum, "PDF checksum");
  return bytes;
}

/** Replace a previous capture only after the complete download matches the published bytes. */
export async function saveReport(
  target: ReportTarget,
  head: Pick<ShotBrowser, "run">,
  artifact: Artifact,
): Promise<{ file: string; pdf: Buffer }> {
  const file = reportFile(target);
  const staging = await mkdtemp(join(target.directory, ".report-"));
  try {
    const copy = join(staging, "report.pdf");
    await downloadReport(head, artifact.path, copy);
    const pdf = await verifiedPdf(copy, artifact.checksum);
    await rename(copy, join(target.directory, file));
    return { file, pdf };
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}
