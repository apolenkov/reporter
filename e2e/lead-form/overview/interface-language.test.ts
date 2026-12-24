import assert from "node:assert/strict";
import test from "node:test";

import { command, findRole, openAsNewVisitor, reload } from "../browser.js";
import { registerE2eHooks } from "../fixtures.js";
import { waitScope } from "../helpers.js";
import { WEEK_HEADING } from "../week-page.js";

registerE2eHooks();

// Literal names on purpose: the screen must show these words to a new visitor.
void test("a new visitor works in Russian and keeps English after switching and reloading", async () => {
  await openAsNewVisitor("/?stay=1");
  await waitScope({ role: "link", name: "Лид" });
  await findRole("link", "Лид", { action: "click" });
  await waitScope({ role: "heading", name: /^Неделя .+$/u });

  // The lead's page keeps the language in the menu behind the lead's name.
  await command(["click", '[data-testid="nav-identity"]']);
  await waitScope({ role: "button", name: "English" });
  await findRole("button", "English", { action: "click" });
  await waitScope({ role: "heading", name: "Menu" });
  await command(["press", "Escape"]);
  await waitScope(WEEK_HEADING);

  await reload();
  const reloaded = await waitScope(WEEK_HEADING);
  assert(!reloaded.snapshot.includes("Неделя "), "The reloaded page must stay in English");
});
