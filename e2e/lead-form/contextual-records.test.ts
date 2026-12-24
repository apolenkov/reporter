import assert from "node:assert/strict";
import test from "node:test";

import { openLeadReport } from "./access.js";
import { command, fill, findRole, getAttr, reload, snapshot, waitText } from "./browser.js";
import { registerE2eHooks } from "./fixtures.js";
import { assertFocused } from "./focus.js";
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
import { openReviewStep } from "./week-page.js";

registerE2eHooks();

for (const kind of ["risk", "decision"] as const) {
  for (const context of [
    {
      unit: "Product",
      parent: LEAD_FORM_FIXTURE.singleStageProductName,
      width: 1280,
    },
    { unit: "Activity", parent: LEAD_FORM_FIXTURE.activityName, width: 375 },
  ]) {
    void test(`inline ${kind} for ${context.parent} saves a private unfinished draft at ${context.width}px`, async () => {
      await command(["set", "viewport", String(context.width), "900"]);
      await openLeadReport();
      await continueToWriteStep();
      const name = `Add ${kind} to ${context.parent}`;
      const unit = {
        role: "article",
        name: `${context.unit} ${context.parent}`,
      };
      const start = kind === "risk" ? "+ Risk" : "+ Decision";
      await command(["click", await scopedRef(unit, { role: "button", name: start })]);
      const form = { role: "form", name };
      await waitScope(form);
      await command([
        "eval",
        `(() => {
        if (document.activeElement?.getAttribute('name') !== 'text') throw new Error('Primary field must receive focus');
        const form = document.querySelector('form[aria-label=${JSON.stringify(name)}]');
        if (form?.closest('article')?.getAttribute('aria-label') !== ${JSON.stringify(unit.name)} || form.closest('[data-overview-create-lane]')) throw new Error('Record form must belong to the unit, without an item week lane');
        if (document.documentElement.scrollWidth > window.innerWidth) throw new Error('Document overflow');
        return true;
      })()`,
      ]);
      const text = `E2E inline unfinished ${kind} ${context.width}`;
      await fill(kind === "risk" ? "Risk" : "Decision", text);
      await findRole("button", `Save ${kind}`, { action: "click" });
      await waitClosed(form);
      await waitText("Saved draft — needs details");
      await assertFocused(start);
      assert.equal(await getAttr("article:has(:focus)", "aria-label"), unit.name);
      await reload();
      await continueToWriteStep();
      await scopedRef(unit, { role: "button", name: `Edit ${kind}: ${text}` });
      const page = await snapshot();
      const article = scopeSnapshot(page, unit.role, unit.name);
      const matches = scopeSnapshots(article, "listitem").filter(
        (row) => scopeCount(row, "button", `Edit ${kind}: ${text}`) === 1,
      );
      assert.equal(matches.length, 1, "Expected one persisted record in its unit");
      const [record] = matches;
      assert.ok(record);
      assert.match(record.snapshot, /Incomplete/u);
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
        "document.activeElement?.matches('[role=dialog] textarea[id$=impact]')",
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
      if (context.width >= 768) {
        const submit = oneRef(await snapshot(), "button", /^Submit · \d+ to fix$/u);
        assert.equal(
          await getAttr(submit, "aria-disabled"),
          "true",
          "Unfinished details must block section submission",
        );
      }
    });
  }
}
