import assert from "node:assert/strict";
import test from "node:test";

import { findRole, openAsNewVisitor, reload } from "../browser.js";
import { registerE2eHooks } from "../fixtures.js";
import { waitScope } from "../helpers.js";

registerE2eHooks();

// Literal names on purpose: the screen must show these words to a new visitor.
void test("a new visitor works in Russian and keeps English after switching and reloading", async () => {
  await openAsNewVisitor("/?stay=1");
  await waitScope({ role: "link", name: "Лид" });
  await findRole("link", "Лид", "click");
  await waitScope({ role: "heading", name: "Мой отчёт" });

  await waitScope({ role: "button", name: "English" });
  await findRole("button", "English", "click");
  await waitScope({ role: "heading", name: "My Report" });

  await reload();
  const reloaded = await waitScope({ role: "heading", name: "My Report" });
  assert(!reloaded.snapshot.includes("Мой отчёт"), "The reloaded page must stay in English");
});
