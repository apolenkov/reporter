// The record circle: both letters read out of Mailpit and shot
// in the browser at 390 and 1440 in light and dark, for the lead and the head.
import assert from "node:assert/strict";

import { EMAIL_COPY } from "../../../../apps/api/src/modules/email/email-copy.js";
import { LEAD_FORM_FIXTURE } from "../../../setup/fixture-data.js";
import type { ShotBrowser } from "../../browser-runner.js";
import { type Results, shoot } from "../../criteria-support.js";

const MOBILE = 390;
const FULL_HD = 1440;
const LETTER_WIDTHS = [MOBILE, FULL_HD] as const;
const LETTER_HEIGHT = 900;
const REMINDER_SUBJECT = "Напоминание: срок отправки раздела отчёта"; // allow-cyrillic: subject under test, from email-copy.ts
/** A Latin stand-in for the period slot, so the searched phrase stays the app's copy. */
const PERIOD_SLOT = "@period@";
const RETURN_SUBJECT_HEAD = EMAIL_COPY.ru.returnedSection.subject(PERIOD_SLOT);
/** The subject after the period: the stable tail Mailpit is searched with. */
const RETURN_SUBJECT = RETURN_SUBJECT_HEAD.slice(
  RETURN_SUBJECT_HEAD.lastIndexOf(PERIOD_SLOT) + PERIOD_SLOT.length,
).trim();
const LEAD_EMAIL = LEAD_FORM_FIXTURE.leadEmail;
const HEAD_EMAIL = LEAD_FORM_FIXTURE.headEmail;

const MAILPIT_URL = process.env.MAILPIT_API_URL ?? "http://localhost:8025";

interface MailpitMessage {
  readonly ID: string;
  readonly Subject?: string;
}

interface MailpitSearch {
  readonly messages?: readonly MailpitMessage[];
}

/** The newest Mailpit message with the subject phrase, optionally for one recipient. */
async function findMessage(phrase: string, to?: string): Promise<MailpitMessage | undefined> {
  const query = to === undefined ? `subject:"${phrase}"` : `to:${to} subject:"${phrase}"`;
  const response = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(query)}`);
  assert.ok(response.ok, `Mailpit search failed: ${String(response.status)}`);
  const listing = (await response.json()) as MailpitSearch;
  const matches = (listing.messages ?? []).filter((message) =>
    (message.Subject ?? "").includes(phrase),
  );
  return matches.at(-1);
}

/** Opens one Mailpit message and shoots it at one width in one theme. */
async function shootLetterTheme(
  browser: ShotBrowser,
  job: { directory: string; message: MailpitMessage; label: string },
  combo: { width: number; theme: "light" | "dark" },
): Promise<string> {
  await browser.run(["set", "media", combo.theme]);
  await browser.run(["set", "viewport", String(combo.width), String(LETTER_HEIGHT)]);
  await browser.run(["open", `${MAILPIT_URL}/api/v1/message/${job.message.ID}/html`]);
  return shoot(
    browser,
    job.directory,
    `report-notifications-${job.label}-${combo.theme}-${String(combo.width)}`,
  );
}

async function shootMessage(
  browser: ShotBrowser,
  job: { directory: string; message: MailpitMessage; label: string },
): Promise<string[]> {
  const files: string[] = [];
  for (const width of LETTER_WIDTHS) {
    for (const theme of ["light", "dark"] as const) {
      files.push(await shootLetterTheme(browser, job, { width, theme }));
    }
  }
  await browser.run(["set", "media", "light"]);
  return files;
}

const LETTERS: readonly { label: string; phrase: string; kind: string }[] = [
  { label: "return", phrase: RETURN_SUBJECT, kind: "return" },
  { label: "reminder", phrase: REMINDER_SUBJECT, kind: "reminder" },
];
const SIDES: readonly { who: string; email: string }[] = [
  { who: "lead", email: LEAD_EMAIL },
  { who: "head", email: HEAD_EMAIL },
];

/** both letters, for the lead and for the head, at 390 and 1440 in light and dark. */
export async function checkEmails(
  browser: ShotBrowser,
  results: Results,
  directory: string,
): Promise<void> {
  for (const letter of LETTERS) {
    for (const side of SIDES) {
      await results.check("report-lifecycle", "notifications", async () => {
        await oneLetter(browser, results, { letter, side, directory });
        return [];
      });
    }
  }
}

interface LetterTarget {
  readonly letter: { label: string; phrase: string; kind: string };
  readonly side: { who: string; email: string };
}

async function oneLetter(
  browser: ShotBrowser,
  results: Results,
  target: LetterTarget & { directory: string },
): Promise<void> {
  const { directory } = target;
  const message = await findMessage(target.letter.phrase, target.side.email);
  assert(message, `Mailpit has no letter "${target.letter.phrase}" for ${target.side.who}`);
  const files = await shootMessage(browser, {
    directory,
    message,
    label: `${target.letter.label}-${target.side.who}`,
  });
  results.row({
    area: "report-lifecycle",
    criterion: "notifications",
    shots: files,
    measured: {
      letter: target.letter.kind,
      side: target.side.who,
      subject: message.Subject,
      widths: LETTER_WIDTHS,
      themes: ["light", "dark"],
    },
    pass: true,
  });
}
