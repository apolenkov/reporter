import assert from "node:assert/strict";
import test from "node:test";

import {
  MAX_ACTIVITY_NAME_LENGTH,
  SAFE_TEXT_MAX_LENGTH,
} from "@weeklyreport/shared";

import { openLeadReport } from "../../access.js";
import {
  command,
  findRole,
  getAttr,
  reload,
  snapshot,
  waitText,
} from "../../browser.js";
import {
  LEAD_FORM_FIXTURE,
  oneRef,
  saveDraft,
  scopedRef,
  waitButton,
  waitClosed,
  waitScope,
} from "../../helpers.js";
import {
  ACTIVITY_ARTICLE,
  clickIn,
  fillIn,
  inputValue,
  namedScope,
  WEEKLY_EDIT,
  WEEKLY_FORM,
} from "./entry-controls.js";
import { checkRecordLimit } from "./item-limits.js";

export function registerFieldLimitsCases(): void {
  for (const kind of ["risk", "decision"] as const) {
    void test(`${kind} text limits reject oversized fields and persist corrected boundaries`, async () => {
      await openLeadReport();
      const activity = { role: "article", name: ACTIVITY_ARTICLE };
      await clickIn(activity, "+ Risk or decision");
      if (kind === "decision") {
        await command([
          "click",
          await scopedRef(activity, "radio", "Decision"),
        ]);
      }
      const dialog = {
        role: "form",
        name: `Add ${kind} to ${LEAD_FORM_FIXTURE.activityName}`,
      };
      await waitScope(dialog);
      // The quick form asks for the primary text; impact and mitigation (or
      // deadline) are optional details behind one expander.
      await clickIn(
        dialog,
        kind === "risk"
          ? "+ Add impact and mitigation"
          : "+ Add impact and deadline",
      );
      const fields =
        kind === "risk"
          ? ["Risk", "Impact", "Mitigation"]
          : ["Decision", "Impact"];
      for (const label of fields)
        await fillIn(dialog, label, `E2E ${kind} ${label}`);
      const boundaries = fields.map((label) =>
        `E2E ${kind} ${label} `.padEnd(SAFE_TEXT_MAX_LENGTH, "x"),
      );
      for (const [index, label] of fields.entries()) {
        const boundary = await checkRecordLimit(
          dialog,
          label,
          `E2E ${kind} ${label} `,
          `Save ${kind}`,
          "on-save",
        );
        assert.equal(boundary, boundaries[index]);
      }
      await clickIn(dialog, `Save ${kind}`);
      await waitClosed(dialog);
      await saveDraft();
      await reload();
      const text = boundaries.at(0);
      assert(text);
      // The overview renders before the saved record hydrates; wait for it.
      await command([
        "wait",
        "--fn",
        `document.body.textContent.includes(${JSON.stringify(text)})`,
      ]);
      // Saved records are edited from their section list.
      const heading = kind === "risk" ? "Risks & Blockers" : "Decisions";
      const count = kind === "risk" ? 2 : 3;
      await waitButton(`${heading} ( ${count} )`);
      await findRole("button", `${heading} ( ${count} )`, "click");
      await waitButton(`Edit ${kind}: ${text}`);
      const editRef = oneRef(
        await snapshot(),
        "button",
        `Edit ${kind}: ${text}`,
      );
      await command(["scrollintoview", editRef]);
      await command(["click", editRef]);
      const edited = {
        role: "dialog",
        name:
          kind === "risk"
            ? `Edit risk — ${LEAD_FORM_FIXTURE.activityName}`
            : "Edit decision",
      };
      await waitScope(edited);
      // Saved complete, the record's details are required again.
      for (const [index, label] of fields.entries())
        assert.equal(
          await inputValue(edited, label.endsWith(" *") ? label : `${label} *`),
          boundaries[index],
        );
      await clickIn(edited, "Cancel");
      await waitClosed(edited);
    });
  }
  void test("weekly title and description limits disable invalid saves and persist boundaries", async () => {
    await openLeadReport();
    await findRole("button", WEEKLY_EDIT, "click");
    for (const [label, limit] of [
      ["Weekly title", MAX_ACTIVITY_NAME_LENGTH],
      ["Description", SAFE_TEXT_MAX_LENGTH],
    ] as const) {
      const fieldName =
        label === "Weekly title"
          ? /^Weekly title(?: |$)/
          : /^Description(?: |$)/;
      await fillIn(WEEKLY_FORM, label, "x".repeat(limit + 1));
      assert.equal(
        await getAttr(
          await scopedRef(WEEKLY_FORM, "textbox", fieldName),
          "aria-invalid",
        ),
        "true",
      );
      assert.equal(
        (
          await command([
            "is",
            "enabled",
            await scopedRef(WEEKLY_FORM, "button", "Save weekly fields"),
          ])
        ).enabled,
        false,
      );
      assert.match(
        namedScope(await snapshot(), WEEKLY_FORM).snapshot,
        new RegExp(String.raw`${label} must be ${limit} characters or fewer\.`),
      );
      await fillIn(WEEKLY_FORM, fieldName, "x".repeat(limit));
      assert.equal(
        await getAttr(
          await scopedRef(WEEKLY_FORM, "textbox", label),
          "aria-invalid",
        ),
        "false",
      );
    }
    await clickIn(WEEKLY_FORM, "Save weekly fields");
    await waitClosed(WEEKLY_FORM);
    await saveDraft();
    await reload();
    // The saved title now names the Activity and its edit control; the
    // description shows read-only in its header before the form is reopened.
    const savedTitle = "x".repeat(MAX_ACTIVITY_NAME_LENGTH);
    await waitButton(`Edit weekly fields for ${savedTitle}`);
    await waitText("x".repeat(SAFE_TEXT_MAX_LENGTH));
    await findRole("button", `Edit weekly fields for ${savedTitle}`, "click");
    assert.equal(await inputValue(WEEKLY_FORM, "Weekly title"), savedTitle);
    assert.equal(
      await inputValue(WEEKLY_FORM, "Description"),
      "x".repeat(SAFE_TEXT_MAX_LENGTH),
    );
  });
}
