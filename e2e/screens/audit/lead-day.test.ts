// The "lead day" run: one lead's working day in the Russian interface at 1440
// and 360, measured after every action. Each step reads the top and left edge
// of the entry field, of the button it pressed, of the first card header and
// of the tab row before and after the action, plus what holds focus, how many
// presses the step took, whether the page scrolled on its own, and which card
// buttons stay hidden until hover (opacity and visibility compared around a
// pointer move over the header). A missing entry field or a shift over one CSS pixel
// after a save fails the step. Every selector is a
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
import { confirmProgress, fillRecordForm, waitVisibleRecord } from "./lead-day-forms.js";
import {
  DAY,
  decisionForm,
  entryLine,
  type EntryWeek,
  riskForm,
  unitCard,
} from "./lead-day-labels.js";
import { verifyWeekLayout } from "./lead-day-layout.js";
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
const EXPECTED_STEPS = 32;

const doneText = (index: number): string => `E2E lead day: completed task ${String(index)}`;
const planText = (index: number): string => `E2E lead day: plan ${String(index)}`;
const RISK_TEXT = "E2E lead day: contractor delay risk";
const DECISION_TEXT = "E2E lead day: release moved to Thursday";

const weekPath = (reportId: string): string => `/reporter/report/${reportId}`;
const field = (label: string): RegExp => new RegExp(`^${label}$`, "u");

async function waitReadable(text: string): Promise<void> {
  await waitSnapshot((data) => data.snapshot.includes(text), `Expected readable text: ${text}`);
}

/** Read rendered lines inside this card, excluding hidden copies and notifications. */
async function entryOrder(card: string, count: number): Promise<readonly string[]> {
  const selector = `main article[aria-label=${JSON.stringify(card)}]`;
  const data = await command([
    "eval",
    `document.querySelector(${JSON.stringify(selector)})?.innerText`,
  ]);
  assert.equal(typeof data.result, "string", "Expected a visible activity card");
  const actual = Array.from(
    String(data.result).matchAll(/E2E lead day: completed task (\d+)/gu),
    (match) => Number(match[1]),
  );
  const expected = Array.from({ length: count }, (_, index) => index + 1);
  assert.deepEqual(actual, expected, "Activity entries must stay in input order");
  return ["entry-order", expected.join(","), actual.join(","), "0"];
}

/** The question the entry field asks at rest, compared with the dictionary. */
async function entryQuestion(): Promise<readonly (readonly string[])[]> {
  const data = await command([
    "eval",
    `(() => { const field = document.querySelector('main textarea');
      const asked = field?.placeholder ?? "none";
      const expected = ${JSON.stringify([DAY.doneQuestion, DAY.planQuestion])};
      return ["field-question", asked, expected.join(" / "),
        expected.includes(asked) ? "match" : "mismatch"]; })()`,
  ]);
  return [data.result as readonly string[]];
}

/** The minimal open draft has just one item. Delete it through the normal editor. */
async function emptyDraft(run: DayRun): Promise<void> {
  await run.clickRole("button", DAY.stepWrite);
  await waitScope({ role: "region", name: RU.overview });
  await run.clickRole("button", DAY.editMinimal);
  await run.clickRole("button", DAY.delete);
  const inside = { role: "alertdialog", name: DAY.deleteTitle };
  await waitScope(inside);
  await run.clickRole("button", DAY.delete, { inside });
  await waitText(DAY.entryDeleted);
  await waitClosed(inside);
}

/** One lead day at one width: the steps of the brief, in the walked order. */
function journey(run: DayRun, signal: AbortSignal): readonly StepPlan[] {
  const F = LEAD_FORM_FIXTURE;
  const activityName = unitCard(F.activityName, "activity");
  const carriedName = unitCard(F.carriedProductName, "product");
  const activity: Scope = { role: "article", name: activityName };
  const carried: Scope = { role: "article", name: carriedName };
  const carryRegion: Scope = { role: "region", name: DAY.carryRegion };
  const previewRegion: Scope = { role: "region", name: DAY.previewRegion };
  const overviewRegion: Scope = { role: "region", name: RU.overview };

  const addRecord = (unit: string, week: EntryWeek, index: number): StepPlan => {
    const product = unit !== F.activityName;
    const action =
      week === "current" ? `record ${String(index)} of 5` : `plan ${String(index)} of 3`;
    const entry = week === "current" ? doneText(index) : planText(index);
    return {
      action: product ? `product update ${String(index)}` : action,
      fieldLabel: entryLine(unit, week),
      work: async () => {
        const text = product ? `E2E product update ${String(index)}` : entry;
        await run.typeEntry(unit, week, text);
        await waitReadable(text);
        await waitSaved();
        return !product && week === "current" ? [await entryOrder(activityName, index)] : [];
      },
    };
  };

  return [
    {
      action: "open empty week",
      work: async () => {
        await open(weekPath(F.reportId));
        await waitScope(WEEK_HEADING);
        await run.clickRole("button", DAY.stepWrite);
        await waitScope(overviewRegion);
        await waitFn("Boolean(document.querySelector('main textarea:enabled'))");
        const rows = await command(["get", "count", "main .overview-record"]);
        assert.equal(rows.count, 0, "The open draft must have no records after reload");
        return [["records", "0", String(rows.count), "0"]];
      },
    },
    {
      action: "open populated week",
      work: async () => {
        await command(["open", "about:blank"]);
        await prepareE2eData("demo", signal);
        await signInAsLead(POINTER);
        await open(weekPath(F.reportId));
        await waitScope(WEEK_HEADING);
        return [];
      },
    },
    {
      action: "select This and next",
      work: async () => {
        await run.clickRole("button", DAY.stepWrite, { probe: '[data-guided-step="write"]' });
        await waitScope(overviewRegion);
        return await entryQuestion();
      },
    },
    addRecord(F.activityName, "current", 1),
    addRecord(F.activityName, "current", 2),
    addRecord(F.activityName, "current", 3),
    addRecord(F.activityName, "current", 4),
    addRecord(F.activityName, "current", 5),
    addRecord(F.activityName, "next", 1),
    addRecord(F.activityName, "next", 2),
    addRecord(F.activityName, "next", 3),
    // These products need their own updates before the week can be submitted.
    addRecord(RECORD_PRODUCT, "current", 1),
    addRecord(F.singleStageProductName, "current", 2),
    {
      action: "close entry field",
      work: async () => {
        await run.pressKey("Escape");
        await waitSaved();
        return [];
      },
    },
    {
      action: "edit record",
      work: async () => {
        const original = doneText(5);
        const edited = `${original}, regression checked`;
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
      action: "change status",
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
        await verifyWeekLayout(run);
        return [];
      },
    },
    {
      action: "add risk",
      work: async () => {
        await fillRecordForm(run, {
          addLabel: DAY.addRisk,
          formName: riskForm(F.activityName),
          inside: activity,
          mainField: field(DAY.riskField),
          mainText: RISK_TEXT,
          details: [
            [field(DAY.impactField), `${RISK_TEXT} — impact`],
            [field(DAY.mitigationField), "Move the deadline to Thursday"],
          ],
          saveLabel: DAY.saveRisk,
        });
        await waitVisibleRecord(activityName, "risk", RISK_TEXT);
        return [];
      },
    },
    {
      action: "add decision",
      work: async () => {
        await fillRecordForm(run, {
          addLabel: DAY.addDecision,
          formName: decisionForm(F.activityName),
          inside: activity,
          mainField: field(DAY.decisionField),
          mainText: DECISION_TEXT,
          details: [[field(DAY.impactField), `${DECISION_TEXT} — impact`]],
          saveLabel: DAY.saveDecision,
        });
        await waitVisibleRecord(activityName, "decision", DECISION_TEXT);
        return [];
      },
    },
    {
      action: "collapse card",
      work: async () => {
        await run.clickRole("button", DAY.collapse(RECORD_PRODUCT), {
          probe: `button[data-unit-collapse][aria-label=${JSON.stringify(DAY.collapse(RECORD_PRODUCT))}]`,
        });
        await waitFn(
          `document.querySelector('main article [data-lead-day-probe]')?.getAttribute('aria-expanded') === 'false'`,
        );
        return [];
      },
    },
    {
      action: "expand card",
      work: async () => {
        await run.clickRole("button", DAY.expand(RECORD_PRODUCT), {
          probe: `button[data-unit-collapse][aria-label=${JSON.stringify(DAY.expand(RECORD_PRODUCT))}]`,
        });
        await waitFn(
          `document.querySelector('main article [data-lead-day-probe]')?.getAttribute('aria-expanded') === 'true'`,
        );
        return [];
      },
    },
    {
      action: "collapse all",
      work: async () => {
        await run.clickRole("button", DAY.collapseAll);
        await waitFn(
          `[...document.querySelectorAll('main article [data-unit-collapse]')].every((b) => b.getAttribute('aria-expanded') === 'false')`,
        );
        return [];
      },
    },
    {
      action: "expand all",
      work: async () => {
        await run.clickRole("button", DAY.expandAll);
        await waitFn(
          `[...document.querySelectorAll('main article [data-unit-collapse]')].every((b) => b.getAttribute('aria-expanded') === 'true')`,
        );
        return [];
      },
    },
    {
      action: "reload page",
      hover: false,
      work: async () => {
        await command(["reload"]);
        await waitScope(WEEK_HEADING);
        return [];
      },
    },
    {
      action: "review last week",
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
      action: "return to This and next",
      work: async () => {
        await run.clickRole("button", RU.toWrite);
        await waitScope(overviewRegion);
        return [await entryOrder(activityName, 5)];
      },
    },
    {
      action: "open Review",
      work: async () => {
        await run.clickRole("button", DAY.stepCheck, { probe: '[data-guided-step="preview"]' });
        await waitScope(previewRegion);
        return [];
      },
    },
    {
      action: "go to error",
      hover: false,
      work: async () => {
        const links = await command([
          "eval",
          `document.querySelectorAll('#overview-readiness a[href^="#"]').length`,
        ]);
        const count = links.result;
        if (typeof count !== "number" || count === 0) {
          return [["errors", "none", "none", "0"]];
        }
        await markProbe('#overview-readiness a[href^="#"]');
        await run.tap("#overview-readiness a[data-lead-day-probe]");
        await waitScope(overviewRegion);
        const resolved = await confirmProgress(run);
        return [
          ["errors", String(count), "navigated", "—"],
          ["progress", String(resolved), "0", String(-resolved)],
        ];
      },
    },
    {
      action: "return to Review",
      work: async () => {
        await run.clickRole("button", DAY.stepCheck, { probe: '[data-guided-step="preview"]' });
        await waitScope(previewRegion);
        return [];
      },
    },
    {
      action: "submit",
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
      action: "view submitted report",
      hover: false,
      work: async () => {
        await waitScope({ role: "button", name: RU.requestReopen });
        const state = await command([
          "eval",
          `(() => { const el = document.querySelector('main');
            return ["submitted", (el?.textContent ?? "").includes(${JSON.stringify(DAY.submitted)}) ? "yes" : "no", "yes", "—"]; })()`,
        ]);
        return [state.result as readonly string[], await entryOrder(activityName, 5)];
      },
    },
    {
      action: "open slides",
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
      action: "next slide",
      hover: false,
      work: async () => {
        await waitFn(
          `Boolean(document.querySelector('[data-testid="slide-card-0"][aria-current="true"]'))`,
        );
        await run.tap('button[data-testid="slide-card-1"]');
        await waitFn(
          `Boolean(document.querySelector('[data-testid="slide-card-1"][aria-current="true"]'))`,
        );
        return [["slide", "1", "2", "1"]];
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
    await prepareE2eData("minimal", signal);
    await command(["set", "viewport", String(width), String(VIEWPORT_HEIGHT)]);
    await command(["cookies", "set", LOCALE_COOKIE, "ru", "--url", E2E_BASE_URL]);
    await signInAsLead(POINTER);
    const run = createDayRun({ directory, file, width });
    await emptyDraft(run);
    const steps = journey(run, signal);
    assert.equal(steps.length, EXPECTED_STEPS);
    for (const [index, plan] of steps.entries()) {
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
    console.log(
      `Total steps: ${String(rows.walked)}, measurements: ${String(rows.measured)} in lead-day.tsv`,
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
