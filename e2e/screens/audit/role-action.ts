import { command } from "../../lead-form/browser.js";
import { waitFn } from "./lead-day-probe.js";
import type { DayRun } from "./lead-day-support.js";

type Action = readonly [string, string, string?, number?];
const ERROR_LENGTH = 240;
const TARGET = "[data-lead-day-probe]";
const READY_MS = 5000;

async function read(script: string): Promise<string> {
  const data = await command(["eval", script]);
  return String(data.result);
}

async function locate([, name, value, index = 0]: Action): Promise<boolean> {
  if (name === "BrowserBack") return clearTarget();
  const script = String.raw`(() => {
document.querySelectorAll('${TARGET}').forEach(el=>el.removeAttribute('data-lead-day-probe'));
const name=${JSON.stringify(name.replaceAll(/\s+/gu, " "))};
const field=${Boolean(value)};
const selector=name.startsWith('@')?name.slice(1):field?'input,textarea':'button,a,[role=tab],[role=option],[role^=menuitem],[role=button],[role=combobox],summary';
const root=document.querySelector('[role=alertdialog], [role=dialog],dialog[open]')??document;
const matches=Array.from(root.querySelectorAll(selector)).filter(el=>{
if(!el.getClientRects().length||el.matches(':disabled,[aria-disabled=true]'))return false;
if(name.startsWith('@'))return true;
const labels=[el.getAttribute('aria-label'),el.getAttribute('title'),el.getAttribute('aria-labelledby')?.split(' ').map(id=>document.getElementById(id)?.textContent).join(' '),el.placeholder,el.textContent,...Array.from(el.labels??[],l=>l.textContent)];
return labels.some(label=>label&&new RegExp(name,'iu').test(label.replace(/\s+/g,' ').trim()));
});
const target=matches[${index}];
if(!target)return false;
target.scrollIntoView({block:'nearest',behavior:'instant'});
const rect=target.getBoundingClientRect();
if(rect.bottom>innerHeight-80||rect.top<60)target.scrollIntoView({block:'center',behavior:'instant'});
target.setAttribute('data-lead-day-probe','1');
return true;
})()`;
  try {
    await waitFn(script, READY_MS);
    return true;
  } catch {
    return false;
  }
}

const METRICS = `(() => {
const header=document.querySelector('header,[role=banner]');
const visible=selector=>[...document.querySelectorAll(selector)].find(el=>el.getClientRects().length);
const tabs=visible('[role=tablist]')??visible('main nav')??visible('nav');
const rect=el=>el?[el.getBoundingClientRect().left,el.getBoundingClientRect().top]:[null,null];
const offsets=[...document.querySelectorAll("main *,header *")].filter(el=>el.scrollLeft!==0).map(el=>el.tagName+" "+el.scrollLeft);
const hidden=[...document.querySelectorAll('button,a')].filter(el=>el.getClientRects().length&&
!el.checkVisibility({opacityProperty:true,visibilityProperty:true}));
return JSON.stringify([...rect(header),...rect(tabs),window.scrollX,document.documentElement.scrollWidth-innerWidth,offsets.join(" / "),
hidden.map(el=>el.getAttribute('aria-label')||el.textContent.trim()).join(' / ')]);
})()`;

async function metrics(): Promise<(number | string | null)[]> {
  return JSON.parse(await read(METRICS)) as (number | string | null)[];
}

const NAMES = [
  "header-x",
  "header-y",
  "nav-x",
  "nav-y",
  "scroll-x",
  "overflow",
  "nested-scroll-x",
  "hidden",
];

async function notes(before: Awaited<ReturnType<typeof metrics>>): Promise<string[][]> {
  const after = await metrics();
  return NAMES.map((name, index) => {
    const a = before[index];
    const b = after[index];
    return [
      name,
      String(a),
      String(b),
      typeof a === "number" && typeof b === "number" ? String(b - a) : "n/a",
    ];
  });
}

async function act(run: DayRun, [, name, value]: Action): Promise<void> {
  if (name === "BrowserBack") await run.back();
  else if (name.includes("periods-create-start")) {
    await waitFn(
      "document.activeElement===document.querySelector('[data-testid=periods-create-start]')",
      READY_MS,
    );
    await run.pressKey("ArrowDown");
  } else if (name.startsWith("@select")) {
    const choice =
      value ??
      (await read("document.querySelector('[data-lead-day-probe] option:enabled')?.value"));
    await run.select(TARGET, choice);
  } else if (value) await run.fill(TARGET, value);
  else await run.tap(TARGET);
}

export async function measureAction(run: DayRun, index: number, action: Action): Promise<boolean> {
  const found = await locate(action);
  const before = await metrics();
  const errors: string[][] = [];
  await run.step(index, {
    action: action[0],
    hover: false,
    work: async () => {
      const rows: string[][] = [];
      if (found) await perform(run, action, rows);
      else rows.push(["missing", action[1]]);
      errors.push(...rows.filter((row) => row[0] === "input-error"));
      rows.push(...(await notes(before)));
      rows.push([
        "controls",
        await read(
          "Array.from(document.querySelectorAll('button,a,[role=tab],input,textarea')).filter(el=>el.getClientRects().length).map(el=>el.getAttribute('aria-label')||el.innerText||el.placeholder).join(' | ').replace(/\\s+/g,' ')",
        ),
      ]);
      return rows;
    },
  });
  return found && errors.length === 0;
}

async function hoverDelta(): Promise<string[]> {
  const current = await metrics();
  await command(["hover", TARGET]);
  const hovered = await metrics();
  return ["hidden-on-hover", String(current.at(-1)), String(hovered.at(-1))];
}

async function perform(run: DayRun, action: Action, rows: string[][]): Promise<void> {
  try {
    if (action[1] !== "BrowserBack") rows.push(await hoverDelta());
    await act(run, action);
    await expectOutcome(action[0]);
    if (action[0] === "download") {
      await waitFn(
        "performance.getEntriesByType('resource').some(r=>r.name.includes('pdfExport.request'))",
        READY_MS,
      );
      rows.push(["pdf-request", "observed"]);
    }
    await command([
      "eval",
      "new Promise(resolve=>{let last=performance.now();const observer=new MutationObserver(()=>{last=performance.now()});observer.observe(document,{childList:true,subtree:true});const start=last;function settle(){const now=performance.now();if(now-last>350||now-start>3000){observer.disconnect();resolve(true)}else requestAnimationFrame(settle)}settle()})",
    ]);
  } catch (error) {
    if (String(error).includes("CDP response channel closed")) throw error;
    const message =
      String(error)
        .split("\n")
        .find((line) => line.includes("success"))
        ?.slice(0, ERROR_LENGTH) ?? "Input or result check failed";
    rows.push(["input-error", message]);
  }
}

async function clearTarget(): Promise<boolean> {
  await read(
    "document.querySelector('[data-lead-day-probe]')?.removeAttribute('data-lead-day-probe')",
  );
  return true;
}

const saves = new Set([
  "save-user",
  "save-group",
  "save-product",
  "save-edit",
  "save-period",
  "send-back",
  "confirm-current",
  "confirm-reopen",
  "confirm-publication",
  "confirm-archive",
]);
// A navigation can replace the document between the click and the first read.
const arrivals = new Map([
  ["sign-in", "location.pathname==='/admin' && Boolean(document.querySelector('main'))"],
  ["dashboard", "location.pathname==='/head/dashboard' && Boolean(document.querySelector('main'))"],
  [
    "latest",
    "location.pathname.startsWith('/reports/') && Boolean(document.querySelector('main'))",
  ],
  [
    "previous",
    "location.pathname.startsWith('/reports/') && Boolean(document.querySelector('main'))",
  ],
]);
async function expectOutcome(step: string): Promise<void> {
  const arrival = arrivals.get(step);
  if (arrival) await waitFn(arrival);
  if (step === "review" || step === "next-section")
    await waitFn(
      "location.pathname.startsWith('/head/report/') && document.readyState==='complete' && Boolean(document.querySelector('[data-section-verdict]')) && !document.querySelector('main .animate-pulse')",
    );
  if (step === "return") await waitFn("Boolean(document.querySelector('[role=dialog] textarea'))");
  if (step === "dashboard-return")
    await waitFn(
      "location.pathname==='/head/dashboard' && Boolean(document.querySelector('main a[href*=review]'))",
    );
  await expectResult(step);
}

async function expectResult(step: string): Promise<void> {
  if (saves.has(step))
    await waitFn(
      "!document.querySelector('[role=dialog],[role=alertdialog],dialog[open]')",
      READY_MS,
    );
  if (step === "save-reminder")
    await waitFn("!document.querySelector('[data-testid=policy-form]')", READY_MS);
  if (step === "back" || step === "history")
    await waitFn("location.pathname==='/reports'", READY_MS);
  if (step === "trends") await waitFn("location.pathname==='/reports/trends'", READY_MS);
  if (step === "slides")
    await waitFn("new URLSearchParams(location.search).get('mode')==='slides'", READY_MS);
}
