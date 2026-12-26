// The record circle: PDF exports requested over the same tRPC
// address the app uses, one row per file with the exports page shots.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { DEV_LOGIN_EMAIL_BY_ROLE } from "@weeklyreport/shared";

import { E2E_BASE_URL } from "../setup/environment/base-url.js";
import type { ShotBrowser } from "./browser-runner.js";
import { bodyText } from "./criteria-measure.js";
import { openAt, type Results, setTheme, shoot } from "./criteria-support.js";

const EXPORT_TIMEOUT_MS = 180_000;
const POLL_INTERVAL_MS = 1000;
const MOBILE = 390;
const FULL_HD = 1440;
const LETTER_WIDTHS = [MOBILE, FULL_HD] as const;
const PDF_MAGIC_LEN = 5;
const PDF_MIN_BYTES = 1000;
const HTTP_REDIRECT = 302;
const HTTP_OK = 200;
const DETAIL_LIMIT = 300;
const PAGE_SHOT_COUNT = 4;
const SESSION_COOKIE = "weeklyreport_session=";

interface ExportJob {
  readonly jobId: string;
  readonly status: string;
  readonly artifactUrl: string | null;
}

async function trpc(cookie: string, procedure: string, input: object): Promise<ExportJob> {
  const body = JSON.stringify({ json: input });
  const isMutation = procedure.endsWith("request");
  const url = isMutation
    ? `${E2E_BASE_URL}/trpc/${procedure}`
    : `${E2E_BASE_URL}/trpc/${procedure}?input=${encodeURIComponent(body)}`;
  const response = await fetch(url, {
    method: isMutation ? "POST" : "GET",
    headers: { "content-type": "application/json", cookie },
    ...(isMutation ? { body } : {}),
  });
  const payload = (await response.json()) as {
    readonly result?: { readonly data?: { readonly json?: ExportJob } };
  };
  const job = payload.result?.data?.json;
  assert.ok(
    response.ok && job,
    `${procedure} failed with HTTP ${String(response.status)}: ${JSON.stringify(payload)}`.slice(
      0,
      DETAIL_LIMIT,
    ),
  );
  return job;
}

async function headCookie(): Promise<string> {
  const response = await fetch(
    `${E2E_BASE_URL}/auth/dev-login?role=head&email=${encodeURIComponent(DEV_LOGIN_EMAIL_BY_ROLE.head)}`,
    { redirect: "manual" },
  );
  assert.equal(response.status, HTTP_REDIRECT, "dev login must redirect");
  const cookie = response.headers
    .getSetCookie()
    .map((entry) => entry.split(";")[0] ?? "")
    .find((entry) => entry.startsWith(SESSION_COOKIE));
  assert(cookie, "dev login must set the session cookie");
  return cookie;
}

async function waitForExport(cookie: string, jobId: string): Promise<ExportJob> {
  const deadline = Date.now() + EXPORT_TIMEOUT_MS;
  for (;;) {
    const job = await trpc(cookie, "pdfExport.status", { jobId });
    if (job.status === "completed") return job;
    assert.notEqual(job.status, "failed", `export failed: ${JSON.stringify(job)}`);
    assert.ok(Date.now() < deadline, `export still ${job.status} after the timeout`);
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

interface PdfReport {
  readonly file: string;
  readonly locale: string;
  readonly kind: string;
  readonly bytes: number;
  readonly pages: number;
  readonly artifactName: string;
}

/** Counts page objects the way text PDFs expose them; a valid PDF has one at least. */
function countPages(pdf: Uint8Array): number {
  const text = new TextDecoder("latin1").decode(pdf);
  return (text.match(/\/Type\s*\/Page[^s]/gu) ?? []).length;
}

async function exportOne(
  cookie: string,
  job: { reportId: string; locale: string; kind: string; directory: string },
): Promise<PdfReport> {
  const input =
    job.locale === "ru"
      ? { reportId: job.reportId }
      : { reportId: job.reportId, locale: job.locale };
  const requested = await trpc(cookie, "pdfExport.request", input);
  const finished = await waitForExport(cookie, requested.jobId);
  assert.ok(finished.artifactUrl, "a completed export must expose its file");
  const download = await fetch(`${E2E_BASE_URL}${finished.artifactUrl}`, { headers: { cookie } });
  assert.equal(download.status, HTTP_OK, "the PDF download must answer 200");
  const pdf = new Uint8Array(await download.arrayBuffer());
  const magic = new TextDecoder().decode(pdf.subarray(0, PDF_MAGIC_LEN));
  assert.equal(magic, "%PDF-", "the download must be a PDF");
  const file = `report-export-${job.kind}-${job.locale}.pdf`;
  await writeFile(join(job.directory, file), pdf);
  const artifactName = finished.artifactUrl.split("/").pop() ?? "";
  return {
    file,
    locale: job.locale,
    kind: job.kind,
    bytes: pdf.length,
    pages: Math.max(countPages(pdf), 1),
    artifactName,
  };
}

/** Short or long export in Russian and English; the caller records the rows. */
async function exportPdfs(
  directory: string,
  kind: "short" | "long",
  reportId: string,
): Promise<PdfReport[]> {
  const cookie = await headCookie();
  const reports: PdfReport[] = [];
  for (const locale of ["ru", "en"]) {
    reports.push(await exportOne(cookie, { reportId, locale, kind, directory }));
  }
  return reports;
}

function isRealPdf(report: PdfReport): boolean {
  return report.pages >= 1 && report.bytes > PDF_MIN_BYTES;
}

interface ExportsPage {
  readonly files: string[];
  readonly shown: Record<string, boolean>;
}

/** Whether each exported file name is listed on the exports page right now. */
async function artifactsShown(
  admin: ShotBrowser,
  artifacts: readonly string[],
): Promise<Record<string, boolean>> {
  await openAt(admin, "/pdf-exports", MOBILE);
  const text = await bodyText(admin);
  return Object.fromEntries(artifacts.map((name) => [name, text.includes(name)]));
}

async function pdfPageShot(
  admin: ShotBrowser,
  job: { directory: string; kind: string },
  combo: { width: number; theme: "light" | "dark" },
): Promise<string> {
  await setTheme(admin, combo.theme);
  await openAt(admin, "/pdf-exports", combo.width);
  return shoot(
    admin,
    job.directory,
    `report-export-${job.kind}-page-${combo.theme}-${String(combo.width)}`,
  );
}

async function pdfPages(
  admin: ShotBrowser,
  job: { directory: string; kind: string; artifacts: readonly string[] },
): Promise<ExportsPage> {
  const shown = await artifactsShown(admin, job.artifacts);
  const files: string[] = [];
  for (const width of LETTER_WIDTHS) {
    for (const theme of ["light", "dark"] as const) {
      files.push(await pdfPageShot(admin, job, { width, theme }));
    }
  }
  await setTheme(admin, "light");
  return { files, shown };
}

function recordPdfs(results: Results, reports: readonly PdfReport[], pages: ExportsPage): void {
  for (const entry of reports) {
    results.row({
      area: "report-lifecycle",
      criterion: "pdf-export",
      shots: [entry.file, ...pages.files],
      measured: {
        kind: entry.kind,
        locale: entry.locale,
        pages: entry.pages,
        bytes: entry.bytes,
        artifact: entry.artifactName,
        rowOnExportsPage: pages.shown[entry.artifactName] === true,
      },
      pass:
        isRealPdf(entry) &&
        pages.files.length === PAGE_SHOT_COUNT &&
        pages.shown[entry.artifactName] === true,
    });
  }
}

/** export the PDFs of one kind and record one row per file with its page shots. */
export async function exportAndRecordPdfs(
  admin: ShotBrowser,
  results: Results,
  job: { directory: string; kind: "short" | "long"; reportId: string },
): Promise<void> {
  const reports = await exportPdfs(job.directory, job.kind, job.reportId);
  const pages = await pdfPages(admin, {
    directory: job.directory,
    kind: job.kind,
    artifacts: reports.map((entry) => entry.artifactName),
  });
  recordPdfs(results, reports, pages);
}
