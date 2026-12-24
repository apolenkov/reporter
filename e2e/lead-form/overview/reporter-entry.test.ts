import assert from "node:assert/strict";
import test from "node:test";

import { ROLE_HOME_PATH, ROLE_LABEL } from "@weeklyreport/shared";

import { command, getUrl, open, refsByRole, reload, waitText } from "../browser.js";
import { registerE2eHooks } from "../fixtures.js";
import { continueToWriteStep, waitScope, waitSnapshot } from "../helpers.js";
import { WEEK_HEADING } from "../week-page.js";

registerE2eHooks();

// The owner's bar: sign-in to a saved entry in at most two clicks.
const MAX_CLICKS = 2;
const THIS_WEEK_ENTRY = /^Add what happened — (.+), This week$/u;
// The overview header reports a settled autosave as "All changes saved".
const SETTLED_SAVE = `(() => {
  const statuses = Array.from(document.querySelectorAll('[role="status"]')).map(element => element.textContent?.trim() ?? '');
  return statuses.includes('All changes saved') && !statuses.some(text => /^(?:Saving|Pending|Save failed|Unsaved)/u.test(text));
})()`;
const ACTIVE_NAME =
  "document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName ?? ''";

for (const [width, height] of [
  [1280, 900],
  [375, 812],
] as const) {
  void test(`Reporter saves an entry within ${MAX_CLICKS} clicks of sign-in at ${width}px`, async () => {
    let clicks = 0;
    // Every pointer action in this journey goes through this one counter.
    const click = async (ref: string) => {
      clicks += 1;
      await command(["click", ref]);
    };
    await command(["set", "viewport", String(width), String(height)]);
    await open("/?stay=1");
    const name = ROLE_LABEL.lead;
    assert.equal(name, "Reporter");
    const login = await waitScope({ role: "link", name });
    const [ref] = refsByRole(login, "link", name);
    assert(ref, "Missing Reporter dev-login link");
    await click(ref);

    const home = ROLE_HOME_PATH.lead;
    await waitSnapshot(
      async () => new URL(await getUrl()).pathname.startsWith(`${home}/`),
      `Expected the Reporter report under ${home}/`,
    );
    await waitScope(WEEK_HEADING);
    await continueToWriteStep(undefined, click);
    await command(["wait", "--fn", `(${THIS_WEEK_ENTRY.toString()}).test(${ACTIVE_NAME})`]);
    // The first This week entry line in document order is the landing target.
    const first = await command([
      "eval",
      `document.querySelector('textarea[data-overview-focus^="add:"]:not([data-overview-focus$=":next"])')?.getAttribute('data-overview-focus') ?? ''`,
    ]);
    const entryKey = String(first.result);
    assert.match(entryKey, /^add:/u);
    const focused = await command([
      "eval",
      "document.activeElement?.getAttribute('data-overview-focus') ?? ''",
    ]);
    assert.equal(focused.result, entryKey, "Focus must start on the first entry");

    const text = `Reporter fast entry ${width}`;
    await command(["keyboard", "type", text]);
    await command(["press", "Enter"]);
    await command(["wait", "--fn", SETTLED_SAVE]);
    assert(clicks <= MAX_CLICKS, `Expected at most ${MAX_CLICKS} clicks, got ${clicks}`);
    assert.equal(clicks, 2);

    await reload();
    await continueToWriteStep();
    await waitText(text);
    // The item must come back in This week of the unit that held focus.
    const ENTRY_SELECTOR = JSON.stringify(`[data-overview-focus="${entryKey}"]`);
    await command([
      "wait",
      "--fn",
      `[...document.querySelectorAll('[data-overview-focus^="title:current:"]')].some(element => element.textContent?.includes(${JSON.stringify(text)}) && Boolean(element.closest('article')?.querySelector(${ENTRY_SELECTOR})))`,
    ]);
  });
}
