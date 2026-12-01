import assert from "node:assert/strict";
import test from "node:test";

import { ROLE_HOME_PATH, ROLE_LABEL } from "@weeklyreport/shared";

import {
  command,
  getUrl,
  open,
  refsByRole,
  reload,
  waitText,
} from "./browser.js";
import { registerE2eHooks } from "./fixtures.js";
import { waitScope, waitSnapshot } from "./helpers.js";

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
    await waitScope({ role: "heading", name: "My Report" });
    await command([
      "wait",
      "--fn",
      `(${THIS_WEEK_ENTRY.toString()}).test(${ACTIVE_NAME})`,
    ]);
    const landed = await command(["eval", ACTIVE_NAME]);
    const unit = THIS_WEEK_ENTRY.exec(String(landed.result))?.[1];
    assert(
      unit,
      `Expected a This week entry line, got ${String(landed.result)}`,
    );

    const text = `Reporter fast entry ${width}`;
    await command(["keyboard", "type", text]);
    await command(["press", "Enter"]);
    await command(["wait", "--fn", SETTLED_SAVE]);
    assert(
      clicks <= MAX_CLICKS,
      `Expected at most ${MAX_CLICKS} clicks, got ${clicks}`,
    );
    assert.equal(clicks, 1);

    await reload();
    await waitText(text);
    // The item must come back in This week of the unit whose line held focus.
    await command([
      "wait",
      "--fn",
      `[...document.querySelectorAll('[data-overview-focus^="title:current:"]')].some(element => element.textContent?.includes(${JSON.stringify(text)}) && element.closest('article')?.textContent?.includes(${JSON.stringify(unit)}))`,
    ]);
  });
}
