// Screen-shot primitives for the Russian circle: full-page shots at the two
// stage widths, the head queue rows of one lead, the product panel, writing
// one record and the submit button walk. Shot steps only: they never judge.
import assert from "node:assert/strict";
import { join } from "node:path";

import { THEME_COOKIE } from "@weeklyreport/shared";

import { E2E_BASE_URL } from "../../../setup/environment/base-url.js";
import {
  type BrowserSnapshot,
  command,
  headSession,
  refsByRole,
  reload,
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
import { withTallViewport } from "../lifecycle/submission.js";
import { POINTER } from "./ru-input.js";
import { entryForm, entryLine, headNames, RU } from "./ru-labels.js";
import { continueToWrite, extendRecord } from "./ru-lead-steps.js";

const PRODUCT = LEAD_FORM_FIXTURE.productName;
const FORM = entryForm(PRODUCT);
export const LEAD_ROW = headNames(LEAD_FORM_FIXTURE.leadDisplayName);
const MOBILE = 390;
const FULL_HD = 1440;
const STAGE_WIDTHS = [MOBILE, FULL_HD] as const;
const WORK_WIDTH = 1280;
const STAGE_HEIGHT = 900;

async function shot(session: string | undefined, directory: string, name: string): Promise<string> {
  const file = `${name}.png`;
  await command(["screenshot", "--full", join(directory, file)], session);
  return file;
}

/** One shot of the current screen at every stage width. */
export async function stageShots(
  session: string | undefined,
  directory: string,
  label: string,
): Promise<string[]> {
  const files: string[] = [];
  for (const width of STAGE_WIDTHS) {
    await command(["set", "viewport", String(width), String(STAGE_HEIGHT)], session);
    files.push(await shot(session, directory, `${label}-${String(width)}`));
  }
  await command(["set", "viewport", String(WORK_WIDTH), String(STAGE_HEIGHT)], session);
  return files;
}

/** The current screen in both themes at 390 and 1440. */
export async function themeShots(
  session: string | undefined,
  directory: string,
  label: string,
): Promise<string[]> {
  const files: string[] = [];
  for (const width of STAGE_WIDTHS) {
    for (const theme of ["light", "dark"]) {
      await command(["cookies", "set", THEME_COOKIE, theme, "--url", E2E_BASE_URL], session);
      await command(["set", "viewport", String(width), String(STAGE_HEIGHT)], session);
      await reload(session);
      files.push(await shot(session, directory, `${label}-${theme}-${String(width)}`));
    }
  }
  await command(["cookies", "set", THEME_COOKIE, "light", "--url", E2E_BASE_URL], session);
  return files;
}

function leadRows(data: BrowserSnapshot): BrowserSnapshot[] {
  if (scopeCount(data, "region", RU.queue) !== 1) return [];
  return scopeSnapshots(scopeSnapshot(data, "region", RU.queue), "listitem").filter((row) =>
    row.snapshot.includes(LEAD_FORM_FIXTURE.leadDisplayName),
  );
}

export async function clickInLeadRow(role: string, name: string): Promise<void> {
  const session = headSession();
  const refsOf = (observed: BrowserSnapshot): string[] =>
    leadRows(observed).flatMap((row) => refsByRole(row, role, name));
  const data = await waitSnapshot(
    (observed) => refsOf(observed).length === 1,
    `Expected ${name} in the lead's queue row`,
    session,
  );
  const [ref] = refsOf(data);
  assert(ref, "Missing accessibility reference");
  await command(["click", ref], session);
}

async function leadRowShows(name: string): Promise<void> {
  await waitSnapshot(
    (data) => leadRows(data).some((row) => row.snapshot.includes(name)),
    `Expected the lead's queue row to show ${name}`,
    headSession(),
  );
}

const TOGGLE_SCRIPT = `((product) => {
  const buttons = Array.from(document.querySelectorAll('button[data-product-accordion-toggle][id]'));
  return buttons.find((button) =>
    button.querySelector('[data-part="title"]')?.textContent.includes(product));
})`;

/** Opens the lead's product panel on the report page and waits for the record inside. */
export async function openProductPanel(session: string, record: string): Promise<void> {
  const toggle = `(${TOGGLE_SCRIPT})(${JSON.stringify(PRODUCT)})`;
  await command(["wait", "--fn", `${toggle}?.disabled === false`], session);
  const hide = `(() => { const b = ${toggle}; if (!b || b.ariaExpanded === 'true') return '';
    b.scrollIntoView({ block: 'center' }); return b.id; })()`;
  const { result } = await command(["eval", hide], session);
  if (typeof result === "string" && result !== "") {
    await command(["click", `#${result}`], session);
  }
  await waitSnapshot(
    (data) => data.snapshot.includes(record),
    `Expected the record in the panel of ${PRODUCT}`,
    session,
  );
}

export async function writeRecord(text: string): Promise<void> {
  await continueToWrite(POINTER);
  await POINTER.focus({ role: "textbox", name: entryLine(PRODUCT) });
  await command(["keyboard", "type", text]);
  await waitScope({ role: "form", name: FORM });
  await POINTER.saveEntry({
    role: "form",
    name: FORM,
    css: `form[aria-label=${JSON.stringify(FORM)}]`,
  });
  await waitClosed({ role: "form", name: FORM });
}

async function snapshotRef(role: string, name: string): Promise<string> {
  const data = await waitSnapshot(
    (observed) => refsByRole(observed, role, name).length === 1,
    `Expected one ${role}: ${name}`,
  );
  return oneRef(data, role, name);
}

export async function confirmSubmit(): Promise<void> {
  await command(["click", await snapshotRef("button", RU.toPreview)]);
  await waitScope({ role: "region", name: RU.preview });
  const dialog = { role: "alertdialog", name: RU.confirmTitle };
  await withTallViewport(async () => {
    const data = scopeSnapshot(await waitScope(dialog), dialog.role, dialog.name);
    const name = RU.confirmButtons.find((label) => refsByRole(data, "button", label).length > 0);
    await clickIn(dialog, name ?? RU.confirmButtons[0]);
    await waitText(RU.submittedToast);
    await waitClosed(dialog);
  });
}

/** Head returns the section with a reason, after shooting queue, dialog, row. */
export async function returnSection(
  directory: string,
  shots: string[],
  reason: string,
): Promise<void> {
  const session = headSession();
  shots.push(...(await stageShots(session, directory, "report-lifecycle-queue-before-return")));
  await clickInLeadRow("button", LEAD_ROW.details);
  await clickInLeadRow("button", LEAD_ROW.requestChanges);
  const dialog = { role: "dialog", name: LEAD_ROW.requestDialog };
  await waitScope(dialog, session);
  shots.push(...(await stageShots(session, directory, "review-verdict-dialog")));
  await command(
    ["fill", await scopedRef(dialog, "textbox", { name: RU.reason, session }), reason],
    session,
  );
  await command(
    ["click", await scopedRef(dialog, "button", { name: RU.sendBack, session })],
    session,
  );
  await waitClosed(dialog, session);
  await leadRowShows(RU.returned);
  shots.push(...(await stageShots(session, directory, "review-verdict-returned-row")));
}

/** Lead reads the return, extends the record with the addition, resubmits. */
export async function leadFixesAndResubmits(
  directory: string,
  shots: string[],
  fix: { record: string; addition: string },
): Promise<void> {
  await reload();
  await continueToWrite(POINTER);
  await waitScope({ role: "region", name: RU.feedback });
  shots.push(...(await stageShots(undefined, directory, "review-returned-section")));
  await extendRecord(POINTER, fix.record, fix.addition);
  await confirmSubmit();
}
