// Audit measurements that need a browser, on the screens the roles live on:
// the lead's first record above the fold, the guided steps driven by keyboard,
// control labels at 320 and 360, the assistant states on every role route and
// the English build from the locale cookie. The area and criterion names in
// the rows name the audit findings they measure.
import type { Role } from "@weeklyreport/shared";

import { LEAD_FORM_FIXTURE } from "../../../setup/fixture-data.js";
import type { ShotBrowser } from "../../browser-runner.js";
import { clippedLabels, firstRowGeometry, focusStop } from "../../criteria-measure.js";
import { evalIn, openAt, type Results, setLocale, shoot, waitFn } from "../../criteria-support.js";

type Sessions = Readonly<Record<Role, ShotBrowser>>;
const FULL_HD = 1440;
const TABLET = 768;
const DESKTOP_HEIGHT = 900;
const PHONE = 390;
const PHONE_HEIGHT = 844;
const SMALL = 360;
const NARROW = 320;
const TAB_LIMIT = 60;
const GUIDED_STEPS = 3;
const LEAD_WEEK = `/reporter/report/${LEAD_FORM_FIXTURE.reportId}`;
const HEAD_REPORT = `/head/report/${LEAD_FORM_FIXTURE.reportId}`;
const RECORD_SELECTOR = "[data-testid=overview-lineage-row], main li";

const FOLD_SIZES = [
  { width: FULL_HD, height: DESKTOP_HEIGHT },
  { width: PHONE, height: PHONE_HEIGHT },
] as const;

/** First record: the lead's first record must sit above the fold on desktop and phone. */
export async function checkFirstRecord(
  lead: ShotBrowser,
  results: Results,
  directory: string,
): Promise<void> {
  await results.check("first-record", "above-fold", async () => {
    const shots: string[] = [];
    const perSize: Record<string, unknown> = {};
    let pass = true;
    for (const size of FOLD_SIZES) {
      await openAt(lead, LEAD_WEEK, size.width);
      await lead.run(["set", "viewport", String(size.width), String(size.height)]);
      const row = await firstRowGeometry(lead, RECORD_SELECTOR);
      const aboveFold = row.total > 0 && row.top >= 0 && row.top < row.viewport;
      perSize[`${String(size.width)}x${String(size.height)}`] = { ...row, aboveFold };
      shots.push(await shoot(lead, directory, `first-record-${String(size.width)}`));
      pass = pass && aboveFold;
    }
    results.row({ area: "first-record", criterion: "above-fold", shots, measured: perSize, pass });
    return shots;
  });
}

const GUIDED_TABS_SCRIPT = `(() => ({
  tabs: document.querySelectorAll('[data-guided-step]').length,
  marked: Boolean(document.querySelector('[data-guided-step][aria-current="step"]')),
}))()`;

const GUIDED_ACTIVE =
  'Boolean(document.querySelector(\'[data-guided-step="preview"][aria-current="step"]\'))';

/** Walks Tab until the preview step button holds focus; Enter activates it. */
async function openPreviewByKeyboard(lead: ShotBrowser): Promise<boolean> {
  for (let step = 0; step < TAB_LIMIT; step += 1) {
    await lead.run(["press", "Tab"]);
    const stop = await focusStop(lead);
    if (stop?.guidedStep === "preview") {
      await lead.run(["press", "Enter"]);
      await waitFn(lead, GUIDED_ACTIVE, "preview step active");
      return true;
    }
  }
  return false;
}

/** Guided steps: the guided steps render and switch by keyboard. */
export async function checkGuidedSteps(
  lead: ShotBrowser,
  results: Results,
  directory: string,
): Promise<void> {
  await results.check("guided-steps", "keyboard", async () => {
    const shots: string[] = [];
    const perWidth: Record<string, unknown> = {};
    let pass = true;
    for (const width of [FULL_HD, PHONE] as const) {
      await openAt(lead, LEAD_WEEK, width);
      const stepper = await evalIn<{ tabs: number; marked: boolean }>(lead, GUIDED_TABS_SCRIPT);
      const reached = await openPreviewByKeyboard(lead);
      perWidth[`${String(width)}px`] = { ...stepper, reached };
      shots.push(await shoot(lead, directory, `guided-steps-${String(width)}`));
      pass = pass && stepper.tabs === GUIDED_STEPS && stepper.marked && reached;
    }
    results.row({ area: "guided-steps", criterion: "keyboard", shots, measured: perWidth, pass });
    return shots;
  });
}

/** One page at one width: which control labels lose letters to the clip. */
async function labelsAtWidth(
  browser: ShotBrowser,
  job: { directory: string; who: string; path: string; width: number },
): Promise<{ clipped: string[]; shot: string }> {
  await openAt(browser, job.path, job.width);
  const clipped = await clippedLabels(browser);
  const shot = await shoot(browser, job.directory, `small-labels-${job.who}-${String(job.width)}`);
  return { clipped, shot };
}

/** Small labels: no control label is cut off at 320 and 360 on the guided and admin pages. */
export async function checkSmallLabels(
  sessions: Sessions,
  results: Results,
  directory: string,
): Promise<void> {
  const pages = [
    { who: "lead-guided", browser: sessions.lead, path: LEAD_WEEK },
    { who: "admin-period", browser: sessions.admin, path: "/admin?tab=periods" },
  ] as const;
  for (const page of pages) {
    await results.check("small-labels", "no-clip", async () => {
      const shots: string[] = [];
      const perWidth: Record<string, unknown> = {};
      let pass = true;
      for (const width of [NARROW, SMALL] as const) {
        const job = { ...page, directory, width };
        const seen = await labelsAtWidth(page.browser, job);
        shots.push(seen.shot);
        perWidth[`${String(width)}px`] = seen.clipped;
        pass = pass && seen.clipped.length === 0;
      }
      results.row({ area: "small-labels", criterion: "no-clip", shots, measured: perWidth, pass });
      return shots;
    });
  }
}

const ASSISTANT_SCRIPT = String.raw`(() => {
  const trigger = document.querySelector('[data-testid=lead-report-assistant-trigger]');
  if (!trigger) return { present: false, disabled: true, label: '' };
  return {
    present: true,
    disabled: trigger.getAttribute('aria-disabled') === 'true',
    label: ((trigger.getAttribute('aria-label') ?? '') + ' ' + (trigger.textContent ?? ''))
      .replace(/\s+/g, ' ').trim().slice(0, 60),
  };
})()`;

interface AssistantState {
  readonly present: boolean;
  readonly disabled: boolean;
  readonly label: string;
}

const ASSISTANT_ROUTES = [
  { who: "lead" as Role, id: "lead-report", path: LEAD_WEEK },
  { who: "lead" as Role, id: "lead-trends", path: "/reports/trends" },
  { who: "head" as Role, id: "head-report", path: HEAD_REPORT },
  { who: "viewer" as Role, id: "viewer-trends", path: "/reports/trends" },
  { who: "admin" as Role, id: "admin-head", path: "/head/dashboard" },
] as const;

/** Assistant: the assistant announces a state on every role route. */
export async function checkAssistant(
  sessions: Sessions,
  results: Results,
  directory: string,
): Promise<void> {
  for (const route of ASSISTANT_ROUTES) {
    await results.check("assistant", "announce", async () => {
      const browser = sessions[route.who];
      await openAt(browser, route.path, FULL_HD);
      const state = await evalIn<AssistantState>(browser, ASSISTANT_SCRIPT);
      const shots: string[] = [];
      if (route.id === "lead-report") {
        shots.push(await shoot(browser, directory, "assistant-announce-lead-report"));
      }
      results.row({
        area: "assistant",
        criterion: "announce",
        shots,
        measured: { route: route.id, ...state },
        pass: state.present && state.label !== "",
      });
      return shots;
    });
  }
}

const EN_WIDTHS = [FULL_HD, TABLET, PHONE, NARROW] as const;

const EN_STATE_SCRIPT = `(() => ({
  lang: document.documentElement.getAttribute('lang') ?? '',
  overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) >
    document.documentElement.clientWidth + 1,
}))()`;

/** One role in English at one width: the shell answers in the cookie's language. */
async function englishAtWidth(
  browser: ShotBrowser,
  job: { directory: string; who: string; path: string },
  width: number,
): Promise<{ lang: string; overflow: boolean; shot: string }> {
  await openAt(browser, job.path, width);
  const state = await evalIn<{ lang: string; overflow: boolean }>(browser, EN_STATE_SCRIPT);
  const shot = await shoot(browser, job.directory, `english-${job.who}-en-${String(width)}`);
  return { ...state, shot };
}

const EN_PATHS = {
  lead: "/reports",
  head: "/head/dashboard",
  viewer: "/reports/latest",
  admin: "/admin?tab=users",
} as const;

/** English: the locale cookie renders each role's home in English. */
export async function checkEnglishScreens(
  sessions: Sessions,
  results: Results,
  directory: string,
): Promise<void> {
  for (const who of ["lead", "head", "viewer", "admin"] as const) {
    await results.check("english", "home", async () => {
      const job = { directory, who, path: EN_PATHS[who] };
      await setLocale(sessions[who], "en");
      const shots: string[] = [];
      const perWidth: Record<string, unknown> = {};
      let pass = true;
      for (const width of EN_WIDTHS) {
        const seen = await englishAtWidth(sessions[who], job, width);
        shots.push(seen.shot);
        perWidth[`${String(width)}px`] = { lang: seen.lang, overflow: seen.overflow };
        pass = pass && seen.lang === "en" && !seen.overflow;
      }
      await setLocale(sessions[who], "ru");
      await openAt(sessions[who], job.path, FULL_HD);
      results.row({ area: "english", criterion: "home", shots, measured: perWidth, pass });
      return shots;
    });
  }
}
