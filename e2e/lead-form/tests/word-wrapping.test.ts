import assert from "node:assert/strict";
import test from "node:test";

import { DEV_LOGIN_EMAIL_BY_ROLE, LOCALE_COOKIE, type Role } from "@weeklyreport/shared";

import { E2E_BASE_URL } from "../../setup/environment/base-url.js";
import { command, openAsNewVisitor } from "../browser.js";
import { registerE2eHooks } from "../fixtures.js";

registerE2eHooks();

const ROLES: readonly Role[] = ["lead", "head", "admin", "viewer"];
const WIDTHS = [320, 390];
const HEADER_READY = "Boolean(document.querySelector('[data-testid=nav-identity]'))";

// Lists the words drawn on two lines although they would fit their block on one.
// A person's name fits a phone block, so a split name is listed here too.
const SPLIT_WORDS = `(() => {
  const split = new Set();
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap';
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const element = node.parentElement;
    if (!element.checkVisibility() || element.closest('.sr-only, script, style')) continue;
    for (const match of node.data.matchAll(/[^\\s\\u00a0]+/g)) {
      const range = document.createRange();
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const lines = new Set([...range.getClientRects()].map(rect => Math.round(rect.top)));
      if (lines.size < 2) continue;
      let block = element;
      while (getComputedStyle(block).display.startsWith('inline') && !block.matches('.whole-word')) block = block.parentElement;
      if (block.matches('.whole-word')) block = block.parentElement;
      const style = getComputedStyle(block);
      const room = block.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      probe.textContent = match[0];
      element.appendChild(probe);
      if (probe.getBoundingClientRect().width <= room) split.add(match[0]);
      probe.remove();
    }
  }
  return [...split].join(', ');
})()`;

for (const role of ROLES) {
  void test(`the ${role} home page on a phone never splits a word that fits its line`, async () => {
    await command(["cookies", "set", LOCALE_COOKIE, "ru", "--url", E2E_BASE_URL]);
    const email = encodeURIComponent(DEV_LOGIN_EMAIL_BY_ROLE[role]);
    await openAsNewVisitor(`/auth/dev-login?role=${role}&email=${email}`);
    await command(["wait", "--fn", HEADER_READY]);
    for (const width of WIDTHS) {
      await command(["set", "viewport", String(width), "900"]);
      const { result } = await command(["eval", SPLIT_WORDS]);
      assert.equal(result, "", `${role}, ${String(width)}px`);
    }
  });
}
