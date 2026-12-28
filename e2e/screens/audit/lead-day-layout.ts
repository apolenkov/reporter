import assert from "node:assert/strict";
import { join } from "node:path";

import common from "../../../apps/web/src/i18n/messages/ru/common.json" with { type: "json" };
import overview from "../../../apps/web/src/i18n/messages/ru/lead-overview.json" with { type: "json" };
import { command } from "../../lead-form/browser.js";
import { LEAD_FORM_FIXTURE } from "../../setup/fixture-data.js";
import { waitFn, waitSaved } from "./lead-day-probe.js";
import type { DayRun } from "./lead-day-support.js";

const PHONE_WIDTH = 360;
const menu = overview.ctl.am.replace("{text}", LEAD_FORM_FIXTURE.carriedText);
const selector = `button[aria-label=${JSON.stringify(menu)}]`;
const row = `document.querySelector(${JSON.stringify(selector)}).closest('.overview-record')`;

const measure = String.raw`(() => {
 const row=${row};
 const trigger=row.querySelector('.overview-record-trigger');
 const text=trigger.querySelector('span span');
 const box=trigger.getBoundingClientRect();
 const bounds=row.getBoundingClientRect();
 const reason=row.querySelector('form');
 const node=text.firstChild;
 const range=document.createRange();
 for(const match of node.textContent.matchAll(/\S+/gu)){
 range.setStart(node,match.index);
 range.setEnd(node,match.index+match[0].length);
 if(range.getClientRects().length>1) throw Error('Split word: '+match[0]);
 }
 if(box.width<bounds.width*0.6) throw Error('Narrow record '+box.width+'/'+bounds.width);
 if(reason && (reason.getBoundingClientRect().top<box.bottom || !reason.contains(document.activeElement))) throw Error('Reason overlaps text or lost focus');
 const controls=row.querySelectorAll('.overview-status-buttons button');
 if(controls.length!==2 || controls[0].getBoundingClientRect().left<bounds.left) throw Error('Invalid status group');
 return [text.getBoundingClientRect().left,box.width];
})()`;

const headers = `(() => {
 const positions=[...document.querySelectorAll('main .week-header')].filter(h=>h.querySelector('[data-overview-focus^="add-risk:"]')).map(header=>{
 const top=header.getBoundingClientRect().top;
 return [...header.querySelectorAll('.week-actions button')].map(button=>{
 const r=button.getBoundingClientRect();return [r.x,r.y-top,r.height];
 });
 });
 if(positions.length<2 || new Set(positions.map(p=>JSON.stringify(p))).size!==1) throw Error('Uneven actions '+JSON.stringify(positions));
 return positions[0];
})()`;

async function checkFold(): Promise<void> {
  const before = await command(["eval", headers]);
  const first = "document.querySelector('main .week-header')";
  const bounds = `(()=>{const r=${first}.getBoundingClientRect();return [r.x,r.y,r.height]})()`;
  const origin = await command(["eval", bounds]);
  for (const expanded of [false, true]) {
    await command(["eval", `${first}.querySelector('h4').click()`]);
    await waitFn(
      `${first}.querySelector('[data-unit-collapse]').getAttribute('aria-expanded')==='${String(expanded)}'`,
    );
    assert.deepEqual((await command(["eval", bounds])).result, origin.result);
    assert.deepEqual((await command(["eval", headers])).result, before.result);
  }
}

async function recordLayout(run: DayRun, size: string): Promise<void> {
  await checkFold();
  const comparison = await command(["eval", matchingCards]);
  assert.ok(Array.isArray(comparison.result));
  assert.deepEqual(comparison.result[0], comparison.result[1]);
  const baseline = await command(["eval", measure]);
  const labels = [
    overview.sh.ns2,
    common.progress.postponed,
    overview.sh.pe,
    common.progress.done,
    common.progress.inProgress,
  ];
  for (const label of labels) {
    await run.clickRole("button", menu);
    await run.clickRole("menuitem", label);
    if (label === overview.sh.pe) {
      await savePause(run, size, baseline.result);
    }
    await checkSavedChoice(run, label);
    assert.deepEqual((await command(["eval", measure])).result, baseline.result, label);
  }
}

export async function verifyWeekLayout(run: DayRun): Promise<void> {
  await recordLayout(run, "100");
  if (run.width !== PHONE_WIDTH) return;
  const previous = await command(["eval", "document.documentElement.style.fontSize"]);
  try {
    await command(["eval", "document.documentElement.style.fontSize='160%'"]);
    await recordLayout(run, "160");
  } finally {
    await command([
      "eval",
      `document.documentElement.style.fontSize=${JSON.stringify(previous.result)}`,
    ]);
  }
}

// Compare real card shells with identical content. Work on detached copies
// so the long title and the four summaries never enter the draft.
const matchingCards = `(() => {
 const source = ['product','activity'].map(kind=>document.querySelector('main article[id^="'+kind+':"]:has(.week-actions [data-overview-focus])'));
 const shapes = [];
 const actions = [];
 for(const original of source){
 const card=original.cloneNode(true);
 card.style.visibility='hidden';
 card.style.position='absolute';
 card.style.width=original.getBoundingClientRect().width+'px';
 card.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
 card.removeAttribute('id');
 const title=card.querySelector('h4');
 title.textContent='Release planning and customer support';
 const mark=title.nextElementSibling;
 mark.textContent='Active';
 const summary=title.parentElement;
 summary.replaceChildren(title,mark);
 card.querySelectorAll('.overview-week-columns ol, [data-overview-create-lane] p').forEach(node=>node.remove());
 original.after(card);
 try {
 const origin=card.getBoundingClientRect();
 const rect=node=>{
 const box=node.getBoundingClientRect();
 return [node.tagName,box.x-origin.x,box.y-origin.y,box.height];
 };
 const fields=card.querySelectorAll('[data-overview-create-lane] textarea');
 if(fields.length!==2) throw Error('Expected two entry fields, got '+fields.length);
 shapes.push([title,mark,...card.querySelectorAll('.week-actions button'),...fields].map(rect));
 for(const counts of [[],['1 error'],['1 risk'],['1 error','1 risk']]){
 summary.replaceChildren(title,mark);
 for(const count of counts){
 const node=document.createElement('span');
 node.textContent=count;
 summary.append(node);
 }
 actions.push([...card.querySelectorAll('.week-actions button')].map(rect));
 }
 }finally{card.remove();}
 }
 if(new Set(actions.map(a=>JSON.stringify(a))).size!==1) throw Error('Summary moved controls '+JSON.stringify(actions));
 return shapes;
})()`;

async function savePause(run: DayRun, size: string, expected: unknown): Promise<void> {
  await waitFn(`${row}.querySelector('input')===document.activeElement`);
  assert.deepEqual((await command(["eval", measure])).result, expected);
  await command(["eval", `${row}.scrollIntoView({block:'center'})`]);
  await command([
    "screenshot",
    join(run.directory, `after-status-${String(run.width)}-${size}.png`),
  ]);
  await command(["fill", "input[name=status-reason]", "Waiting"]);
  await command(["press", "Enter"]);
}

async function checkSavedChoice(run: DayRun, label: string): Promise<void> {
  if (label === common.progress.done) {
    const choice = await command([
      "eval",
      `Boolean(${row}.querySelector('[data-testid=overview-status-next-step]'))`,
    ]);
    if (choice.result === true) await run.clickRole("button", overview.in.cm);
  }
  await waitSaved();
  await run.clickRole("button", menu);
  const current = "document.querySelector('[role=menuitem][aria-current=true]')";
  await waitFn(`Boolean(${current})`);
  const checked = await command(["eval", `${current}.textContent.trim()`]);
  assert.equal(checked.result, label);
  await command(["press", "Escape"]);
  await waitFn("!document.querySelector('[role=menu]')");
}
