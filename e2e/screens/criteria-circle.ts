// The record circle: the full circle of one record in the Russian
// UI on the minimal seed; every stage is shot at 390 and 1440, the verdict
// dialog and the returned screens at both widths, the sent lead page in both
// themes, the short and long PDFs in both languages with the exports page,
// and the reminder dispatch that feeds the Mailpit check.
import assert from "node:assert/strict";

import {
  beginTestSessions,
  close,
  closeOwnedSessions,
  command,
  disposeSessions,
  headSession,
  initializeSessions,
  refsByRole,
  reload,
} from "../lead-form/browser.js";
import { LEAD_FORM_FIXTURE, waitSnapshot } from "../lead-form/helpers.js";
import {
  headPublishes,
  openReviewQueue,
  signInSecondPerson,
} from "../lead-form/tests/circle/ru-head-steps.js";
import { POINTER, signInAsLead } from "../lead-form/tests/circle/ru-input.js";
import { RU } from "../lead-form/tests/circle/ru-labels.js";
import { submitSection } from "../lead-form/tests/circle/ru-lead-steps.js";
import {
  clickInLeadRow,
  LEAD_ROW,
  leadFixesAndResubmits,
  openProductPanel,
  returnSection,
  stageShots,
  themeShots,
  writeRecord,
} from "../lead-form/tests/circle/ru-shot-steps.js";
import { openWriteStep } from "../lead-form/week-page.js";
import { CIRCLE_TEXTS } from "../setup/fixture-data.js";
import type { ShotBrowser } from "./browser-runner.js";
import { exportAndRecordPdfs } from "./criteria-outbound.js";
import { LABELS, openAt, refsWith, type Results, waitSnap } from "./criteria-support.js";

const REPORT_LIFECYCLE = "report-lifecycle";
const RECORD = CIRCLE_TEXTS.record;
const ADDITION = CIRCLE_TEXTS.addition;
const REASON = CIRCLE_TEXTS.reason;
const FILLER_COUNT = 10;
const MOBILE = 390;
const FULL_HD = 1440;
const STAGE_WIDTHS = [MOBILE, FULL_HD] as const;
const WORK_WIDTH = 1280;
const STAGE_HEIGHT = 900;
const MINUTE_MS = 60_000;
const CIRCLE_TIMEOUT_MINUTES = 90;
const CIRCLE_TIMEOUT_MS = CIRCLE_TIMEOUT_MINUTES * MINUTE_MS;

async function clickFound(admin: ShotBrowser, label: string, name: RegExp | string): Promise<void> {
  const snap = await waitSnap(
    admin,
    label,
    (observed) => refsWith(observed, "button", name).length > 0,
  );
  const [button] = refsWith(snap, "button", name);
  assert(button, `Missing the ${label} button`);
  await admin.run(["click", `@${button[0]}`]);
}

/** The admin reopens the published period so the week can grow one more time. */
async function reopenPeriod(admin: ShotBrowser): Promise<void> {
  await openAt(admin, "/admin?tab=periods", FULL_HD);
  await clickFound(admin, "reopen trigger", /заново/iu); // allow-cyrillic: matching the Russian UI
  await clickFound(admin, "reopen confirm", LABELS.adminReopen.confirmButton);
  await waitSnap(
    admin,
    "reopen dialog closed",
    (observed) => refsWith(observed, "button", LABELS.adminReopen.confirmButton).length === 0,
  );
}

async function growAndRepublish(): Promise<void> {
  await reload();
  await openWriteStep();
  for (let index = 1; index <= FILLER_COUNT; index += 1) {
    await writeRecord(`${RECORD} · filling ${String(index)}`);
  }
  await submitSection(POINTER);
  await close(headSession());
  await signInSecondPerson("head");
  await headPublishes();
}

export function reminderQueued(snapshot: string): boolean {
  const [prefix] = LABELS.headDashboard.dispatchQueued.split("{count,");
  assert(prefix, "Expected a reminder success prefix");
  const start = snapshot.indexOf(prefix);
  return start !== -1 && /^[1-9]\d*\s/u.test(snapshot.slice(start + prefix.length));
}

/** The queue's "remind" action: the reminder email for the leads that have not submitted. */
async function sendReminder(results: Results, directory: string): Promise<string[]> {
  const session = headSession();
  await results.check(REPORT_LIFECYCLE, "notifications", async () => {
    const data = await waitSnapshot(
      (observed) => refsByRole(observed, "button", LABELS.headDashboard.sendReminder).length > 0,
      "Expected the reminder button on the dashboard",
      session,
    );
    const [ref] = refsByRole(data, "button", LABELS.headDashboard.sendReminder);
    assert(ref, "Missing the reminder button");
    await command(["click", ref], session);
    await waitSnapshot(
      (observed) => reminderQueued(observed.snapshot),
      "Expected the reminder outcome",
      session,
    );
    results.row({
      area: REPORT_LIFECYCLE,
      criterion: "notifications",
      shots: [],
      measured: { reminderDispatched: true },
      pass: true,
    });
    return [];
  });
  return stageShots(session, directory, "report-notifications-sent-head-queue");
}

const PUBLISHED_HEADER_SCRIPT = `((published, changing) => {
  const header = document.querySelector('header[data-layout-key="weekly-report-header"]')?.textContent ?? '';
  return header.includes(published) && !changing.some((state) => header.includes(state));
})`;

async function stageWriteAndRemind(
  directory: string,
  shots: string[],
  results: Results,
): Promise<void> {
  await command(["set", "viewport", String(WORK_WIDTH), String(STAGE_HEIGHT)]);
  await signInAsLead(POINTER);
  await writeRecord(RECORD);
  shots.push(...(await stageShots(undefined, directory, "report-lifecycle-written")));
  await signInSecondPerson("head");
  shots.push(...(await sendReminder(results, directory)));
  await close(headSession());
}

async function stageSubmit(directory: string, shots: string[]): Promise<void> {
  await submitSection(POINTER, async () => {
    shots.push(...(await stageShots(undefined, directory, "review-check-lead-preview")));
  });
  shots.push(...(await themeShots(undefined, directory, "report-notifications-sent-lead")));
}

async function stageReviewAndReturn(directory: string, shots: string[]): Promise<void> {
  await signInSecondPerson("head");
  await clickInLeadRow("link", LEAD_ROW.review);
  await openProductPanel(headSession(), RECORD);
  shots.push(...(await stageShots(headSession(), directory, "review-check-head-review")));
  await openReviewQueue();
  await returnSection(directory, shots, REASON);
  await close(headSession());
}

async function stageFixPublishView(directory: string, shots: string[]): Promise<void> {
  await leadFixesAndResubmits(directory, shots, { record: RECORD, addition: ADDITION });
  await signInSecondPerson("head");
  await headPublishes();
  const ready = `(${PUBLISHED_HEADER_SCRIPT})(${JSON.stringify(RU.published)}, ${JSON.stringify(RU.stillChanging)})`;
  await command(["wait", "--fn", ready], headSession());
  shots.push(...(await stageShots(headSession(), directory, "report-lifecycle-published")));
  await close(headSession());
  await signInSecondPerson("viewer");
  await command(["wait", "--fn", ready], headSession());
  await openProductPanel(headSession(), `${RECORD}${ADDITION}`);
  shots.push(...(await stageShots(headSession(), directory, "report-lifecycle-viewer-published")));
}

const REVIEW_STAGES = [
  "check-lead-preview",
  "check-head-review",
  "verdict-dialog",
  "verdict-returned-row",
  "returned-section",
] as const;

/** the check, verdict and returned screens must each exist at both stage widths. */
function recordReviewScreens(shots: readonly string[], results: Results): void {
  const seen = shots.filter((name) => name.startsWith("review-"));
  const present = new Set(seen);
  const missing = REVIEW_STAGES.flatMap((stage) =>
    STAGE_WIDTHS.filter((width) => !present.has(`review-${stage}-${String(width)}.png`)).map(
      (width) => `${stage}@${String(width)}px`,
    ),
  );
  results.row({
    area: REPORT_LIFECYCLE,
    criterion: "review-stages",
    shots: seen,
    measured:
      missing.length === 0
        ? { stages: [...REVIEW_STAGES], widths: [...STAGE_WIDTHS] }
        : { missing },
    pass: missing.length === 0,
  });
}

/** the record travels lead → head → return → fix → publish → viewer. */
async function stageCircleShots(results: Results, directory: string): Promise<string[]> {
  const shots: string[] = [];
  await stageWriteAndRemind(directory, shots, results);
  await stageSubmit(directory, shots);
  await stageReviewAndReturn(directory, shots);
  await stageFixPublishView(directory, shots);
  recordReviewScreens(shots, results);
  results.row({
    area: REPORT_LIFECYCLE,
    criterion: "publication",
    shots,
    measured: { record: RECORD, returnReason: REASON, stageWidths: STAGE_WIDTHS },
    pass: true,
  });
  return shots;
}

/** short PDF right after publishing, long PDF after reopen + growth. */
async function stagePdfs(
  results: Results,
  directory: string,
  context: { admin: ShotBrowser; head: ShotBrowser; reportId: string },
): Promise<void> {
  await exportAndRecordPdfs(context, results, {
    directory,
    kind: "short",
    reportId: context.reportId,
  });
  await reopenPeriod(context.admin);
  await growAndRepublish();
  await exportAndRecordPdfs(context, results, {
    directory,
    kind: "long",
    reportId: context.reportId,
  });
}

/** The whole circle: the Russian record journey with its shots, then both PDFs. */
export async function runCircle(
  results: Results,
  directory: string,
  { admin, head }: { admin: ShotBrowser; head: ShotBrowser },
): Promise<void> {
  await initializeSessions();
  beginTestSessions(AbortSignal.timeout(CIRCLE_TIMEOUT_MS));
  try {
    await results.check(REPORT_LIFECYCLE, "publication", async () =>
      stageCircleShots(results, directory),
    );
    await results.check(REPORT_LIFECYCLE, "pdf-export", async () => {
      await stagePdfs(results, directory, { admin, head, reportId: LEAD_FORM_FIXTURE.reportId });
      return [];
    });
  } finally {
    await closeOwnedSessions().catch(() => undefined);
    await disposeSessions();
  }
}
