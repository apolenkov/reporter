import assert from "node:assert/strict";

import { shortNameFromName } from "@weeklyreport/shared";

import { formatPeriodRangeWithYear } from "../../../apps/web/src/shared/lib/format/format-date.js";
import { SEED_REPORTS } from "../../../prisma/seeds/support/seed-periods/seed-periods.js";
import { loginAsLead, openLeadReport } from "../access.js";
import { command, findRole, getAttr, refsByRole, snapshot, waitText } from "../browser.js";
import {
  continueToWriteStep,
  entryLabel,
  LEAD_FORM_FIXTURE,
  roleText,
  scopeCount,
  scopedRef,
  scopeSnapshot,
  waitScope,
  waitSnapshot,
} from "../helpers.js";

export const SELECT_REPORTING_PERIOD = /: select reporting period$/u;
const ARIA_EXPANDED = "aria-expanded";
const EXPANDED: AttributeExpectation = { attribute: ARIA_EXPANDED, value: "true" };

export const DECK_NAME = "Status slide deck (use arrow keys to navigate slides)";

export const ARCHIVE_NAME = "Show closed (archived) report periods";

const VIEW_MODE_SCOPE = { role: "group", name: "View mode" } as const;

export const PREVIOUS_PERIOD_DATE_RANGE = formatPeriodRangeWithYear(
  SEED_REPORTS.published.periodStart,
  SEED_REPORTS.published.periodEnd,
);

// Boris's CRM rows come from seed-simple.overlay-boris.ts.
export const FOREIGN_SUPPORT = {
  risk: "Требования к аналитическому модулю не финализированы до старта разработки",
  decision: "Утвердить структуру аналитического API до начала разработки",
  ids: [
    "a0000000-0000-4000-8000-000000007002",
    "a0000000-0000-4000-8000-000000009002",
    "a0000000-0000-4000-8000-000000007004",
  ],
} as const;

export type Snapshot = Awaited<ReturnType<typeof snapshot>>;

// Every write control an editable Overview exposes: report actions, the item
// status icon and title, direct item actions, and the
// Activity weekly-fields edit control.
export const EARLIER_OPEN_WORK_LINE = /^\d+ earlier open items?$/;

export const OVERVIEW_WRITE_CONTROL =
  /^(?:Save draft now|Retry saving draft|Submit.*$|Choose outcome: |.+: Edit text, .+ week$|Edit details: |\+ (?:Risk|Decision)|Move to .+ week$|Restore$|Edit weekly fields for )/;

export function namedRefs(
  data: Snapshot,
  role: string,
  matches: (name: string) => boolean,
): { ref: string; name: string }[] {
  return Object.entries(data.refs).flatMap(([id, ref]) =>
    ref.role === role && ref.name !== undefined && matches(ref.name)
      ? [{ ref: `@${id}`, name: ref.name }]
      : [],
  );
}

export async function roleRef(role: string, name: string | RegExp): Promise<string> {
  const data = await snapshot();
  const refs = refsByRole(data, role, name);
  const available = namedRefs(data, role, () => true).map((entry) => entry.name);
  assert.equal(
    refs.length,
    1,
    `${role}: ${String(name)} must be unique; observed ${available.length > 0 ? JSON.stringify(available) : data.snapshot}`,
  );
  const ref = refs.at(0);
  assert.ok(ref);
  return ref;
}

/** The attribute and the value it must hold on the located element. */
export interface AttributeExpectation {
  readonly attribute: string;
  readonly value: string | null;
}

export async function assertAttribute(
  role: string,
  name: string | RegExp,
  { attribute, value }: AttributeExpectation,
): Promise<void> {
  assert.equal(await getAttr(await roleRef(role, name), attribute), value);
}

export async function trackedRequests(): Promise<
  { url: string; method: string; status: unknown; postData: unknown }[]
> {
  const data = await command(["network", "requests"]);
  assert.ok(Array.isArray(data.requests), "Missing tracked browser requests");
  return data.requests.map((entry: unknown) => {
    assert.ok(typeof entry === "object" && entry !== null);
    assert.ok("url" in entry && typeof entry.url === "string");
    assert.ok("method" in entry && typeof entry.method === "string");
    return {
      url: entry.url,
      method: entry.method,
      status: "status" in entry ? entry.status : undefined,
      postData: "postData" in entry ? entry.postData : undefined,
    };
  });
}

export async function assertNoReportWrites(): Promise<void> {
  const requests = await trackedRequests();
  // A report opened as a document is read by the server: the browser logs only the document.
  assert.ok(
    requests.some(
      ({ url, method }) =>
        method === "GET" &&
        (/leadForm\.(?:byPeriod|statusOverview)/.test(url) ||
          new URL(url).pathname.startsWith("/reporter/report/")),
    ),
    "The network log must contain a real report read before proving no writes",
  );
  assert.deepEqual(
    requests.filter(
      ({ url, method }) =>
        url.includes("/trpc/") && ["POST", "PUT", "PATCH", "DELETE"].includes(method),
    ),
    [],
  );
}

export async function openReadOnlyReport(mode: "overview" | "slides" = "overview"): Promise<void> {
  await loginAsLead();
  await command(["network", "requests"]);
  await openLeadReport(mode);
  if (mode === "overview") await continueToWriteStep();
  await waitText(LEAD_FORM_FIXTURE.currentText);
}

export async function counter(): Promise<{ current: number; total: number }> {
  const text = await roleText("group", "Slide carousel controls");
  const match = /\b(\d+)\s*\/\s*(\d+)\b/.exec(text);
  assert.ok(match, `Missing carousel counter: ${text}`);
  const current = Number(match[1]);
  const total = Number(match[2]);
  assert.ok(current > 0 && current <= total && total <= 100);
  return { current, total };
}

export async function rowName(text: string): Promise<string> {
  const rows = namedRefs(await snapshot(), "button", (name) =>
    name.startsWith(`${text}: expand full details for `),
  );
  assert.equal(rows.length, 1, `A unique slide disclosure must show ${text}`);
  const row = rows.at(0);
  assert.ok(row);
  return row.name;
}

export async function assertNoEditors(): Promise<void> {
  assert.equal(scopeCount(await snapshot(), "dialog", /^(?:Add|Edit) (?:Item|Risk|Decision)/), 0);
}

export async function assertScope(role: string, name: string): Promise<void> {
  assert.equal(scopeCount(await snapshot(), role, name), 1);
  assert.ok((await roleText(role, name)).trim().length > 0);
}

// The record visibility and view mode toggles sit in the Overview toolbar's
// collapsed "View options" panel; the Slides toolbar shows them in the open.
async function revealViewOptions(): Promise<void> {
  await command([
    "eval",
    "(() => { const summary = Array.from(document.getElementsByTagName('summary')).find(element => element.textContent?.trim() === 'View options'); if (summary && !summary.parentElement.open) summary.click(); })()",
  ]);
}

export async function viewModeRef(name: "Report" | "Slides"): Promise<string> {
  await revealViewOptions();
  return scopedRef(VIEW_MODE_SCOPE, "link", name);
}

export async function clickViewMode(name: "Report" | "Slides"): Promise<void> {
  await command(["click", await viewModeRef(name)]);
}

export async function chooseVisibility(name: "Everyone" | "Mine only"): Promise<void> {
  await revealViewOptions();
  await findRole("button", name, "click");
}

export async function assertVisibility(name: "Everyone" | "Mine only"): Promise<void> {
  await revealViewOptions();
  await assertAttribute("button", name, { attribute: "aria-pressed", value: "true" });
}

// The Overview toolbar owns the only completion control. Autosave has no
// healthy Save action; Submit (with the count still to fix) is the persistent
// control even when readiness disables it.
const SUBMIT_BUTTON = /^Submit(?: · \d+ to fix)?$/u;

export async function submitRef(): Promise<string> {
  const refs = namedRefs(await snapshot(), "button", (name) => SUBMIT_BUTTON.test(name));
  assert.equal(refs.length, 1, "Expected exactly one Submit control");
  const submit = refs.at(0);
  assert.ok(submit);
  return submit.ref;
}

export async function waitCompletionActions(): Promise<void> {
  await waitSnapshot(
    (data) => namedRefs(data, "button", (name) => SUBMIT_BUTTON.test(name)).length === 1,
    "Expected one Submit control",
  );
}

export const ACTIVITY_ENTRY = entryLabel(LEAD_FORM_FIXTURE.activityName);

export async function waitEntryLine(): Promise<void> {
  await waitSnapshot(
    (data) => refsByRole(data, "textbox", ACTIVITY_ENTRY).length === 1,
    "Expected the activity's This week entry line",
  );
}

// The pointer rests on the control pressed last, and its hover hint can cover the picker.
// Radix keeps a hint open while the pointer may be heading for it, so the second move closes it.
export async function openPeriodPicker(): Promise<void> {
  await command(["mouse", "move", "1", "1"]);
  await command(["mouse", "move", "2", "2"]);
  await command(["click", await roleRef("combobox", SELECT_REPORTING_PERIOD)]);
  await waitScope({ role: "listbox", name: "Reporting period" });
  await assertAttribute("combobox", SELECT_REPORTING_PERIOD, EXPANDED);
}

export async function swipeOpenPeriodListbox(direction: "left" | "right"): Promise<void> {
  await assertAttribute("combobox", SELECT_REPORTING_PERIOD, EXPANDED);
  const listbox = await roleRef("listbox", "Reporting period");
  const { x, y, width, height } = await command(["get", "box", listbox]);
  assert.ok(typeof x === "number" && Number.isFinite(x));
  assert.ok(typeof y === "number" && Number.isFinite(y));
  assert.ok(typeof width === "number" && Number.isFinite(width));
  assert.ok(typeof height === "number" && Number.isFinite(height));
  // The pinned native CLI swipes 100px from (200, 400). Touch events keep the
  // touchstart target for the whole gesture, so only the start point has to be
  // inside the listbox; its content-sized width may end before the swipe does.
  assert.ok(
    x < 200 && x + width > 200 && y < 400 && y + height > 400,
    `The native swipe must start inside the open period listbox: ${JSON.stringify({ x, y, width, height })}`,
  );
  await command(["swipe", direction, "100"]);
}

export async function assertReadOnlySlide(): Promise<void> {
  const data = await snapshot();
  assert.equal(
    namedRefs(data, "button", (name) =>
      /^(?:Save draft now|Retry saving draft|Submit(?: report| · \d+ to fix)?$|Add item to |\+ Add )/.test(
        name,
      ),
    ).length,
    0,
  );
  const rows = namedRefs(data, "button", (name) => name.includes(": expand full details for "));
  const row = rows.at(0);
  assert.ok(row, "History must contain a real readable record");
  await command(["dblclick", row.ref]);
  await assertNoEditors();
  const expanded = await snapshot();
  assert.equal(namedRefs(expanded, "button", (name) => name.startsWith("Edit ")).length, 0);
}

// Each support section is a heading button named "<title> ( <count> )".
async function supportToggle(title: string): Promise<string> {
  const refs = namedRefs(await snapshot(), "button", (name) => name.startsWith(`${title} (`));
  assert.equal(refs.length, 1, `${title} must have one toggle`);
  const toggle = refs.at(0);
  assert.ok(toggle);
  return toggle.ref;
}

export async function openSupportingSections(): Promise<void> {
  for (const title of ["Risks & Blockers", "Decisions"]) {
    const toggle = await supportToggle(title);
    if ((await getAttr(toggle, ARIA_EXPANDED)) !== "true") await command(["click", toggle]);
    await waitSnapshot(
      (data) =>
        namedRefs(data, "button", (name) => name.startsWith(`${title} (`)).length === 1 &&
        scopeCount(data, "region", title) === 1,
      `Expected the ${title} panel`,
    );
    assert.equal(await getAttr(await supportToggle(title), ARIA_EXPANDED), "true");
    const panelId = await getAttr(await supportToggle(title), "aria-controls");
    assert.ok(panelId, `${title} must identify its controlled panel`);
    await command([
      "wait",
      "--fn",
      `document.getElementById(${JSON.stringify(panelId)})?.getAnimations().every(animation => animation.playState !== "running") === true`,
    ]);
  }
}

export function supportEditingNames(data: Snapshot): string[] {
  return namedRefs(data, "button", (name) =>
    /^(?:Edit risk(?: for |: )|Delete risk(?: for |: )|Escalate risk for |Downgrade risk for |Edit decision: |Delete decision(?: for |: ))|: edit (?:risk|decision)$/.test(
      name,
    ),
  )
    .map(({ name }) => name)
    .sort((a, b) => a.localeCompare(b));
}

export async function assertForeignSupport(ownEditing: readonly string[]): Promise<void> {
  await waitText(FOREIGN_SUPPORT.risk);
  await waitText(FOREIGN_SUPPORT.decision);
  const data = await snapshot();
  assert.ok(
    scopeSnapshot(data, "region", "Risks & Blockers").snapshot.includes(FOREIGN_SUPPORT.risk),
  );
  assert.ok(scopeSnapshot(data, "region", "Decisions").snapshot.includes(FOREIGN_SUPPORT.decision));
  for (const owner of [
    shortNameFromName(LEAD_FORM_FIXTURE.foreignLeadName),
    LEAD_FORM_FIXTURE.foreignLeadName,
  ]) {
    assert.ok(scopeCount(data, "image", `Read-only — responsible: ${owner}`) > 0);
  }
  assert.deepEqual(supportEditingNames(data), ownEditing);
}

export async function assertForeignSlides(): Promise<void> {
  const texts = [LEAD_FORM_FIXTURE.foreignText, FOREIGN_SUPPORT.risk, FOREIGN_SUPPORT.decision];
  for (const text of texts) {
    await waitText(text);
    assert.ok(await rowName(text));
  }
  const data = await snapshot();
  for (const text of texts) {
    assert.equal(
      namedRefs(
        data,
        "button",
        (name) => name.startsWith("Edit ") && name.includes(text.slice(0, 40)),
      ).length,
      0,
    );
  }
  for (const privateText of Object.values(LEAD_FORM_FIXTURE.privateStrings)) {
    assert.equal(data.snapshot.includes(privateText), false);
  }
  await assertNoEditors();
}
