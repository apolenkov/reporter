import { expect, it } from "vitest";

import { createTranslatorFor } from "./translate";

it.each(["ru", "en"] as const)("%s dialogs promise no letter or notification", (locale) => {
  const period = createTranslatorFor(locale, "leadPeriod");
  const header = createTranslatorFor(locale, "leadHeader");
  const records = createTranslatorFor(locale, "leadRecords");
  expect(period("requestReopen.footnote")).not.toMatch(/email/i);
  expect(header("dialogs.revokeConsequence")).not.toMatch(/получит уведомление|will be notified/i);
  const requestChangesHint = records("review.requestChanges.hint");
  expect(requestChangesHint).not.toMatch(/email|письм|уведомл|notif/i);
  expect(requestChangesHint).toMatch(
    locale === "ru" ? /увидит замечание в отчёте/u : /see the note in the report/u,
  );
});
