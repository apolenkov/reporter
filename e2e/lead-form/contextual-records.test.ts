import assert from "node:assert/strict";
import test from "node:test";

import { openLeadReport } from "./access.js";
import { command, fill, findRole, getAttr, reload, snapshot, waitText } from "./browser.js";
import { registerE2eHooks } from "./fixtures.js";
import { assertFocused, centerControl } from "./focus.js";
import {
  continueToWriteStep,
  LEAD_FORM_FIXTURE,
  oneRef,
  scopeCount,
  scopedRef,
  scopeSnapshot,
  scopeSnapshots,
  waitClosed,
  waitScope,
} from "./helpers.js";
import { assertBlockedSubmit, openReviewStep } from "./week-page.js";

registerE2eHooks();

for (const kind of ["risk", "decision"] as const) {
  for (const context of [
    { parent: LEAD_FORM_FIXTURE.singleStageProductName, width: 1280 },
    { parent: LEAD_FORM_FIXTURE.activityName, width: 375 },
  ]) {
    void test(`modal ${kind} for ${context.parent} saves a private unfinished draft at ${context.width}px`, async () => {
      await command(["set", "viewport", String(context.width), "900"]);
      await openLeadReport();
      await continueToWriteStep();
      const name = `Add ${kind} to ${context.parent}`;
      const unit = {
        role: "article",
        name: `Product ${context.parent}`,
      };
      const start = kind === "risk" ? "+ Risk" : "+ Decision";
      const trigger = await scopedRef(unit, "button", { name: start });
      await centerControl(trigger);
      await command(["click", trigger]);
      const form = { role: "form", name };
      const opened = await waitScope({ role: "dialog", name: `New ${kind}` });
      const dialog = scopeSnapshot(opened, "dialog", `New ${kind}`);
      assert.equal(scopeCount(dialog, "form", name), 1);
      assert.equal(scopeCount(dialog, "StaticText", context.parent), 1);
      assert.equal(scopeCount(dialog, "group", "Stage"), 0);
      await command([
        "eval",
        `(() => {
        if (document.activeElement?.getAttribute('name') !== 'text') throw new Error('Primary field must receive focus');
        const form = document.querySelector('form[aria-label=${JSON.stringify(name)}]');
        if (!form?.closest('[role="dialog"]') || form.closest('[data-overview-create-lane]')) throw new Error('Record form must open as a dialog outside the week lanes');
        if (document.documentElement.scrollWidth > window.innerWidth) throw new Error('Document overflow');
        return true;
      })()`,
      ]);
      const text = `E2E inline unfinished ${kind} ${context.width}`;
      await fill(kind === "risk" ? "Risk" : "Decision", text);
      await findRole("button", "Save", { action: "click" });
      await waitClosed(form);
      await waitText("Saved draft — needs details");
      await assertFocused(start);
      assert.equal(await getAttr("article:has(:focus)", "aria-label"), unit.name);
      await reload();
      await continueToWriteStep();
      await scopedRef(unit, "button", { name: `Edit ${kind}: ${text}` });
      const page = await snapshot();
      const article = scopeSnapshot(page, unit.role, unit.name);
      const matches = scopeSnapshots(article, "listitem").filter(
        (row) => scopeCount(row, "button", `Edit ${kind}: ${text}`) === 1,
      );
      assert.equal(matches.length, 1, "Expected one persisted record in its unit");
      const [record] = matches;
      assert.ok(record);
      assert.match(record.snapshot, /Saved, unfinished/u);
      await openReviewStep();
      await waitScope({ role: "region", name: "Section preview before submission" });
      const blocker = oneRef(
        await snapshot(),
        "link",
        new RegExp(`Finish the ${kind} "${text}"`, "u"),
      );
      await command(["click", blocker]);
      await command([
        "wait",
        "--fn",
        "document.activeElement?.matches('[role=dialog] textarea[name=impact]')",
      ]);
      await findRole("button", "Cancel", { action: "click" });
      await openReviewStep();
      await waitScope({ role: "region", name: "Section preview before submission" });
      const previewSubmit = oneRef(await snapshot(), "button", /^Finish \d+ issues? first$/u);
      assert.notEqual(
        await getAttr(previewSubmit, "disabled"),
        null,
        "Unfinished details must block section submission",
      );
      await assertBlockedSubmit(oneRef(await snapshot(), "button", "What to fix"));
    });
  }
}
