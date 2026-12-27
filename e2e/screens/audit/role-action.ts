import { command } from "../../lead-form/browser.js";
import { waitFn } from "./lead-day-probe.js";
import type { DayRun } from "./lead-day-support.js";

type Action = readonly [string, string, string?, number?];
const TARGET = "[data-lead-day-probe]";
const READY_MS = 5000;

async function read(script: string): Promise<string> {
  const data = await command(["eval", script]);
  return String(data.result);
}

async function locate([, name, value, index = 0]: Action): Promise<boolean> {
  if (name === "Escape") return true;
  const script = String.raw`(() => {
document.querySelectorAll('${TARGET}').forEach(el=>el.removeAttribute('data-lead-day-probe'));
const name=${JSON.stringify(name)};
const field=${Boolean(value)};
const selector=name.startsWith('@')?name.slice(1):field?'input,textarea':'button,a,[role=tab],[role=option],[role=button],[role=combobox],summary';
const root=document.querySelector('[role=alertdialog], [role=dialog],dialog[open]')??document;
const matches=Array.from(root.querySelectorAll(selector)).filter(el=>{
if(!el.getClientRects().length||el.matches(':disabled,[aria-disabled=true]'))return false;
if(name.startsWith('@'))return true;
const labels=[el.getAttribute('aria-label'),el.placeholder,el.textContent,...Array.from(el.labels??[],l=>l.textContent)];
return labels.some(label=>label&&new RegExp(name,'iu').test(label.replace(/\s+/g,' ').trim()));
});
const target=matches[${index}];
if(!target)return false;
target.scrollIntoView({block:'nearest',behavior:'instant'});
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
const header=document.querySelector('main header,header,[role=banner]');
const tabs=document.querySelector('[role=tablist],nav');
const rect=el=>el?[el.getBoundingClientRect().left,el.getBoundingClientRect().top]:[null,null];
const hidden=[...document.querySelectorAll('button,a')].filter(el=>el.getClientRects().length&&
!el.checkVisibility({opacityProperty:true,visibilityProperty:true}));
return JSON.stringify([...rect(header),...rect(tabs),window.scrollX,document.documentElement.scrollWidth-innerWidth,
hidden.map(el=>el.getAttribute('aria-label')||el.textContent.trim()).join(' / ')]);
})()`;

async function metrics(): Promise<(number | string | null)[]> {
  return JSON.parse(await read(METRICS)) as (number | string | null)[];
}

const NAMES = ["header-x", "header-y", "nav-x", "nav-y", "scroll-x", "overflow", "hidden"];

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
  if (name === "Escape") await run.pressKey(name);
  else if (value) await run.fill(TARGET, value);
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
    if (action[1] !== "Escape") rows.push(await hoverDelta());
    await act(run, action);
    await command([
      "eval",
      "new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))",
    ]);
  } catch (error) {
    const message = String(error).split("\n").at(1) ?? "Input failed";
    rows.push(["input-error", message]);
  }
}
