// Drive the published report's export button, then verify the downloaded bytes against the job.
import assert from "node:assert/strict";

import { pdfExportJobSchema } from "@weeklyreport/shared";

import site from "../../apps/web/src/i18n/messages/ru/site.json" with { type: "json" };
import {
  completedArtifact,
  PDF_MIN_BYTES,
  type ReportTarget,
  saveReport,
} from "../pdf-export/report-file.js";
import { pageValue } from "../setup/environment/page-value.js";
import type { ShotBrowser } from "./browser-runner.js";
import {
  evalIn,
  openAt,
  pageSnapshot,
  refsWith,
  type Results,
  setLocale,
  setTheme,
  shoot,
  waitFn,
} from "./criteria-support.js";

const EXPORT_TIMEOUT_MS = 180_000;
const POLL_INTERVAL_MS = 1000;
const MOBILE = 390;
const FULL_HD = 1440;
const LETTER_WIDTHS = [MOBILE, FULL_HD] as const;
const PAGE_SHOT_COUNT = 4;
const EXPORT_BUTTON = 'button:enabled:has([data-testid="export-pdf-icon"])';
const DOWNLOAD = 'a[download][href^="/pdfs/"]';

async function requestExport(head: ShotBrowser, job: ReportTarget & { reportId: string }) {
  await setLocale(head, job.locale);
  await openAt(head, `/head/report/${job.reportId}`, FULL_HD);
  await waitFn(head, `Boolean(document.querySelector('${EXPORT_BUTTON}'))`, "PDF export button");
  assert.equal(await evalIn(head, "document.documentElement.lang"), job.locale);
  const link = `document.querySelector('${DOWNLOAD}')`;
  assert.equal(await evalIn(head, `Boolean(${link})`), false, "Unexpected previous download");
  await head.run(["click", EXPORT_BUTTON]);
  const deadline = Date.now() + EXPORT_TIMEOUT_MS;
  for (;;) {
    const path = await evalIn<string | null>(head, `${link}?.getAttribute("href") ?? null`);
    if (path) {
      const match = /^\/pdfs\/([\da-f-]+)\.pdf$/iu.exec(path);
      assert.ok(match?.[1], "Unexpected PDF link");
      return { jobId: match[1], reportId: job.reportId, generation: 1 };
    }
    assert.ok(Date.now() < deadline, "No PDF link after export");
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

async function exportStatus(head: ShotBrowser, jobId: string) {
  const input = encodeURIComponent(JSON.stringify({ json: { jobId } }));
  const path = `/trpc/pdfExport.status?input=${input}`;
  const data = await evalIn<unknown>(
    head,
    `fetch(${pageValue(path)}).then(r => r.json()).then(body => body.result?.data?.json)`,
  );
  return pdfExportJobSchema.parse(data);
}

interface PdfReport {
  readonly file: string;
  readonly locale: string;
  readonly kind: string;
  readonly bytes: number;
  readonly pages: number;
  readonly jobId: string;
  readonly artifactName: string;
}

/** Counts page objects the way text PDFs expose them; a valid PDF has one at least. */
export function countPages(pdf: Uint8Array): number {
  const text = new TextDecoder("latin1").decode(pdf);
  return (text.match(/\/Type\s*\/Page(?=[\s/>])/gu) ?? []).length;
}

async function exportOne(
  head: ShotBrowser,
  job: ReportTarget & { reportId: string },
): Promise<PdfReport> {
  const requested = await requestExport(head, job);
  const finished = await exportStatus(head, requested.jobId);
  const artifact = completedArtifact(requested, finished);
  const { file, pdf } = await saveReport(job, head, artifact);
  return {
    file,
    locale: job.locale,
    kind: job.kind,
    bytes: pdf.length,
    pages: countPages(pdf),
    jobId: requested.jobId,
    artifactName: artifact.artifactName,
  };
}

/** Short or long export in Russian and English; the caller records the rows. */
async function exportPdfs(
  head: ShotBrowser,
  job: { directory: string; kind: "short" | "long"; reportId: string },
): Promise<PdfReport[]> {
  const reports: PdfReport[] = [];
  for (const locale of ["ru", "en"] as const) {
    reports.push(await exportOne(head, { ...job, locale }));
  }
  await setLocale(head, "ru");
  return reports;
}

const RECOVERY_ROWS = '[data-testid="pdf-recovery-table"] [data-testid^="pdf-recovery-row-"]';

/** The table appends older failures, so read the accumulated rows after the last page. */
export async function recoveryRows(head: ShotBrowser): Promise<Set<string>> {
  const rows = `document.querySelectorAll('${RECOVERY_ROWS}')`;
  for (;;) {
    const [more] = refsWith(await pageSnapshot(head), "button", site.pdf.loadMore);
    if (!more) break;
    const count = await evalIn<number>(head, `${rows}.length`);
    await head.run(["click", `@${more[0]}`]);
    await waitFn(head, `${rows}.length > ${String(count)}`, "more PDF recovery rows");
  }
  const ids = await evalIn<string[]>(head, `Array.from(${rows}, row => row.dataset.testid)`);
  assert(Array.isArray(ids), "Missing PDF recovery rows");
  return new Set(ids);
}

async function pdfPageShot(
  head: ShotBrowser,
  job: { directory: string; kind: string },
  combo: { width: number; theme: "light" | "dark" },
): Promise<string> {
  await setTheme(head, combo.theme);
  await openAt(head, "/pdf-exports", combo.width);
  await waitFn(
    head,
    "Boolean(document.querySelector('[data-testid=pdf-recovery-empty], [data-testid=pdf-recovery-table]'))",
    "PDF recovery list",
  );
  return shoot(
    head,
    job.directory,
    `report-export-${job.kind}-page-${combo.theme}-${String(combo.width)}`,
  );
}

async function pdfPages(head: ShotBrowser, job: { directory: string; kind: string }) {
  const files: string[] = [];
  for (const width of LETTER_WIDTHS) {
    for (const theme of ["light", "dark"] as const) {
      files.push(await pdfPageShot(head, job, { width, theme }));
    }
  }
  await setTheme(head, "light");
  return { files, recoveryRows: await recoveryRows(head) };
}

export function recordPdfs(
  results: Results,
  reports: readonly PdfReport[],
  { files, recoveryRows }: Awaited<ReturnType<typeof pdfPages>>,
): void {
  for (const entry of reports) {
    const recoveryRow = recoveryRows.has(`pdf-recovery-row-${entry.jobId}`);
    results.row({
      area: "report-lifecycle",
      criterion: "pdf-export",
      shots: [entry.file, ...files],
      measured: {
        kind: entry.kind,
        locale: entry.locale,
        pages: entry.pages,
        bytes: entry.bytes,
        artifact: entry.artifactName,
        recoveryRow,
      },
      pass:
        entry.pages >= 1 &&
        entry.bytes > PDF_MIN_BYTES &&
        !recoveryRow &&
        files.length === PAGE_SHOT_COUNT,
    });
  }
}

/** export the PDFs of one kind and record one row per file with its page shots. */
export async function exportAndRecordPdfs(
  sessions: { head: ShotBrowser },
  results: Results,
  job: { directory: string; kind: "short" | "long"; reportId: string },
): Promise<void> {
  const reports = await exportPdfs(sessions.head, job);
  const pages = await pdfPages(sessions.head, job);
  recordPdfs(results, reports, pages);
}
