import assert from "node:assert/strict";
import { join } from "node:path";

import common from "../../../apps/web/src/i18n/messages/ru/common.json" with { type: "json" };
import overview from "../../../apps/web/src/i18n/messages/ru/lead-overview.json" with { type: "json" };
import { command } from "../../lead-form/browser.js";
import { centerControl } from "../../lead-form/focus.js";
import { productName } from "../../lead-form/tests/circle/ru-labels.js";
import { LEAD_FORM_FIXTURE } from "../../setup/fixture-data.js";
import { DAY } from "./lead-day-labels.js";
import { waitFn, waitSaved } from "./lead-day-probe.js";
import { type DayRun, PHONE } from "./lead-day-support.js";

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
 const controls=row.querySelectorAll('.overview-status-buttons button[aria-haspopup=menu]');
 if(controls.length!==1 || !controls[0].matches('[data-overview-status-action]') || controls[0].getBoundingClientRect().left<bounds.left) throw Error('Invalid status group');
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

function statusChoices(pause: string): string[] {
  return [
    overview.sh.ns2,
    common.progress.postponed,
    pause,
    common.progress.done,
    common.progress.inProgress,
  ];
}

async function recordLayout(run: DayRun, size: string): Promise<void> {
  await checkFold();
  const comparison = await command(["eval", matchingCards]);
  assert.ok(Array.isArray(comparison.result));
  assert.deepEqual(comparison.result[0], comparison.result[1]);
  const baseline = await command(["eval", measure]);
  for (const label of statusChoices(overview.sh.pe)) {
    await run.clickRole("button", menu);
    await run.clickRole("menuitem", label);
    if (label === overview.sh.pe) {
      await savePause(run, size, baseline.result);
    }
    await checkSavedChoice(run, label);
    assert.deepEqual((await command(["eval", measure])).result, baseline.result, label);
  }
}

const card = `main article[aria-label=${JSON.stringify(productName(LEAD_FORM_FIXTURE.carriedProductName))}]`;
const title = `${card} .phone-week-record button[data-overview-focus^="title:current:"][aria-label^=${JSON.stringify(LEAD_FORM_FIXTURE.carriedText)}]`;
const savePhone = (run: DayRun): Promise<void> =>
  run.clickRole("button", DAY.saveRecord, { inside: DAY.phoneRecord });

const phoneMeasure = `(() => {
 const title=document.querySelector(${JSON.stringify(title)});
 const row=title.closest('.phone-week-record');
 const status=row.querySelector('[data-record-status]');
 const box=title.getBoundingClientRect();
 const line=status.getBoundingClientRect();
 const bounds=row.getBoundingClientRect();
 const menus=row.querySelectorAll('button[aria-haspopup=menu]');
 if(menus.length!==1 || row.querySelector('[data-overview-status-action]')) throw Error('Expected just the phone actions');
 const menu=menus[0].getBoundingClientRect();
 if(!line.height || line.top<box.bottom || line.left!==box.left || status.id!==title.getAttribute('aria-describedby'))
   throw Error('Misaligned phone status');
 if(box.width<bounds.width*0.6 || menu.right>innerWidth || (menu.top<box.bottom && menu.left<box.right) || menu.left<line.right)
   throw Error('Phone actions overlap the record');
 const actions=[...document.querySelectorAll('main .phone-unit-heading > button')].map(b=>b.getBoundingClientRect().left);
 if(actions.length<2 || new Set(actions).size!==1) throw Error('Uneven phone actions '+actions);
 const offset=bounds.top-title.closest('article').getBoundingClientRect().top;
 return [status.textContent.split(' · ')[0],box.left,box.width,offset,menu.left,actions[0]];
})()`;

async function phonePosition(label: string): Promise<unknown> {
  const { result } = await command(["eval", phoneMeasure]);
  assert(Array.isArray(result));
  assert.equal(result[0], label);
  return result.slice(1);
}

async function phonePause(run: DayRun, size: string): Promise<void> {
  await savePhone(run);
  await waitFn(
    "Boolean(document.querySelector('[role=dialog] #item-paused-reason[aria-invalid=true]:focus'))",
  );
  await run.fill("#item-paused-reason", "Waiting");
  await statusShot(run, size);
}

async function phoneChoice(run: DayRun, previous: string, label: string): Promise<void> {
  await centerControl(title);
  await run.tap(title);
  await waitFn("Boolean(document.querySelector('[role=dialog] form [data-phone-heading]:focus'))");
  if (previous === common.progress.paused) {
    await waitFn("document.querySelector('[role=dialog] #item-paused-reason')?.value==='Waiting'");
  }
  await run.clickRole("button", `${overview.sh.ss}: ${previous}`, { inside: DAY.phoneRecord });
  await run.clickRole("menuitem", label);
  const selected = JSON.stringify(`${overview.sh.ss}: ${label}`);
  await waitFn(
    `!document.querySelector('[role=menu]') && document.activeElement?.getAttribute('aria-label')===${selected}`,
  );
}

async function savePhoneChoice(run: DayRun, label: string, size: string): Promise<void> {
  if (label === common.progress.paused) await phonePause(run, size);
  await savePhone(run);
  // The demo's linked next step blocks Done until the first pass clears it.
  if (label === common.progress.done && size === "100") {
    await waitFn("document.querySelector('#item-next-step[aria-invalid=true]')?.checkVisibility()");
    await run.fill("#item-next-step", "");
    await savePhone(run);
  }
  await waitFn(
    `!document.querySelector('[role=dialog]') && document.activeElement===document.querySelector(${JSON.stringify(title)})`,
  );
  await waitSaved();
}

async function phoneLayout(run: DayRun, size: string): Promise<void> {
  const progress = common.progress.inProgress;
  const baseline = await phonePosition(size === "100" ? overview.mt.ns2 : progress);
  const choices = statusChoices(common.progress.paused);
  // The carried draft already says In progress. Saving it clears the confirmation request.
  if (size === "100") choices.unshift(progress);
  let previous = progress;
  for (const label of choices) {
    await phoneChoice(run, previous, label);
    await savePhoneChoice(run, label, size);
    assert.deepEqual(await phonePosition(label), baseline, label);
    previous = label;
  }
}

export async function verifyWeekLayout(run: DayRun): Promise<void> {
  if (run.width !== PHONE) return recordLayout(run, "100");
  await phoneLayout(run, "100");
  const previous = await command(["eval", "document.documentElement.style.fontSize"]);
  try {
    await command(["eval", "document.documentElement.style.fontSize='160%'"]);
    await phoneLayout(run, "160");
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
  await statusShot(run, size);
  await command(["fill", "input[name=status-reason]", "Waiting"]);
  await command(["press", "Enter"]);
}

async function statusShot(run: DayRun, size: string): Promise<void> {
  await command([
    "screenshot",
    join(run.directory, `after-status-${String(run.width)}-${size}.png`),
  ]);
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
