import assert from "node:assert/strict";

import { CIRCLE_TEXTS } from "../../../setup/fixture-data.js";
import { command, refsByRole, waitText } from "../../browser.js";
import {
  LEAD_FORM_FIXTURE,
  scopeCount,
  scopeSnapshot,
  waitClosed,
  waitScope,
  waitSnapshot,
} from "../../helpers.js";
import { VISIBILITY_TIMEOUT_MS } from "../../overview/wait-snapshot.js";
import { withTallViewport } from "../lifecycle/submission.js";
import { type Area, type Input } from "./ru-input.js";
import {
  editTrigger,
  entryForm,
  entryLine,
  productName,
  RU,
  SAVE_STATUS,
  statusPrefix,
  WEEK_HEADING,
} from "./ru-labels.js";

/** The seeded product that receives the journey's own record. */
export const RECORD_PRODUCT = "Каталог товаров";
// Must not contain the journey's record, or a search for the record would find this one.
const SECOND_RECORD = CIRCLE_TEXTS.secondRecord;
// Autosave is debounced: give an edit this long to show as pending.
const DIRTY_WAIT_MS = 3000;
// A status read is one CLI round trip; this only paces the reads.
const STATUS_POLL_MS = 250;
const STATUS_TEXTS = `Array.from(document.querySelectorAll('[role="status"]')).map(element => element.textContent?.trim() ?? '')`;

const isUnsettled = (text: string): boolean =>
  SAVE_STATUS.unsettled.includes(text) || new RegExp(SAVE_STATUS.unsettledCount, "u").test(text);
const isSaved = (text: string): boolean =>
  SAVE_STATUS.saved.includes(text) || text.startsWith(SAVE_STATUS.savedAtPrefix);

async function statusTexts(): Promise<string[]> {
  const { result } = await command(["eval", STATUS_TEXTS]);
  assert(Array.isArray(result), "Missing the autosave status texts");
  return result.map((text) => String(text));
}

// The fixed script only lists the status texts; the comparison with the Russian
// dictionary happens in Node, so no dictionary text becomes page code.
async function waitPage(settled: (texts: string[]) => boolean, description: string): Promise<void> {
  const deadline = performance.now() + VISIBILITY_TIMEOUT_MS;
  for (;;) {
    if (settled(await statusTexts())) return;
    assert(performance.now() < deadline, description);
    await new Promise((resolve) => setTimeout(resolve, STATUS_POLL_MS));
  }
}

async function waitSaved(): Promise<void> {
  const dirtyDeadline = performance.now() + DIRTY_WAIT_MS;
  await waitPage(
    (texts) => texts.some(isUnsettled) || performance.now() > dirtyDeadline,
    `Expected the edit to show as pending within ${DIRTY_WAIT_MS} ms`,
  );
  await waitPage(
    (texts) => texts.some(isSaved) && !texts.some(isUnsettled),
    "Expected every edit to show as saved",
  );
}

/** Searches the whole page: a collapsed product heading that quotes the text counts too. */
export async function waitReadable(text: string): Promise<void> {
  await waitSnapshot((data) => data.snapshot.includes(text), `Expected readable text: ${text}`);
}

export async function continueToWrite(input: Input): Promise<void> {
  await waitScope(WEEK_HEADING);
  const data = await waitSnapshot(
    (observed) =>
      scopeCount(observed, "region", RU.overview) === 1 ||
      refsByRole(observed, "button", RU.toWrite).length === 1,
    "Expected the overview or the last week step",
  );
  if (refsByRole(data, "button", RU.toWrite).length === 0) return;
  await input.activate({ role: "button", name: RU.toWrite });
  await waitScope({ role: "region", name: RU.overview });
}

async function addRecord(input: Input, product: string, text: string): Promise<void> {
  const name = entryForm(product);
  const form: Area = { role: "form", name, css: `form[aria-label=${JSON.stringify(name)}]` };
  await input.focus({ role: "textbox", name: entryLine(product) });
  await command(["keyboard", "type", text]);
  await waitScope(form);
  await input.saveEntry(form);
  await waitClosed(form);
}

/** The seeded carried item blocks submission until the lead picks its status. */
async function confirmCarriedItem(input: Input): Promise<void> {
  const name = productName(LEAD_FORM_FIXTURE.carriedProductName);
  const area = { role: "article", name, css: `article[aria-label=${JSON.stringify(name)}]` };
  await input.activate({ role: "button", name: RU.unsetStatus, area });
  await input.choose(RU.inProgress);
  const prefix = statusPrefix(LEAD_FORM_FIXTURE.carriedText);
  await waitSnapshot(
    (data) => Object.values(data.refs).some((ref) => ref.name?.startsWith(prefix) === true),
    "Expected the chosen status on the carried item",
  );
}

/** Writes the lead's own record and clears the other blockers of the demo week. */
export async function writeWeek(input: Input, record: string): Promise<void> {
  await continueToWrite(input);
  await addRecord(input, RECORD_PRODUCT, record);
  await addRecord(input, LEAD_FORM_FIXTURE.singleStageProductName, SECOND_RECORD);
  for (const activity of [
    LEAD_FORM_FIXTURE.activityName,
    "Исследование новых интеграций",
    "Технический долг и рефакторинг",
  ]) {
    await addRecord(input, activity, `E2E работа за неделю: ${activity}`);
  }
  await confirmCarriedItem(input);
  await waitSaved();
}

export async function extendRecord(
  input: Input,
  original: string,
  addition: string,
): Promise<void> {
  await input.activate({ role: "button", name: editTrigger(original) });
  await waitSnapshot(
    (data) => refsByRole(data, "textbox", RU.textEditor).length === 1,
    "Expected the inline text editor",
  );
  await input.extendText(original, addition);
  await waitReadable(`${original}${addition}`);
  await waitSaved();
}

async function confirmSubmission(input: Input): Promise<void> {
  const dialog: Area = { role: "alertdialog", name: RU.confirmTitle, css: '[role="alertdialog"]' };
  await input.activate({ role: "button", name: RU.confirmAndSubmit });
  const data = scopeSnapshot(await waitScope(dialog), dialog.role, dialog.name);
  // The dialog words its button by whether unset stages get promoted.
  const name = RU.confirmButtons.find((label) => refsByRole(data, "button", label).length > 0);
  await input.activate({ role: "button", name: name ?? RU.confirmButtons[0], area: dialog });
  await waitText(RU.submittedToast);
  await waitClosed(dialog);
}

export async function submitSection(input: Input, onPreview?: () => Promise<void>): Promise<void> {
  await input.activate({ role: "button", name: RU.toPreview });
  await waitScope({ role: "region", name: RU.preview });
  await onPreview?.();
  await withTallViewport(() => confirmSubmission(input));
  await waitScope({ role: "button", name: RU.requestReopen });
}
