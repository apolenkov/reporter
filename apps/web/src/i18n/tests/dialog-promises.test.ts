import { expect, it } from "vitest";

import { createTranslatorFor } from "../translate";

it.each(["ru", "en"] as const)("%s dialogs promise no letter or notification", (locale) => {
  const period = createTranslatorFor(locale, "leadPeriod");
  const header = createTranslatorFor(locale, "leadHeader");
  expect(period("requestReopen.footnote")).not.toMatch(/email/i);
  expect(header("dialogs.revokeConsequence")).not.toMatch(/получит уведомление|will be notified/i);
});
