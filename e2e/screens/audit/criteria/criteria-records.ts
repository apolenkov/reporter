// Audit measurements on the record side: the review states the head and the
// viewer open before the circle mutates them, the escalation letter in Mailpit
// and the PDF chrome of both exported files. The area and criterion names in
// the rows name the audit findings they measure.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";

import { EMAIL_COPY } from "../../../../apps/api/src/modules/email/email-copy.js";
import { reportFile } from "../../../pdf-export/report-file.js";
import { LEAD_FORM_FIXTURE } from "../../../setup/fixture-data.js";
import type { ShotBrowser } from "../../browser-runner.js";
import { bodyText } from "../../criteria-measure.js";
import { LABELS, openAt, pageSnapshot, type Results, shoot } from "../../criteria-support.js";

const HEAD_EMAIL = LEAD_FORM_FIXTURE.headEmail;
const HEAD_REPORT = `/head/report/${LEAD_FORM_FIXTURE.reportId}`;
const VIEWER_ARCHIVE = `/reports/${LEAD_FORM_FIXTURE.previousReportId}`;
const FULL_HD = 1440;
const MOBILE = 390;
const WIDTHS = [FULL_HD, MOBILE] as const;
const MIN_PAGE_CHARS = 60;
const LETTER_HEIGHT = "2200";
const MAILPIT_URL = process.env.MAILPIT_API_URL ?? "http://localhost:8025";

interface MailpitMessage {
  readonly ID: string;
  readonly Subject?: string;
}

/** The newest Mailpit letter for one recipient whose subject holds the phrase. */
async function findLetter(phrase: string, to: string): Promise<MailpitMessage | undefined> {
  const query = `to:${to} subject:"${phrase}"`;
  const response = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(query)}`);
  assert.ok(response.ok, `Mailpit search failed: ${String(response.status)}`);
  const listing = (await response.json()) as { messages?: readonly MailpitMessage[] };
  return (listing.messages ?? []).filter((m) => (m.Subject ?? "").includes(phrase)).at(-1);
}

/** Shoots the raw letter HTML at phone width in both themes; returns the files. */
async function shootLetter(browser: ShotBrowser, directory: string, id: string): Promise<string[]> {
  const files: string[] = [];
  for (const theme of ["light", "dark"] as const) {
    await browser.run(["set", "media", theme]);
    await browser.run(["set", "viewport", String(MOBILE), LETTER_HEIGHT]);
    await browser.run(["open", `${MAILPIT_URL}/api/v1/message/${id}/html`]);
    files.push(await shoot(browser, directory, `escalation-${theme}-${String(MOBILE)}`));
  }
  await browser.run(["set", "media", "light"]);
  return files;
}

/** One role page at one width: readable text, the review control, and a shot. */
async function reviewAtWidth(
  browser: ShotBrowser,
  job: { directory: string; who: string; path: string },
  width: number,
): Promise<{ chars: number; reviewControl: boolean; shot: string }> {
  await openAt(browser, job.path, width);
  const text = await bodyText(browser);
  const snap = await pageSnapshot(browser);
  const reviewControl =
    snap.text.includes(LABELS.review.requestTitle) ||
    snap.text.includes(LABELS.review.verdictChanges);
  const shot = await shoot(browser, job.directory, `review-states-${job.who}-${String(width)}`);
  return { chars: text.length, reviewControl, shot };
}

/** One side at both widths: per-width character counts, the review control, shots. */
async function reviewSidePass(
  browser: ShotBrowser,
  job: { directory: string; who: string; path: string },
  shots: string[],
): Promise<{ chars: Record<string, number>; reviewControl: boolean }> {
  const chars: Record<string, number> = {};
  let reviewControl = false;
  for (const width of WIDTHS) {
    const seen = await reviewAtWidth(browser, job, width);
    chars[`${String(width)}px`] = seen.chars;
    reviewControl = reviewControl || seen.reviewControl;
    shots.push(seen.shot);
  }
  return { chars, reviewControl };
}

/** Review states: the head review queue and the viewer archive render with content. */
export async function checkReviewStates(
  sides: Readonly<{ head: ShotBrowser; viewer: ShotBrowser }>,
  results: Results,
  directory: string,
): Promise<void> {
  await results.check("review-states", "content", async () => {
    const shots: string[] = [];
    const perRole: Record<string, unknown> = {};
    let pass = true;
    for (const side of [
      { who: "head", browser: sides.head, path: HEAD_REPORT, needsControl: true },
      { who: "viewer", browser: sides.viewer, path: VIEWER_ARCHIVE, needsControl: false },
    ]) {
      const job = { directory, who: side.who, path: side.path };
      const seen = await reviewSidePass(side.browser, job, shots);
      perRole[side.who] = seen.chars;
      const enough = Object.values(seen.chars).every((count) => count > MIN_PAGE_CHARS);
      pass = pass && enough && (!side.needsControl || seen.reviewControl);
    }
    results.row({ area: "review-states", criterion: "content", shots, measured: perRole, pass });
    return shots;
  });
}

/** A Latin stand-in for the period slot, so the searched phrase stays the app's copy. */
const PERIOD_SLOT = "@period@";
const ESCALATION_SUBJECT_HEAD = EMAIL_COPY.ru.escalation.subject({
  headName: "E2E Head",
  reportPeriod: PERIOD_SLOT,
  count: 1,
});
/** The subject before the colon: the stable phrase Mailpit is searched with. */
const ESCALATION_SUBJECT = ESCALATION_SUBJECT_HEAD.slice(
  0,
  ESCALATION_SUBJECT_HEAD.indexOf(":"),
).trim();
const ESCALATION_BUTTON = EMAIL_COPY.ru.escalation.button;
const BRAND_GREEN = "#006241";

async function mailpitText(messageId: string, part: "html" | "text"): Promise<string> {
  const response = await fetch(`${MAILPIT_URL}/api/v1/message/${messageId}/${part}`);
  assert.ok(response.ok, `Mailpit ${part} part failed: ${String(response.status)}`);
  return response.text();
}

/** Escalation letter: it links the queue, keeps brand green, has a text part. */
export async function checkEscalation(
  browser: ShotBrowser,
  results: Results,
  directory: string,
): Promise<void> {
  await results.check("escalation", "letter", async () => {
    const message = await findLetter(ESCALATION_SUBJECT, HEAD_EMAIL);
    assert(message, "Mailpit has no escalation letter for the head in this run");
    const html = await mailpitText(message.ID, "html");
    const plain = await mailpitText(message.ID, "text");
    const shots = await shootLetter(browser, directory, message.ID);
    const measured = {
      queueButton: html.includes(ESCALATION_BUTTON) || plain.includes(ESCALATION_BUTTON),
      brandColor: html.toLowerCase().includes(BRAND_GREEN),
      sectionLink: /href="[^"]*\/head\/report\//u.test(html),
      queueLink: /href="[^"]*\/head\/dashboard/u.test(html),
      textVariant: plain.trim().length > 0,
    };
    const pass = Object.values(measured).every(Boolean);
    results.row({ area: "escalation", criterion: "letter", shots, measured, pass });
    return shots;
  });
}

/** Probes of one saved PDF file: the markers a tagged Onest document carries. */
async function probePdf(path: string): Promise<Record<string, unknown>> {
  const bytes = await readFile(path);
  const text = new TextDecoder("latin1").decode(bytes);
  return {
    file: basename(path),
    bytes: bytes.length,
    pages: (text.match(/\/Type\s*\/Page[^s]/gu) ?? []).length,
    tagged: /\/Marked\s*true/u.test(text),
    structured: text.includes("/StructTreeRoot"),
    fontOnest: text.includes("Onest"),
  };
}

/** Pdf chrome: the four saved PDFs are tagged, structured and Onest-typeset. */
export async function checkPdfChrome(results: Results, directory: string): Promise<void> {
  await results.check("pdf", "typeset", async () => {
    const measured: Record<string, unknown>[] = [];
    for (const kind of ["short", "long"] as const) {
      for (const locale of ["ru", "en"] as const) {
        measured.push(await probePdf(join(directory, reportFile({ directory, kind, locale }))));
      }
    }
    const pass = measured.every((entry) => entry.tagged && entry.structured && entry.fontOnest);
    results.row({ area: "pdf", criterion: "typeset", shots: [], measured, pass });
    return [];
  });
}
