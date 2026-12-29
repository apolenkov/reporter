import assert from "node:assert/strict";

import { ROLE_HOME_PATH } from "@weeklyreport/shared";

import {
  type BrowserSnapshot,
  command,
  getUrl,
  headSession,
  openAsNewVisitor,
  refsByRole,
  snapshot,
  waitText,
} from "../../browser.js";
import {
  LEAD_FORM_FIXTURE,
  oneRef,
  scopeCount,
  scopedRef,
  scopeSnapshot,
  scopeSnapshots,
  waitClosed,
  waitScope,
  waitSnapshot,
} from "../../helpers.js";
import { VISIBILITY_TIMEOUT_MS } from "../../overview/wait-snapshot.js";
import { clickIn } from "../lifecycle/entry-controls.js";
import { headNames, RU } from "./ru-labels.js";
import { RECORD_PRODUCT } from "./ru-lead-steps.js";

const LEAD = headNames(LEAD_FORM_FIXTURE.leadDisplayName);

async function clickNamed(role: string, name: string): Promise<void> {
  const session = headSession();
  const data = await waitSnapshot(
    (observed) => refsByRole(observed, role, name).length === 1,
    `Expected one ${role}: ${name}`,
    session,
  );
  await command(["click", oneRef(data, role, name)], session);
}

/** Signs a second person in through the Russian sign-in page. */
export async function signInSecondPerson(role: "head" | "viewer"): Promise<void> {
  const session = headSession();
  await openAsNewVisitor("/?stay=1", session);
  await clickNamed("link", RU.roles[role]);
  // The viewer's home forwards to the current open report, or without one to the
  // newest published: this week's in both cases, so the address proves no publication.
  const home = role === "head" ? ROLE_HOME_PATH.head : `/reports/${LEAD_FORM_FIXTURE.reportId}`;
  await waitSnapshot(
    async () => new URL(await getUrl(session)).pathname === home,
    `Expected ${RU.roles[role]} at ${home}`,
    session,
  );
}

function leadRows(data: BrowserSnapshot): BrowserSnapshot[] {
  if (scopeCount(data, "region", RU.queue) !== 1) return [];
  return scopeSnapshots(scopeSnapshot(data, "region", RU.queue), "listitem").filter((row) =>
    row.snapshot.includes(LEAD_FORM_FIXTURE.leadDisplayName),
  );
}

function rowRefs(data: BrowserSnapshot, role: string, name: string): string[] {
  return [...new Set(leadRows(data).flatMap((row) => refsByRole(row, role, name)))];
}

async function clickInLeadRow(role: string, name: string): Promise<void> {
  const session = headSession();
  const data = await waitSnapshot(
    (observed) => rowRefs(observed, role, name).length === 1,
    `Expected ${name} in the lead's queue row`,
    session,
  );
  const [ref] = rowRefs(data, role, name);
  assert(ref, "Missing accessibility reference");
  await command(["scrollintoview", ref], session);
  await command(["click", ref], session);
}

// Report pages list products as panels; a collapsed one quotes a record in its heading.
// These fixed page scripts report every accordion toggle with its heading text, state
// and position, so a product name or a button id read back from the page is matched in
// Node and never becomes part of the evaluated code.
const ACCORDION_TOGGLES = `[...document.querySelectorAll('button[data-product-accordion-toggle][id]')].map(button => ({ id: button.id, title: button.querySelector('[data-part="title"]')?.textContent ?? '', disabled: button.disabled, expanded: button.ariaExpanded === 'true', top: Math.round(button.getBoundingClientRect().top) }))`;
const REPORT_HEADER_TEXT = `document.querySelector('header[data-layout-key="weekly-report-header"]')?.textContent ?? ''`;
// A beat with the same row position is the end of that scroll, not a pause mid-flight.
const ROW_STILL_MS = 500;
// A read is one CLI round trip; this only paces the reads.
const READ_POLL_MS = 250;

interface AccordionToggle {
  readonly id: string;
  readonly title: string;
  readonly disabled: boolean;
  readonly expanded: boolean;
  readonly top: number;
}

function accordionToggles(value: unknown): AccordionToggle[] {
  assert(Array.isArray(value), "Invalid accordion read");
  return value.filter((item): item is AccordionToggle => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return false;
    const toggle = item as Record<string, unknown>;
    return (
      typeof toggle.id === "string" &&
      typeof toggle.title === "string" &&
      typeof toggle.disabled === "boolean" &&
      typeof toggle.expanded === "boolean" &&
      typeof toggle.top === "number"
    );
  });
}

async function readToggles(session: string): Promise<AccordionToggle[]> {
  const { result } = await command(["eval", ACCORDION_TOGGLES], session);
  return accordionToggles(result);
}

async function pollToggles(
  settled: (toggles: AccordionToggle[]) => boolean,
  description: string,
  session: string,
): Promise<AccordionToggle[]> {
  const deadline = performance.now() + VISIBILITY_TIMEOUT_MS;
  for (;;) {
    const toggles = await readToggles(session);
    if (settled(toggles)) return toggles;
    if (performance.now() >= deadline) {
      const page = await snapshot(session);
      assert.fail(`${description}\n${JSON.stringify(toggles)}\n${page.snapshot}`);
    }
    await new Promise((resolve) => setTimeout(resolve, READ_POLL_MS));
  }
}

async function holdRowInPlace(
  toggle: AccordionToggle,
  product: string,
  session: string,
): Promise<void> {
  let seen = "";
  let stillFrom = performance.now();
  await pollToggles(
    (observed) => {
      const top = observed.find((item) => item.id === toggle.id)?.top;
      // A vanished row counts as motion: it can never hold a place.
      const mark = top === undefined ? "" : `${toggle.id}:${String(top)}`;
      if (mark === "" || mark !== seen) {
        seen = mark;
        stillFrom = performance.now();
        return false;
      }
      return performance.now() - stillFrom >= ROW_STILL_MS;
    },
    `The ${product} row never held its place`,
    session,
  );
}

async function openProductPanel(product: string): Promise<void> {
  const session = headSession();
  // The row button stays disabled until the page script is ready, so wait for that, not only for the row.
  const ofProduct = (item: AccordionToggle) => item.title.includes(product);
  const toggles = await pollToggles(
    (observed) => observed.find(ofProduct)?.disabled === false,
    `Expected the ${product} panel toggle to be enabled`,
    session,
  );
  const toggle = toggles.find(ofProduct);
  assert(toggle, "Missing the product panel toggle");
  // The report page smooth-scrolls the focused card shortly after load, so the row can
  // slide out from under the press. Centre it, wait for it to hold its place, then press.
  if (!toggle.expanded) {
    await command(["scrollintoview", `#${toggle.id}`], session);
    await holdRowInPlace(toggle, product, session);
    await command(["click", `#${toggle.id}`], session);
  }
  await pollToggles(
    (observed) => observed.some((item) => item.id === toggle.id && item.expanded),
    `Expected the ${product} panel to open`,
    session,
  );
}

/** Reads the text inside the product's open panel, not anywhere else on the page. */
async function readInPanel(product: string, text: string): Promise<void> {
  await openProductPanel(product);
  await waitSnapshot(
    (data) => {
      const panels = scopeSnapshots(data, "region", new RegExp(product, "u"));
      return panels.length === 1 && panels[0]?.snapshot.includes(text) === true;
    },
    `Expected ${text} in the panel of ${product}`,
    headSession(),
  );
}

/** The viewer may still be on the live report, so the header must say published. */
export async function viewerReadsPublishedRecord(record: string): Promise<void> {
  const session = headSession();
  // The fixed script only reads the header; the dictionary texts are matched in Node.
  const deadline = performance.now() + VISIBILITY_TIMEOUT_MS;
  for (;;) {
    const { result } = await command(["eval", REPORT_HEADER_TEXT], session);
    assert(typeof result === "string", "Missing the weekly report header");
    if (
      result.includes(RU.published) &&
      !RU.stillChanging.some((state) => result.includes(state))
    ) {
      break;
    }
    assert(performance.now() < deadline, "Expected the published report header");
    await new Promise((resolve) => setTimeout(resolve, READ_POLL_MS));
  }
  await readInPanel(RECORD_PRODUCT, record);
}

export async function headReadsRecord(record: string): Promise<void> {
  await clickInLeadRow("link", LEAD.review);
  await readInPanel(RECORD_PRODUCT, record);
}

export async function openReviewQueue(): Promise<void> {
  const session = headSession();
  await openAsNewVisitor(ROLE_HOME_PATH.head, session);
  // The queue is readable before its controls work: they start disabled.
  await command(
    ["wait", "--fn", "document.querySelector('.page-controls:enabled') !== null"],
    session,
  );
  await waitScope({ role: "region", name: RU.queue }, session);
}

export async function headSendsBack(reason: string): Promise<void> {
  const session = headSession();
  await openReviewQueue();
  await clickInLeadRow("button", LEAD.details);
  await clickInLeadRow("button", LEAD.requestChanges);
  const dialog = { role: "dialog", name: LEAD.requestDialog };
  await command(
    ["fill", await scopedRef(dialog, "textbox", { name: RU.reason, session }), reason],
    session,
  );
  await clickIn(dialog, RU.sendBack, session);
  await waitClosed(dialog, session);
  await waitSnapshot(
    (data) => leadRows(data).some((row) => row.snapshot.includes(RU.returned)),
    "Expected the lead's queue row to show the return",
    session,
  );
}

export async function headPublishes(): Promise<void> {
  const session = headSession();
  // Publishing lives on the report page, not on the dashboard.
  await openAsNewVisitor(`/head/report/${LEAD_FORM_FIXTURE.reportId}`, session);
  await clickNamed("button", RU.publish);
  const dialog = { role: "alertdialog", name: RU.publishTitle };
  await waitScope(dialog, session);
  // One lead has not submitted and the other's section is not approved, so the
  // confirmation says "anyway".
  await waitSnapshot(
    (data) => refsByRole(data, "button", RU.publishAnyway).length === 1,
    "Expected the publish confirmation",
    session,
  );
  await clickIn(dialog, RU.publishAnyway, session);
  await waitText(RU.publishedToast, session);
}
