import assert from "node:assert/strict";

import { shortNameFromName } from "@weeklyreport/shared";

import { formatPeriodRangeWithYear } from "../../../apps/web/src/shared/lib/format/format-date.js";
import { SEED_REPORTS } from "../../../prisma/seeds/support/seed-periods/seed-periods.js";
import { loginAsLead, openLeadReport } from "../access.js";
import { command, findRole, getAttr, getUrl, refsByRole, snapshot, waitText } from "../browser.js";
import {
  continueToWriteStep,
  entryLabel,
  LEAD_FORM_FIXTURE,
  roleText,
  scopeCount,
  scopedRef,
  scopeSnapshot,
  scopeSnapshots,
  waitScope,
  waitSnapshot,
} from "../helpers.js";
import {
  counter,
  dblclickRecord,
  editNames,
  goToSlideWith,
  openSlideWithRecords,
  readSlides,
  waitSlides,
} from "../tests/slide-deck.js";
import { closeWeekMore, openWeekMore } from "../week-page.js";

export const SELECT_REPORTING_PERIOD = /: select reporting period$/u;
const ARIA_EXPANDED = "aria-expanded";
const EXPANDED: AttributeExpectation = { attribute: ARIA_EXPANDED, value: "true" };

export const DECK_NAME = "Status slide deck (use arrow keys to navigate slides)";

const RECORD_ROW = '[data-testid="meeting-slide"] [data-record-id]';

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

export const OVERVIEW_WRITE_CONTROL =
  /^(?:Save draft now|Retry saving draft|What to fix$|Next → Review$|Submit|All statuses: |Mark done: |Choose outcome: |.+: Edit text, .+ week$|Edit details: |\+ Risk|\+ Decision|Move to .+ week$|Restore$|Edit weekly fields for )/;

export function namedRefs(
  data: Snapshot,
  role: string,
  matches: (name: string) => boolean,
): { ref: string; name: string }[] {
  return Object.entries(data.refs)
    .toSorted(([a], [b]) => Number(a.slice(1)) - Number(b.slice(1)))
    .flatMap(([id, ref]) =>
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
  if (role === "switch" || role === "combobox") await openWeekMore();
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
  if (mode === "slides") await goToSlideWith(LEAD_FORM_FIXTURE.currentText);
  else await waitText(LEAD_FORM_FIXTURE.currentText);
}

export async function assertNoEditors(): Promise<void> {
  assert.equal(scopeCount(await snapshot(), "dialog", /^(?:Add|Edit) (?:Item|Risk|Decision)/), 0);
}

export async function assertScope(role: string, name: string): Promise<void> {
  assert.equal(scopeCount(await snapshot(), role, name), 1);
  assert.ok((await roleText(role, name)).trim().length > 0);
}

export async function viewModeRef(name: "Report" | "Slides"): Promise<string> {
  return scopedRef(VIEW_MODE_SCOPE, "link", { name });
}

export async function clickViewMode(name: "Report" | "Slides"): Promise<void> {
  await command(["click", await viewModeRef(name)]);
}

export async function toggleArchive(): Promise<void> {
  await openWeekMore();
  await findRole("switch", ARCHIVE_NAME, { action: "click" });
}

export async function chooseVisibility(name: "Everyone" | "Mine only"): Promise<void> {
  await openWeekMore();
  await findRole("button", name, { action: "click" });
  await closeWeekMore();
}

export async function assertVisibility(name: "Everyone" | "Mine only"): Promise<void> {
  await openWeekMore();
  await assertAttribute("button", name, { attribute: "aria-pressed", value: "true" });
  await closeWeekMore();
}

// This fixture opens a draft with unresolved carry items.
const REVIEW_BUTTON = /^Next → Review$/u;

export async function reviewRef(): Promise<string> {
  const refs = namedRefs(await snapshot(), "button", (name) => REVIEW_BUTTON.test(name));
  assert.equal(refs.length, 1, "Expected exactly one Next → Review control");
  const review = refs.at(0);
  assert.ok(review);
  return review.ref;
}

export async function waitCompletionActions(): Promise<void> {
  await waitSnapshot(
    (data) => namedRefs(data, "button", (name) => REVIEW_BUTTON.test(name)).length === 1,
    "Expected one Next → Review control",
  );
}

export const ACTIVITY_ENTRY = entryLabel(LEAD_FORM_FIXTURE.activityName);

export async function waitEntryLine(): Promise<void> {
  await waitSnapshot(
    (data) => refsByRole(data, "textbox", ACTIVITY_ENTRY).length === 1,
    "Expected the activity's This week entry line",
  );
}

export async function openPeriodPicker(): Promise<void> {
  await openWeekMore();
  const picker = await roleRef("combobox", SELECT_REPORTING_PERIOD);
  await command(["click", picker]);
  await waitScope({ role: "listbox", name: "Reporting period" });
  await assertAttribute("combobox", SELECT_REPORTING_PERIOD, EXPANDED);
}

/** The pinned native CLI swipes from this fixed viewport point; only it must lie inside the listbox. */
const SWIPE_START_X = 200;
export const SWIPE_START_Y = 400;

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
    x < SWIPE_START_X &&
      x + width > SWIPE_START_X &&
      y < SWIPE_START_Y &&
      y + height > SWIPE_START_Y,
    `The native swipe must start inside the open period listbox: ${JSON.stringify({ x, y, width, height })}`,
  );
  await command(["swipe", direction, "100"]);
}

// A shorter week clamps the selection to its last slide. Check before any further click.
export async function assertSlidePosition(requested: number): Promise<void> {
  await waitSlides();
  const { current, total } = await counter();
  assert.equal(current, Math.min(requested, total));
  const url = new URL(await getUrl());
  assert.deepEqual(url.searchParams.getAll("slide"), [String(current)]);
  assert.deepEqual(url.searchParams.getAll("mode"), ["slides"]);
}

export async function assertReadOnlySlide(): Promise<void> {
  const data = await snapshot();
  assert.equal(
    namedRefs(data, "button", (name) =>
      /^(?:Save draft now|Retry saving draft|What to fix$|Next → Review$|Submit(?: report| · \d+ to fix)?$|Add item to |\+ Add )/.test(
        name,
      ),
    ).length,
    0,
  );
  // A past week may open on a slide without records.
  assert.ok(await openSlideWithRecords(), "History must contain a real readable record");
  await dblclickRecord(RECORD_ROW);
  await assertNoEditors();
  const opened = await snapshot();
  assert.equal(namedRefs(opened, "button", (name) => name.startsWith("Edit ")).length, 0);
}

// Owned records now appear in their card below the two columns.
export async function waitForSupportingRecords(): Promise<void> {
  const list = { role: "list", name: `Risks and decisions for ${LEAD_FORM_FIXTURE.productName}` };
  const records = scopeSnapshot(await waitScope(list), list.role, list.name);
  assert.ok(refsByRole(records, "button", /^Edit risk: /u).length > 0);
  assert.ok(refsByRole(records, "button", /^Edit decision: /u).length > 0);
  assert.equal(
    scopeCount(records, "button", /^Edit /u),
    scopeCount(records, "button", /^Delete /u),
  );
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
  const lists = scopeSnapshots(data, "list", /^Risks and decisions for /u);
  const records = lists.flatMap((list) => scopeSnapshots(list, "listitem"));
  for (const [text, author] of [
    [FOREIGN_SUPPORT.risk, shortNameFromName(LEAD_FORM_FIXTURE.foreignLeadName)],
    [FOREIGN_SUPPORT.decision, LEAD_FORM_FIXTURE.foreignLeadName],
  ] as const) {
    const matching = records.filter((row) => row.snapshot.includes(text));
    assert.equal(matching.length, 1, text);
    const record = matching[0];
    assert.ok(record);
    assert.ok(record.snapshot.includes(author), `Expected the owner ${author} on ${text}`);
    assert.equal(scopeCount(record, "button"), 0, `Foreign record must be read-only: ${text}`);
  }
  assert.deepEqual(supportEditingNames(data), ownEditing);
}

export async function assertForeignSlides(): Promise<void> {
  const texts = [LEAD_FORM_FIXTURE.foreignText, FOREIGN_SUPPORT.risk, FOREIGN_SUPPORT.decision];
  for (const text of texts) {
    await goToSlideWith(text);
    assert.deepEqual(await editNames(text), []);
  }
  const slides = await readSlides();
  for (const privateText of Object.values(LEAD_FORM_FIXTURE.privateStrings)) {
    assert.equal(slides.includes(privateText), false);
  }
  await assertNoEditors();
}
