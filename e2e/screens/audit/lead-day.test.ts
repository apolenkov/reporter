// A lead's day in Russian at 1440 and 360. Each action writes a screenshot
// and its anchors, focus, presses, scroll and hover changes to lead-day.tsv.
// A missing field or a shift over one CSS pixel after saving fails the step.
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
import { centerControl } from "../../lead-form/focus.js";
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
  checkPhoneRecords,
  DAY,
  DECISION_TEXT,
  decisionForm,
  DONE_COUNT,
  doneText,
  editedText,
  entryLine,
  entryOrder,
  entryQuestion,
  type EntryWeek,
  PLAN_COUNT,
  planText,
  productText,
  RISK_TEXT,
  riskForm,
  unitCard,
} from "./lead-day-labels.js";
import { verifyWeekLayout } from "./lead-day-layout.js";
import { markProbe, open, waitFn, waitSaved } from "./lead-day-probe.js";
import {
  createDayRun,
  createTsv,
  type DayRun,
  openPhoneCard,
  PHONE,
  type Scope,
  type StepPlan,
  togglePhoneCard,
  waitPhoneCard,
} from "./lead-day-support.js";

const WIDE = 1440;
const VIEWPORT_HEIGHT = 900;
const TALL_SUBMIT_HEIGHT = 1400;
const TEST_TIMEOUT_MS = 60 * 60_000;
const EXPECTED_STEPS = 32;

const weekPath = (reportId: string): string => `/reporter/report/${reportId}`;
const field = (label: string): RegExp => new RegExp(`^${label}$`, "u");

async function waitReadable(text: string): Promise<void> {
  await waitSnapshot((data) => data.snapshot.includes(text), `Expected readable text: ${text}`);
}

/** The minimal open draft has just one item. Delete it through the normal editor. */
async function emptyDraft(run: DayRun): Promise<void> {
  await run.clickRole("button", DAY.stepWrite);
  await waitScope({ role: "region", name: RU.overview });
  if (run.width === PHONE) {
    await waitPhoneCard(unitCard(LEAD_FORM_FIXTURE.productName, "product"));
    const trigger = await run.findRef("button", editTrigger(DAY.minimal));
    await centerControl(trigger);
    await run.tap(trigger);
    await waitScope(DAY.phoneRecord);
    await run.tap(await run.findRef("button", DAY.phoneMore, DAY.phoneRecord));
    await run.clickRole("button", DAY.delete, { inside: DAY.phoneRecord });
  } else {
    await run.clickRole("button", DAY.editMinimal);
    await run.clickRole("button", DAY.delete);
  }
  const inside = { role: "alertdialog", name: DAY.deleteTitle };
  await waitScope(inside);
  await run.clickRole("button", DAY.delete, { inside });
  await waitText(DAY.entryDeleted);
  await waitClosed(inside);
  await waitSaved();
}

function wideFolds(run: DayRun): readonly StepPlan[] {
  const fold = (action: string, name: string, expanded: boolean): StepPlan => ({
    action,
    work: async () => {
      const all = name === DAY.collapseAll || name === DAY.expandAll;
      const probe = `button[data-unit-collapse][aria-label=${JSON.stringify(name)}]`;
      await run.clickRole("button", name, all ? {} : { probe });
      const selector = all ? "[data-unit-collapse]" : "[data-lead-day-probe]";
      await waitFn(`(() => {
        const folds = [...document.querySelectorAll('main article ${selector}')];
        return ${all ? "folds.length > 1" : "folds.length === 1"}
          && folds.every(b => b.getAttribute('aria-expanded') === '${String(expanded)}');
      })()`);
      return [];
    },
  });
  return [
    fold("collapse card", DAY.collapse(RECORD_PRODUCT), false),
    fold("expand card", DAY.expand(RECORD_PRODUCT), true),
    fold("collapse all", DAY.collapseAll, false),
    fold("expand all", DAY.expandAll, true),
  ];
}

function phoneFolds(run: DayRun, activity: string, product: string): readonly StepPlan[] {
  const toggle = (action: string, card: string, open: boolean): StepPlan => ({
    action,
    work: async () => {
      await togglePhoneCard(run, card);
      await waitPhoneCard(open ? card : null);
      return [];
    },
  });
  return [
    toggle("collapse card", activity, false),
    {
      action: "reload folded week",
      hover: false,
      work: async () => {
        await command(["reload"]);
        await waitPhoneCard(null);
        return [];
      },
    },
    toggle("expand card", product, true),
    toggle("switch to activity", activity, true),
  ];
}

/** One lead day at one width: the steps of the brief, in the walked order. */
function journey(run: DayRun, signal: AbortSignal): readonly StepPlan[] {
  const F = LEAD_FORM_FIXTURE;
  const activityName = unitCard(F.activityName, "product");
  const carriedName = unitCard(F.carriedProductName, "product");
  const activity: Scope = { role: "article", name: activityName };
  const carried: Scope = { role: "article", name: carriedName };
  const carryRegion: Scope = { role: "region", name: DAY.carryRegion };
  const previewRegion: Scope = { role: "region", name: DAY.previewRegion };
  const overviewRegion: Scope = { role: "region", name: RU.overview };

  const addRecord = (unit: string, week: EntryWeek, index: number): StepPlan => {
    const product = unit !== F.activityName;
    const action =
      week === "current"
        ? `record ${String(index)} of ${String(DONE_COUNT)}`
        : `plan ${String(index)} of ${String(PLAN_COUNT)}`;
    const entry = week === "current" ? doneText(index) : planText(index);
    return {
      action: product ? `product update ${String(index)}` : action,
      prepare: () => openPhoneCard(run, product ? unitCard(unit, "product") : activityName),
      fieldLabel: entryLine(unit, week),
      work: async () => {
        const text = product ? productText(index) : entry;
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
        if (run.width === PHONE) await waitPhoneCard(unitCard(F.productName, "product"));
        await waitScope({ role: "textbox", name: entryLine(F.productName, "current") });
        await waitFn(
          "Array.from(document.querySelectorAll('main textarea:enabled')).some(el => el.checkVisibility())",
        );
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
    ...Array.from({ length: DONE_COUNT }, (_, i) => addRecord(F.activityName, "current", i + 1)),
    ...Array.from({ length: PLAN_COUNT }, (_, i) => addRecord(F.activityName, "next", i + 1)),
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
        await openPhoneCard(run, activityName);
        const original = doneText(DONE_COUNT);
        const probe = `button[aria-label=${JSON.stringify(editTrigger(original))}]`;
        if (run.width === PHONE) await centerControl(probe);
        await run.clickRole("button", editTrigger(original), { probe });
        if (run.width === PHONE) {
          const inside = DAY.phoneRecord;
          await waitScope(inside);
          await run.fill(await run.findRef("textbox", DAY.phoneDescription, inside), editedText);
          await run.clickRole("button", RU.save, { inside });
          await waitClosed(inside);
        } else {
          await run.fill(await run.findRef("textbox", RU.textEditor), editedText);
          await run.tap(await run.findRef(WEEK_HEADING.role, WEEK_HEADING.name));
        }
        await waitScope({ role: "button", name: editTrigger(editedText) });
        await waitSaved();
        return [];
      },
    },
    {
      action: "change status",
      work: async () => {
        if (run.width === PHONE) {
          await openPhoneCard(run, carriedName);
          await verifyWeekLayout(run);
          return [];
        }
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
        await openPhoneCard(run, activityName);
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
          kind: "risk",
        });
        await waitVisibleRecord(activityName, "risk", RISK_TEXT);
        return [];
      },
    },
    {
      action: "add decision",
      work: async () => {
        await openPhoneCard(run, activityName);
        await fillRecordForm(run, {
          addLabel: DAY.addDecision,
          formName: decisionForm(F.activityName),
          inside: activity,
          mainField: field(DAY.decisionField),
          mainText: DECISION_TEXT,
          details: [[field(DAY.impactField), `${DECISION_TEXT} — impact`]],
          kind: "decision",
        });
        await waitVisibleRecord(activityName, "decision", DECISION_TEXT);
        return [];
      },
    },
    ...(run.width === PHONE
      ? phoneFolds(run, activityName, unitCard(RECORD_PRODUCT, "product"))
      : wideFolds(run)),
    {
      action: "reload page",
      hover: false,
      work: async () => {
        await command(["reload"]);
        await waitScope(WEEK_HEADING);
        if (run.width === PHONE) {
          await waitPhoneCard(activityName);
          await checkPhoneRecords();
          return [await entryOrder(activityName, DONE_COUNT)];
        }
        return [];
      },
    },
    {
      action: "review last week",
      work: async () => {
        await run.clickRole("button", DAY.stepCarry, { probe: '[data-guided-step="carry"]' });
        await waitScope(carryRegion);
        // One checkbox marks every candidate row; the decision field stays
        // disabled until something is marked, then one answer decides them all.
        await run.clickRole("checkbox", DAY.carrySelectAll, { inside: carryRegion });
        const field = `button[aria-label=${JSON.stringify(DAY.carryDecisions)}]`;
        await waitFn(`document.querySelector('${field}')?.disabled === false`);
        await run.clickRole("button", DAY.carryDecisions, { inside: carryRegion, probe: field });
        await run.clickRole("menuitem", DAY.carryToThisWeek);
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
        await openPhoneCard(run, activityName);
        return [await entryOrder(activityName, DONE_COUNT)];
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
        assert.equal(typeof count, "number", "Missing readiness link count");
        if (count === 0) {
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
          await run.clickRole("button", run.width === PHONE ? RU.phoneSubmit : RU.confirmAndSubmit);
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
        await openPhoneCard(run, activityName);
        const state = await command([
          "eval",
          `(() => { const el = document.querySelector('main');
            return ["submitted", (el?.textContent ?? "").includes(${JSON.stringify(DAY.submitted)}) ? "yes" : "no", "yes", "—"]; })()`,
        ]);
        return [state.result as readonly string[], await entryOrder(activityName, DONE_COUNT)];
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
