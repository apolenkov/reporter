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

it("keeps Russian week and slide actions consistent with their dialogs and notices", () => {
  const header = createTranslatorFor("ru", "leadHeader");
  const period = createTranslatorFor("ru", "leadPeriod");
  const errors = createTranslatorFor("ru", "leadErrors");
  expect(header("header.submit")).toBe("Отправить");
  expect(header("readiness.submit")).toBe(header("header.submit"));
  expect(header("confirmDialog.confirm")).toBe(header("header.submit"));
  expect(header("header.requestReopen")).toBe("Запросить возврат");
  expect(period("requestReopen.title")).toBe(header("header.requestReopen"));
  expect(header("header.undo")).toBe("Отменить");
  expect(errors("overview.undoLabel")).toBe(header("header.undo"));
  expect(header("header.revoke")).toBe("Вернуть в черновик");
  expect(header("dialogs.revokeLabel")).toBe(header("header.revoke"));
});
