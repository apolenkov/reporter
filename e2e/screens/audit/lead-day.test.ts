// The "lead day" run: one lead's working day in the Russian interface at 1440
// and 360, measured after every action. Each step reads the top and left edge
// of the entry field, of the button it pressed, of the first card header and
// of the tab row before and after the action, plus what holds focus, how many
// presses the step took, whether the page scrolled on its own, and which card
// buttons stay hidden until hover (opacity and visibility compared around a
// pointer move over the header). A shift never fails the run — it is one TSV
// line; only a step whose control never arrives fails it. Every selector is a
// role and a dictionary label, so the walk fits the current cards and the
// coming field-on-top cards alike. Output: lead-day.tsv plus one full-page
// screenshot per step, named by its step number, in $SHOTS_DIR.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

import { LOCALE_COOKIE } from "@weeklyreport/shared";

import {
  beginTestSessions,
  closeOwnedSessions,
  command,
  disposeSessions,
  initializeSessions,
  refsByRole,
  waitText,
} from "../../lead-form/browser.js";
import { scopeSnapshot, waitClosed, waitScope } from "../../lead-form/helpers.js";
import { waitSnapshot } from "../../lead-form/overview/wait-snapshot.js";
import { POINTER, signInAsLead } from "../../lead-form/tests/circle/ru-input.js";
import {
  editTrigger,
  RU,
  statusPrefix,
  WEEK_HEADING,
} from "../../lead-form/tests/circle/ru-labels.js";
import { RECORD_PRODUCT } from "../../lead-form/tests/circle/ru-lead-steps.js";
import { verifyInstalledAgentBrowser } from "../../setup/environment/agent-browser-version.js";
import { E2E_BASE_URL } from "../../setup/environment/base-url.js";
import { LEAD_FORM_FIXTURE } from "../../setup/fixture-data.js";
import { prepareE2eData } from "../../setup/lane/reset.js";
import { SHOTS_DIR_ENV, shotsDirectory } from "../screen-catalog.js";
import { fillRecordForm } from "./lead-day-forms.js";
import { DAY, decisionForm, type EntryWeek, riskForm, unitCard } from "./lead-day-labels.js";
import { markProbe, open, waitFn, waitSaved } from "./lead-day-probe.js";
import {
  createDayRun,
  createTsv,
  type DayRun,
  type Scope,
  type StepPlan,
} from "./lead-day-support.js";

const WIDE = 1440;
const PHONE = 360;
const VIEWPORT_HEIGHT = 900;
const TALL_SUBMIT_HEIGHT = 1400;
const TEST_TIMEOUT_MS = 60 * 60_000;
const EXPECTED_STEPS = 30;

const doneText = (index: number): string => `E2E день лида: сделано ${String(index)}`; // allow-cyrillic: typed into the Russian UI
const planText = (index: number): string => `E2E день лида: план ${String(index)}`; // allow-cyrillic: typed into the Russian UI
const RISK_TEXT = "E2E день лида: риск задержки подрядчика"; // allow-cyrillic: typed into the Russian UI
const DECISION_TEXT = "E2E день лида: релиз перенесён на четверг"; // allow-cyrillic: typed into the Russian UI

const weekPath = (reportId: string): string => `/reporter/report/${reportId}`;
const field = (label: string): RegExp => new RegExp(`^${label}$`, "u");

async function waitReadable(text: string): Promise<void> {
  await waitSnapshot((data) => data.snapshot.includes(text), `Expected readable text: ${text}`);
}

/** The question the entry field asks at rest, compared with the dictionary. */
async function entryQuestion(): Promise<readonly (readonly string[])[]> {
  const data = await command([
    "eval",
    `(() => { const field = document.querySelector('main textarea');
      const asked = field?.placeholder ?? "нет"; // allow-cyrillic: report value
      const expected = ${JSON.stringify([DAY.doneQuestion, DAY.planQuestion])};
      return ["поле-вопрос", asked, expected.join(" / "), // allow-cyrillic: report values
        expected.includes(asked) ? "совпало" : "разные"]; })()`,
  ]);
  return [data.result as readonly string[]];
}

/** One lead day at one width: the steps of the brief, in the walked order. */
function journey(run: DayRun): readonly StepPlan[] {
  const F = LEAD_FORM_FIXTURE;
  const activityName = unitCard(F.activityName, "activity");
  const carriedName = unitCard(F.carriedProductName, "product");
  const activity: Scope = { role: "article", name: activityName };
  const carried: Scope = { role: "article", name: carriedName };
  const carryRegion: Scope = { role: "region", name: DAY.carryRegion };
  const previewRegion: Scope = { role: "region", name: DAY.previewRegion };
  const overviewRegion: Scope = { role: "region", name: RU.overview };

  const addRecord =
    (unit: string, week: EntryWeek, text: string) =>
    async (): Promise<readonly (readonly string[])[]> => {
      await run.typeEntry(unit, week, text);
      await waitReadable(text);
      await waitSaved();
      return [];
    };

  return [
    {
      action: "открыть пустую неделю", // allow-cyrillic: report text
      work: async () => {
        await open(weekPath(F.futureReportId));
        await waitScope(WEEK_HEADING);
        return [];
      },
    },
    {
      action: "открыть заполненную неделю", // allow-cyrillic: report text
      work: async () => {
        await open(weekPath(F.reportId));
        await waitScope(WEEK_HEADING);
        return [];
      },
    },
    {
      action: "вкладка «Эта и следующая»", // allow-cyrillic: report text
      work: async () => {
        await run.clickRole("button", DAY.stepWrite, { probe: '[data-guided-step="write"]' });
        await waitScope(overviewRegion);
        return await entryQuestion();
      },
    },
    // Five done records and three plans, spread over the units the demo
    // week has: only the activity needs no stage choice, and the products
    // get the current items the submit check later demands.
    { action: "запись 1 из 5", work: addRecord(RECORD_PRODUCT, "current", doneText(1)) }, // allow-cyrillic: report text
    { action: "запись 2 из 5", work: addRecord(F.singleStageProductName, "current", doneText(2)) }, // allow-cyrillic: report text
    { action: "запись 3 из 5", work: addRecord(F.activityName, "current", doneText(3)) }, // allow-cyrillic: report text
    { action: "запись 4 из 5", work: addRecord(F.activityName, "current", doneText(4)) }, // allow-cyrillic: report text
    { action: "запись 5 из 5", work: addRecord(F.activityName, "current", doneText(5)) }, // allow-cyrillic: report text
    { action: "план 1 из 3", work: addRecord(F.activityName, "next", planText(1)) }, // allow-cyrillic: report text
    { action: "план 2 из 3", work: addRecord(F.activityName, "next", planText(2)) }, // allow-cyrillic: report text
    { action: "план 3 из 3", work: addRecord(F.activityName, "next", planText(3)) }, // allow-cyrillic: report text
    {
      action: "закрыть поле ввода", // allow-cyrillic: report text
      work: async () => {
        await run.pressKey("Escape");
        await waitSaved();
        return [];
      },
    },
    {
      action: "поправить запись", // allow-cyrillic: report text
      work: async () => {
        const original = doneText(5);
        const edited = `${original}, проверили регрессию`; // allow-cyrillic: typed into the Russian UI
        await run.clickRole("button", editTrigger(original), {
          probe: `[aria-label="${editTrigger(original)}"]`,
        });
        // The inline editor is a labelled textbox; fill it, then leave the
        // field, as a click elsewhere on the page does, to save.
        await run.fill(await run.findRef("textbox", RU.textEditor), edited);
        await run.tap(await run.findRef(WEEK_HEADING.role, WEEK_HEADING.name));
        await waitReadable(edited);
        await waitSaved();
        return [];
      },
    },
    {
      action: "сменить статус", // allow-cyrillic: report text
      work: async () => {
        await run.clickRole("button", RU.unsetStatus, {
          inside: carried,
          probe: `article[aria-label=${JSON.stringify(carriedName)}] button[aria-label=${JSON.stringify(RU.unsetStatus)}]`,
        });
        await run.clickRole("menuitem", RU.inProgress);
        const prefix = statusPrefix(F.carriedText);
        await waitSnapshot(
          (observed) =>
            Object.values(observed.refs).some((item) => item.name?.startsWith(prefix) === true),
          "Expected the chosen status on the carried item",
        );
        await waitSaved();
        return [];
      },
    },
    {
      action: "добавить риск", // allow-cyrillic: report text
      work: async () => {
        await fillRecordForm(run, {
          addLabel: DAY.addRisk,
          formName: riskForm(F.activityName),
          inside: activity,
          mainField: field(DAY.riskField),
          mainText: RISK_TEXT,
          details: [
            [field(DAY.impactField), `${RISK_TEXT} — влияние`], // allow-cyrillic: typed into the Russian UI
            [field(DAY.mitigationField), "Переносим срок на четверг"], // allow-cyrillic: typed into the Russian UI
          ],
          saveLabel: DAY.saveRisk,
        });
        return [];
      },
    },
    {
      action: "добавить решение", // allow-cyrillic: report text
      work: async () => {
        await fillRecordForm(run, {
          addLabel: DAY.addDecision,
          formName: decisionForm(F.activityName),
          inside: activity,
          mainField: field(DAY.decisionField),
          mainText: DECISION_TEXT,
          details: [[field(DAY.impactField), `${DECISION_TEXT} — влияние`]], // allow-cyrillic: typed into the Russian UI
          saveLabel: DAY.saveDecision,
        });
        return [];
      },
    },
    {
      action: "свернуть карточку", // allow-cyrillic: report text
      work: async () => {
        await markProbe("main article [data-unit-collapse]");
        await run.tap(await run.findRef("button", /^Свернуть /u)); // allow-cyrillic: the label prefix names the collapse control
        await waitFn(
          `document.querySelector('main article [data-unit-collapse]')?.getAttribute('aria-expanded') === 'false'`,
        );
        return [];
      },
    },
    {
      action: "развернуть карточку", // allow-cyrillic: report text
      work: async () => {
        await markProbe("main article [data-unit-collapse]");
        await run.tap(await run.findRef("button", /^Развернуть /u)); // allow-cyrillic: the label prefix names the expand control
        await waitFn(
          `document.querySelector('main article [data-unit-collapse]')?.getAttribute('aria-expanded') === 'true'`,
        );
        return [];
      },
    },
    {
      action: "свернуть все", // allow-cyrillic: report text
      work: async () => {
        const notes = await run.clickWhenShown(DAY.collapseAll);
        if (notes.length === 0) {
          await waitFn(
            `[...document.querySelectorAll('main article [data-unit-collapse]')].every((b) => b.getAttribute('aria-expanded') === 'false')`,
          );
        }
        return notes;
      },
    },
    {
      action: "развернуть все", // allow-cyrillic: report text
      work: async () => {
        const notes = await run.clickWhenShown(DAY.expandAll);
        if (notes.length === 0) {
          await waitFn(
            `[...document.querySelectorAll('main article [data-unit-collapse]')].every((b) => b.getAttribute('aria-expanded') === 'true')`,
          );
        }
        return notes;
      },
    },
    {
      action: "обновить страницу", // allow-cyrillic: report text
      hover: false,
      work: async () => {
        await command(["reload"]);
        await waitScope(WEEK_HEADING);
        return [];
      },
    },
    {
      action: "разобрать прошлую неделю", // allow-cyrillic: report text
      work: async () => {
        await run.clickRole("button", DAY.stepCarry, { probe: '[data-guided-step="carry"]' });
        await waitScope(carryRegion);
        // One checkbox marks every candidate row; the decision group stays
        // disabled until something is marked, then one button decides them all.
        await run.clickRole("checkbox", DAY.carrySelectAll, { inside: carryRegion });
        await waitFn(
          `[...document.querySelectorAll('[aria-label=${JSON.stringify(DAY.carryDecisions)}] button')].some((b) => !b.disabled)`,
        );
        await run.clickRole("button", DAY.carryToThisWeek, {
          inside: { role: "group", name: DAY.carryDecisions },
          probe: `[aria-label=${JSON.stringify(DAY.carryDecisions)}] button`,
        });
        await run.tap(await run.findRef("button", DAY.apply, carryRegion));
        await waitFn(
          `document.querySelector('ul[aria-label=${JSON.stringify(DAY.carryList)}]') === null`,
        );
        return [];
      },
    },
    {
      action: "вернуться в «Эта и следующая»", // allow-cyrillic: report text
      work: async () => {
        await run.clickRole("button", RU.toWrite);
        await waitScope(overviewRegion);
        return [];
      },
    },
    {
      action: "открыть «Проверку»", // allow-cyrillic: report text
      work: async () => {
        await run.clickRole("button", DAY.stepCheck, { probe: '[data-guided-step="preview"]' });
        await waitScope(previewRegion);
        return [];
      },
    },
    {
      action: "перейти к ошибке", // allow-cyrillic: report text
      hover: false,
      work: async () => {
        const links = await command([
          "eval",
          `document.querySelectorAll('#overview-readiness a[href^="#"]').length`,
        ]);
        const count = links.result;
        if (typeof count !== "number" || count === 0) {
          return [["ошибки", "нет", "нет", "0"]]; // allow-cyrillic: report value
        }
        await markProbe('#overview-readiness a[href^="#"]');
        await run.tap('#overview-readiness a[href^="#"]');
        await waitScope(overviewRegion);
        return [["ошибки", String(count), "перешли", "—"]]; // allow-cyrillic: report value
      },
    },
    {
      action: "вернуться в «Проверку»", // allow-cyrillic: report text
      work: async () => {
        await run.clickRole("button", DAY.stepCheck, { probe: '[data-guided-step="preview"]' });
        await waitScope(previewRegion);
        return [];
      },
    },
    {
      action: "отправить", // allow-cyrillic: report text
      hover: false,
      work: async () => {
        // The confirmation lists every unset status and needs a tall window.
        await command(["set", "viewport", String(run.width), String(TALL_SUBMIT_HEIGHT)]);
        try {
          await run.clickRole("button", RU.confirmAndSubmit);
          const dialog: Scope = { role: "alertdialog", name: RU.confirmTitle };
          const contents = scopeSnapshot(await waitScope(dialog), dialog.role, dialog.name);
          const label = RU.confirmButtons.find(
            (one) => refsByRole(contents, "button", one).length > 0,
          );
          assert(label !== undefined, "The confirmation dialog shows no submit button");
          await run.tap(await run.findRef("button", label, dialog));
          await waitText(RU.submittedToast);
          await waitClosed(dialog);
        } finally {
          await command(["set", "viewport", String(run.width), String(VIEWPORT_HEIGHT)]);
        }
        return [];
      },
    },
    {
      action: "посмотреть отправленное", // allow-cyrillic: report text
      hover: false,
      work: async () => {
        await waitScope({ role: "button", name: RU.requestReopen });
        const state = await command([
          "eval",
          `(() => { const el = document.querySelector('main');
            return ["отправлено", /Отправлен/u.test(el?.textContent ?? "") ? "да" : "нет", "да", "—"]; })()`, // allow-cyrillic: report value
        ]);
        return [state.result as readonly string[]];
      },
    },
    {
      action: "открыть слайды", // allow-cyrillic: report text
      hover: false,
      work: async () => {
        await open(`${weekPath(F.reportId)}?mode=slides`);
        await waitSnapshot(
          (data) => data.snapshot.includes(DAY.deck),
          "the slide deck of the submitted week",
        );
        return [];
      },
    },
    {
      action: "следующий слайд", // allow-cyrillic: report text
      hover: false,
      work: async () => {
        await run.clickRole("button", DAY.nextSlide, {
          probe: `[aria-label=${JSON.stringify(DAY.nextSlide)}]`,
        });
        return [];
      },
    },
  ];
}

interface WalkTarget {
  readonly width: number;
  readonly directory: string;
  readonly file: string;
  readonly signal: AbortSignal;
}

/** One width's day: reset stand, sign in as the lead, walk every step. */
async function walkWidth(target: WalkTarget): Promise<number> {
  const { width, directory, file, signal } = target;
  beginTestSessions(signal);
  try {
    // The day submits the week it wrote, so the stand is reset first.
    await prepareE2eData("demo", signal);
    await command(["set", "viewport", String(width), String(VIEWPORT_HEIGHT)]);
    await command(["cookies", "set", LOCALE_COOKIE, "ru", "--url", E2E_BASE_URL]);
    await signInAsLead(POINTER);
    const run = createDayRun({ directory, file, width });
    for (const [index, plan] of journey(run).entries()) {
      await run.step(index + 1, plan);
    }
    return run.rows;
  } finally {
    await closeOwnedSessions().catch(() => undefined);
  }
}

void test(
  "the lead-day run walks one lead day and records what moved after every action",
  { timeout: TEST_TIMEOUT_MS },
  async () => {
    const directory = shotsDirectory(process.env[SHOTS_DIR_ENV]);
    await mkdir(directory, { recursive: true });
    const file = join(directory, "lead-day.tsv");
    await createTsv(file);
    const signal = AbortSignal.timeout(TEST_TIMEOUT_MS);
    await verifyInstalledAgentBrowser(signal);
    await initializeSessions(signal);
    const rows = await walkWidths(directory, file, signal).finally(async () => {
      await disposeSessions().catch(() => undefined);
    });
    assert(
      rows.walked === EXPECTED_STEPS * 2,
      `The lead-day walk stopped at ${String(rows.walked)}`,
    );
    assert(rows.measured > 0, "the lead-day run wrote no measure rows");
    // allow-cyrillic: the closing summary line is written for the owner
    console.log(
      `Итог: шагов ${String(rows.walked)}, строк замеров ${String(rows.measured)} в lead-day.tsv`,
    );
  },
);

async function walkWidths(
  directory: string,
  file: string,
  signal: AbortSignal,
): Promise<{ walked: number; measured: number }> {
  let walked = 0;
  let measured = 0;
  for (const width of [WIDE, PHONE]) {
    measured += await walkWidth({ width, directory, file, signal });
    walked += EXPECTED_STEPS;
  }
  return { walked, measured };
}
