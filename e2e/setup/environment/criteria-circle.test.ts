import assert from "node:assert/strict";
import test from "node:test";

import dashboard from "../../../apps/web/src/i18n/messages/ru/head-dashboard.json" with { type: "json" };
import site from "../../../apps/web/src/i18n/messages/ru/site.json" with { type: "json" };
import { PDF_MIN_BYTES } from "../../pdf-export/report-file.js";
import { reminderQueued } from "../../screens/criteria-circle.js";
import { countPages, recordPdfs, recoveryRows } from "../../screens/criteria-outbound.js";
import { createResults } from "../../screens/criteria-support.js";

void test("only the rendered success toast with a positive count confirms dispatch", () => {
  assert.ok(reminderQueued("Напоминание поставлено в очередь для 1 лида."));
  assert.ok(reminderQueued("Напоминание поставлено в очередь для 2 лидов (пропущено: 1)."));
  assert.equal(reminderQueued("Напоминание поставлено в очередь для 0 лидов."), false);
  assert.equal(reminderQueued(dashboard.alert.dispatchQueued), false);
  assert.equal(reminderQueued(dashboard.alert.noPending), false);
  assert.equal(
    reminderQueued(
      "Напоминания поставлены в очередь для 1 лида; ошибок: 1. Повторите попытку для неудавшихся.",
    ),
    false,
  );
});

void test("PDF verdicts track each job, page count and screenshot count", async () => {
  const empty = countPages(Buffer.from("<</Type /Pages /Count 0>>"));
  const pages = countPages(Buffer.from("<</Type/Page>><</Type /Page /Parent 1 0 R>>"));
  assert.equal(empty, 0);
  assert.equal(pages, 2);
  function report(kind: string, locale: string, count: number) {
    const file = `${kind}-${locale}.pdf`;
    return {
      file,
      locale,
      kind,
      bytes: PDF_MIN_BYTES + 1,
      pages: count,
      jobId: `job-${kind}-${locale}`,
      artifactName: file,
    };
  }
  const results = createResults(".");
  const more = { role: "button", name: site.pdf.loadMore };
  const replies = [
    { snapshot: "", refs: { e1: more } },
    { result: 1 },
    {},
    {},
    { snapshot: "", refs: {} },
    { result: ["pdf-recovery-row-other", "pdf-recovery-row-job-short-en"] },
  ];
  const calls: (readonly string[])[] = [];
  const rows = await recoveryRows({
    session: "head",
    close: () => Promise.resolve(),
    run: (args) => {
      calls.push(args);
      return Promise.resolve(replies.shift() ?? {});
    },
  });
  assert.deepEqual(
    calls.find(([action]) => action === "click"),
    ["click", "@e1"],
  );
  const files = ["a", "b", "c", "d"];
  const short = [report("short", "ru", 1), report("short", "en", pages)];
  const long = [report("long", "ru", empty), report("long", "en", pages)];
  recordPdfs(results, short, { files, recoveryRows: rows });
  recordPdfs(results, long, { files, recoveryRows: rows });
  assert.deepEqual(
    results.lines.map((line) => {
      const [, , shots, measured, verdict] = line.split("\t");
      assert.ok(measured);
      const { kind, locale, pages, recoveryRow } = JSON.parse(measured) as {
        kind: string;
        locale: string;
        pages: number;
        recoveryRow: boolean;
      };
      return [shots, kind, locale, pages, recoveryRow, verdict];
    }),
    [
      ["short-ru.pdf a b c d", "short", "ru", 1, false, "yes"],
      ["short-en.pdf a b c d", "short", "en", 2, true, "no"],
      ["long-ru.pdf a b c d", "long", "ru", 0, false, "no"],
      ["long-en.pdf a b c d", "long", "en", 2, false, "yes"],
    ],
  );
  for (const shots of [files.slice(1), [...files, "e"]]) {
    recordPdfs(results, short, { files: shots, recoveryRows: rows });
    assert.deepEqual(
      results.lines.slice(-2).map((line) => line.split("\t").at(-1)),
      ["no", "no"],
    );
  }
});
