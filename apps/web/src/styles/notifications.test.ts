import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import postcss from "postcss";
import { expect, it } from "vitest";

const read = (file: string): string =>
  readFileSync(resolve(process.cwd(), "src/styles", file), "utf8");

it("raises notices above the buttons of an open dialog and of the pinned week bar", () => {
  const raised = new Map<string, string>();
  const screens = new Map<string, string>();
  postcss.parse(read("notifications.css")).walkRules((rule) => {
    const selector = rule.selector.replaceAll(/\s+/gu, " ");
    raised.set(selector, rule.toString());
    if (rule.parent instanceof postcss.AtRule) screens.set(selector, rule.parent.params);
  });

  expect(read("app.css")).toContain('@import "./notifications.css";');
  const besideDialog = ':root:has([role="dialog"], [role="alertdialog"]) [data-sonner-toaster]';
  expect(raised.get(besideDialog)).toContain("margin-bottom: 6rem");
  // On a wide screen the raised notice would cover the buttons of a centered dialog.
  expect(screens.get(besideDialog)).toBe("screen and (width < 48rem)");
  // In a low window its buttons reach the notice, so the notice stands to the left of it.
  const centered =
    ':root:has([data-slot="dialog-content"], [data-slot="sheet-content"], [role="alertdialog"]) [data-sonner-toaster][data-x-position="center"]';
  expect(screens.get(centered)).toBe("screen and (width >= 80rem)");
  expect(raised.get(centered)).toContain("left: 1rem");
  expect(raised.get(":root:has(.lead-week-actions) [data-sonner-toaster]")).toContain(
    "margin-bottom: 4.5rem",
  );
});
