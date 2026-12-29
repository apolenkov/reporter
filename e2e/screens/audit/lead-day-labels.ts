// Russian controls, test entries and the checks that read them from the week.
import assert from "node:assert/strict";

import common from "../../../apps/web/src/i18n/messages/ru/common.json" with { type: "json" };
import guided from "../../../apps/web/src/i18n/messages/ru/guided.json" with { type: "json" };
import errors from "../../../apps/web/src/i18n/messages/ru/lead-errors-overview.json" with { type: "json" };
import header from "../../../apps/web/src/i18n/messages/ru/lead-header.json" with { type: "json" };
import overview from "../../../apps/web/src/i18n/messages/ru/lead-overview.json" with { type: "json" };
import editor from "../../../apps/web/src/i18n/messages/ru/lead-overview-editor.json" with { type: "json" };
import slides from "../../../apps/web/src/i18n/messages/ru/site-slides.json" with { type: "json" };
import { command } from "../../lead-form/browser.js";

/** A dictionary template with only its named placeholders filled. */
function filled(template: string, values: Readonly<Record<string, string>>): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, () => value),
    template,
  );
}

export type EntryWeek = "current" | "next";

const weekLabel: Readonly<Record<EntryWeek, string>> = {
  current: editor.en.wc,
  next: editor.en.wn,
};

const minimal = "Minimal editable report item";

export const DAY = {
  minimal,
  phoneRecord: { role: "dialog", name: overview.ph.record },
  phoneMore: new RegExp(String.raw`^${overview.ph.more}\s`, "u"),
  phoneDescription: `${overview.sh.d} *`,
  phoneAdd: { current: overview.ph.addCurrent, next: overview.ph.addNext },
  editMinimal: filled(overview.mt.edt, { text: minimal }),
  delete: common.actions.delete,
  deleteTitle: editor.rec.de,
  entryDeleted: errors.overview.entryDeleted,
  submitted: header.status.submitted,
  tabsLabel: guided.stepper.navLabel,
  stepCarry: guided.stepper.step1.title,
  stepWrite: guided.stepper.step2.title,
  stepCheck: guided.stepper.step3.title,
  carryRegion: guided.carry.sectionLabel,
  carryList: guided.carry.listLabel,
  carrySelectAll: guided.carry.selectAll,
  carryDecisions: `${guided.carry.decisionForMarked}: ${guided.carry.chooseMarked}`,
  carryToThisWeek: overview.vd.co,
  previewRegion: guided.preview.sectionLabel,
  doneQuestion: overview.wp.done,
  planQuestion: overview.wp.plan,
  addRisk: editor.sv.ar,
  addDecision: editor.sv.ad,
  riskField: overview.sh.r,
  impactField: overview.sh.i,
  mitigationField: overview.sh.m,
  decisionField: overview.sh.dc,
  addDetails: new RegExp(
    `^(?:${[overview.rf.ai, overview.rf.ad].map((label) => label.replaceAll("+", "\\+")).join("|")})$`,
    "u",
  ),
  saveRecord: common.actions.save,
  collapse: (name: string) => filled(overview.ln.co, { name }),
  expand: (name: string) => filled(overview.ln.ex, { name }),
  collapseAll: header.toolbar.collapseAll,
  expandAll: header.toolbar.expandAll,
  deck: slides.carousel.deckAria,
} as const;

/** The quick-entry line of one unit and week: the field the run types into. */
export function entryLine(unit: string, week: EntryWeek): string {
  return filled(week === "current" ? editor.en.lc : editor.en.lp, {
    name: unit,
    week: common.weeks[week],
  });
}

/** The quick-entry form the focused line opens. */
export function entryForm(unit: string, week: EntryWeek): string {
  return filled(editor.en.aa, { name: unit, week: weekLabel[week] });
}

/** The unit's card: an article named "{kind} {name}". */
export function unitCard(unit: string, kind: "product" | "activity"): string {
  return filled(overview.ln.ua, {
    kind: kind === "product" ? overview.sh.p : overview.sh.a,
    name: unit,
  });
}

/** The risk and decision forms carry their unit's name. */
export const riskForm = (unit: string): string => filled(overview.rf.ar, { name: unit });
export const decisionForm = (unit: string): string => filled(overview.rf.ad2, { name: unit });

export const doneText = (index: number): string => `E2E lead day: completed task ${String(index)}`;
export const planText = (index: number): string => `E2E lead day: plan ${String(index)}`;
export const productText = (index: number): string => `E2E product update ${String(index)}`;
export const DONE_COUNT = 5;
export const PLAN_COUNT = 3;
export const editedText = `${doneText(DONE_COUNT)}, regression checked`;
export const RISK_TEXT = "E2E lead day: contractor delay risk";
export const DECISION_TEXT = "E2E lead day: release moved to Thursday";

/** The question the entry field asks at rest, compared with the dictionary. */
export async function entryQuestion(): Promise<readonly (readonly string[])[]> {
  const data = await command([
    "eval",
    `(() => { const field = [...document.querySelectorAll('main [data-overview-create-lane] textarea')].find(el => el.checkVisibility());
      const asked = field?.placeholder ?? "none";
      const expected = ${JSON.stringify([DAY.doneQuestion, DAY.planQuestion])};
      return ["field-question", asked, expected.join(" / "),
        expected.includes(asked) ? "match" : "mismatch"]; })()`,
  ]);
  return [data.result as readonly string[]];
}

/** Read rendered lines inside this card, excluding hidden copies and notifications. */
export async function entryOrder(card: string, count: number): Promise<readonly string[]> {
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

/** Folded panels stay mounted for print. Read only record titles, including the two products. */
export async function checkPhoneRecords(): Promise<void> {
  const { result } = await command([
    "eval",
    `[...document.querySelectorAll('main article button:is([data-overview-focus^="title:"], [id^="show-in-report:"]) > span:first-child')]
      .map(title => title.textContent)
      .filter(text => text.startsWith("E2E lead day:") || text.startsWith("E2E product update "))`,
  ]);
  const expected = [
    ...Array.from({ length: DONE_COUNT - 1 }, (_, index) => doneText(index + 1)),
    editedText,
    ...Array.from({ length: PLAN_COUNT }, (_, index) => planText(index + 1)),
    productText(1),
    productText(2),
    RISK_TEXT,
    DECISION_TEXT,
  ];
  assert(Array.isArray(result), "Expected record titles after reload");
  assert.equal(result.length, expected.length, "Missing or duplicate records after reload");
  for (const title of expected) assert(result.includes(title), `Missing after reload: ${title}`);
}

export const phoneFold = (card: string): string =>
  `main article[aria-label=${JSON.stringify(card)}] .phone-unit-heading [data-unit-collapse]`;

/** A reload must restore the choice on its own. Never click as part of this check. */
export function phoneCardState(card: string | null): string {
  return `(() => {
    const folds = [...document.querySelectorAll('main article .phone-unit-heading [data-unit-collapse]')];
    const selected = ${JSON.stringify(card)};
    return folds.length > 0 && !document.querySelector('[data-fold-all]')?.checkVisibility()
      && folds.filter(b => b.getAttribute('aria-expanded') === 'true').length === (selected === null ? 0 : 1)
      && folds.every(b => {
        const open = b.closest('article').getAttribute('aria-label') === selected;
        return b.getAttribute('aria-expanded') === String(open)
          && document.getElementById(b.getAttribute('aria-controls'))?.checkVisibility() === open;
      });
  })()`;
}
