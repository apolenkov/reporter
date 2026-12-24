import assert from "node:assert/strict";

import { ROLE_HOME_PATH } from "@weeklyreport/shared";

import {
  type BrowserSnapshot,
  command,
  getUrl,
  headSession,
  openAsNewVisitor,
  refsByRole,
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
async function openProductPanel(product: string): Promise<void> {
  const session = headSession();
  const toggle = `[...document.querySelectorAll('button[data-product-accordion-toggle][id]')].find(button => button.querySelector('[data-part="title"]')?.textContent.includes(${JSON.stringify(product)}))`;
  // The row button stays disabled until the page script is ready, so wait for that, not only for the row.
  await command(["wait", "--fn", `(${toggle})?.disabled === false`], session);
  // The report page smooth-scrolls the focused card shortly after load, so the row can
  // slide out from under the press. Centre it, wait for it to hold its place, then press.
  const { result } = await command(
    [
      "eval",
      `(() => { const button = ${toggle}; if (button.ariaExpanded === 'true') return ''; button.scrollIntoView({ block: 'center' }); return button.id; })()`,
    ],
    session,
  );
  if (typeof result === "string" && result !== "") {
    // A beat with the same row position is the end of that scroll, not a pause mid-flight.
    await command(
      [
        "wait",
        "--fn",
        `(() => { const button = ${toggle}; if (!button) return false; const top = Math.round(button.getBoundingClientRect().top); const mark = ${JSON.stringify(result)} + ':' + top; if (window.__e2eRowMark !== mark) { window.__e2eRowMark = mark; window.__e2eRowStillFrom = performance.now(); return false; } return performance.now() - window.__e2eRowStillFrom >= 500; })()`,
      ],
      session,
    );
    await command(["click", `#${result}`], session);
  }
  await command(["wait", "--fn", `(${toggle})?.ariaExpanded === 'true'`], session);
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
  const header = `document.querySelector('header[data-layout-key="weekly-report-header"]')?.textContent ?? ''`;
  await command(
    [
      "wait",
      "--fn",
      `(() => { const text = ${header}; return text.includes(${JSON.stringify(RU.published)}) && !${JSON.stringify(RU.stillChanging)}.some(state => text.includes(state)); })()`,
    ],
    headSession(),
  );
  await readInPanel(RECORD_PRODUCT, record);
}

export async function headReadsRecord(record: string): Promise<void> {
  await clickInLeadRow("link", LEAD.review);
  await readInPanel(RECORD_PRODUCT, record);
}

export async function headSendsBack(reason: string): Promise<void> {
  const session = headSession();
  await openAsNewVisitor(ROLE_HOME_PATH.head, session);
  // The queue is readable before its controls work: they start disabled.
  await command(
    ["wait", "--fn", "document.querySelector('.page-controls:enabled') !== null"],
    session,
  );
  await clickInLeadRow("button", LEAD.details);
  await clickInLeadRow("button", LEAD.requestChanges);
  const dialog = { role: "dialog", name: LEAD.requestDialog };
  await command(
    ["fill", await scopedRef(dialog, { role: "textbox", name: RU.reason }, session), reason],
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
