import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { before, test } from "node:test";
import { promisify } from "node:util";

import { DEV_LOGIN_EMAIL_BY_ROLE } from "@weeklyreport/shared";

import { E2E_BASE_URL } from "../setup/environment/base-url.js";
import { LEAD_FORM_FIXTURE } from "../setup/fixture-data.js";
import { prepareE2eData } from "../setup/lane/reset.js";
import { assertRunningAppTarget } from "../setup/running-app-target/running-app-target.js";
import { validateE2eRuntimeTarget } from "../setup/running-app-target/runtime-target.js";
import { runtimeSignal } from "../setup/running-app-target/shutdown.js";

// The demo ends with a PDF. This test drives that last step against the real
// renderer: a head exports a published report, the worker has Gotenberg print
// the web app's print page, and the text extracted from the downloaded file
// must contain a line of the report. A renderer that returns a valid but
// empty or wrong document fails here; the unit tests use a fake renderer.

const execute = promisify(execFile);
const EXPORT_TIMEOUT_MS = 180_000;
const POLL_INTERVAL_MS = 1000;
const SETUP_TIMEOUT_MS = 120_000;

interface ExportJob {
  readonly jobId: string;
  readonly reportId: string;
  readonly status: string;
  readonly artifactUrl: string | null;
}

before(
  async (context) => {
    validateE2eRuntimeTarget("e2e-pdf-export");
    await assertRunningAppTarget(runtimeSignal(context.signal));
  },
  { timeout: SETUP_TIMEOUT_MS },
);

async function loginAsHead(): Promise<string> {
  const email = DEV_LOGIN_EMAIL_BY_ROLE.head;
  const response = await fetch(
    `${E2E_BASE_URL}/auth/dev-login?role=head&email=${encodeURIComponent(email)}`,
    { redirect: "manual" },
  );
  assert.equal(response.status, 302, "dev login must redirect");
  const cookie = response.headers
    .getSetCookie()
    .map((entry) => entry.split(";")[0])
    .find((entry) => entry?.startsWith("weeklyreport_session="));
  assert.ok(cookie, "dev login must set the session cookie");
  return cookie;
}

interface ProcedureCall {
  readonly input: Readonly<Record<string, string>>;
  readonly kind: "query" | "mutation";
}

async function trpc(
  cookie: string,
  procedure: string,
  { input, kind }: ProcedureCall,
): Promise<ExportJob> {
  const url = `${E2E_BASE_URL}/trpc/${procedure}`;
  const body = JSON.stringify({ json: input });
  const response =
    kind === "mutation"
      ? await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json", cookie },
          body,
        })
      : await fetch(`${url}?input=${encodeURIComponent(body)}`, {
          headers: { cookie },
        });
  const payload = (await response.json()) as {
    readonly result?: { readonly data?: { readonly json?: ExportJob } };
  };
  const job = payload.result?.data?.json;
  assert.ok(
    response.ok && job,
    `${procedure} failed with HTTP ${response.status}: ${JSON.stringify(payload)}`,
  );
  return job;
}

async function waitForExport(cookie: string, jobId: string): Promise<ExportJob> {
  const deadline = Date.now() + EXPORT_TIMEOUT_MS;
  for (;;) {
    const job = await trpc(cookie, "pdfExport.status", { input: { jobId }, kind: "query" });
    if (job.status === "completed") return job;
    assert.notEqual(job.status, "failed", `export failed: ${JSON.stringify(job)}`);
    assert.ok(Date.now() < deadline, `export still ${job.status} after ${EXPORT_TIMEOUT_MS} ms`);
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

async function extractText(pdf: Uint8Array): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "wr-e2e-pdf-"));
  const file = join(directory, "report.pdf");
  await writeFile(file, pdf);
  const { stdout } = await execute("pdftotext", [file, "-"], {
    maxBuffer: 16 * 1024 * 1024,
  });
  return stdout.replaceAll(/\s+/gu, " ");
}

async function exportPublishedReport(
  signal: AbortSignal,
  locale: Readonly<Record<string, string>>,
): Promise<string> {
  await prepareE2eData("demo", runtimeSignal(signal));
  const cookie = await loginAsHead();
  const reportId = LEAD_FORM_FIXTURE.previousReportId;

  const requested = await trpc(cookie, "pdfExport.request", {
    input: { reportId, ...locale },
    kind: "mutation",
  });
  assert.equal(requested.reportId, reportId);
  const finished = await waitForExport(cookie, requested.jobId);
  assert.ok(finished.artifactUrl, "a completed export must expose its file");

  const download = await fetch(`${E2E_BASE_URL}${finished.artifactUrl}`, {
    headers: { cookie },
  });
  assert.equal(download.status, 200);
  assert.match(download.headers.get("content-type") ?? "", /^application\/pdf/u);
  const pdf = new Uint8Array(await download.arrayBuffer());
  assert.equal(new TextDecoder().decode(pdf.subarray(0, 5)), "%PDF-", "the download must be a PDF");

  return extractText(pdf);
}

for (const { name, locale, footer } of [
  { name: "Russian by default", locale: {}, footer: "Сформировано" },
  { name: "English on request", locale: { locale: "en" }, footer: "Generated" },
]) {
  void test(`the exported PDF contains the published report's own lines: ${name}`, async (context) => {
    const text = await exportPublishedReport(context.signal, locale);
    assert.ok(
      text.includes(LEAD_FORM_FIXTURE.previousText),
      `the PDF text must contain "${LEAD_FORM_FIXTURE.previousText}"`,
    );
    assert.ok(text.includes(footer), "the PDF footer must use the chosen language");
    assert.equal(
      text.includes(LEAD_FORM_FIXTURE.previousReportId),
      false,
      "the PDF footer must not show the raw report id",
    );
  });
}
