// openspec: returned-section-email
import { describe, expect, it } from "vitest";

import { type EmailRenderInput, type RenderedEmail, renderEmail } from "./render-template";

const render = (input: EmailRenderInput, locale: "en" | "ru"): Promise<RenderedEmail> =>
  renderEmail(input, { locale, timeZone: "Europe/Moscow" });

const organization = {
  shortName: "Demo",
  fullName: "Example Software Department",
};

describe('renderEmail — kind="returnedSection"', () => {
  const returnedProps = {
    leadName: "Lead Alpha",
    reviewerName: "Head Beta",
    reportPeriod: "2026-04-13 → 2026-04-19",
    reason: "Add <owner> & note\nSecond line",
    sectionUrl: "https://example.test/lead/report/r-1",
    organization,
  };

  it("renders period, reviewer, full escaped reason and the report button", async () => {
    const out = await render({ kind: "returnedSection", props: returnedProps }, "ru");

    expect(out.subject).toBe("[Demo] Раздел отчёта за 13–19 апреля 2026 вернули на доработку");
    expect(out.html).toContain("Раздел отчёта за 13–19 апреля 2026 вернули на доработку");
    expect(out.html).toContain("Кто вернул: Head Beta.");
    expect(out.html).toContain("Открыть отчёт</a>");
    expect(out.html).toContain('href="https://example.test/lead/report/r-1"');
    expect(out.html).toContain("Add &lt;owner&gt; &amp; note\nSecond line");
    expect(out.html).not.toContain("<owner>");
    expect(out.text).toContain("Причина возврата: Add <owner> & note\nSecond line");
    expect(out.text).toContain("Открыть отчёт: https://example.test/lead/report/r-1");
    expect(out.html).toContain("prefers-color-scheme: dark");
    expect(out.html).toContain("background-color:#006241");
    expect(out.html).toContain('name="viewport"');
  });

  it("escapes markup in every field and keeps it readable in the plain text", async () => {
    const markup = (field: string) => `<b>${field}</b> & co`;
    const escaped = (field: string) => `&lt;b&gt;${field}&lt;/b&gt; &amp; co`;
    const fields = ["leadName", "reviewerName", "reportPeriod", "reason", "shortName", "fullName"];
    const out = await render(
      {
        kind: "returnedSection",
        props: {
          ...returnedProps,
          leadName: markup("leadName"),
          reviewerName: markup("reviewerName"),
          reportPeriod: markup("reportPeriod"),
          reason: markup("reason"),
          organization: { shortName: markup("shortName"), fullName: markup("fullName") },
        },
      },
      "ru",
    );

    expect(out.html).not.toContain("<b>");
    expect(out.html).not.toContain(" & co");
    for (const field of fields) {
      expect(out.html).toContain(escaped(field));
      expect(out.text).toContain(markup(field));
    }
  });

  it("renders the English letter with the same fields", async () => {
    const out = await render({ kind: "returnedSection", props: returnedProps }, "en");

    expect(out.subject).toMatch(
      /^\[Demo\] April 13\s*–\s*19, 2026 report section returned for changes$/u,
    );
    expect(out.html).toContain('<html lang="en">');
    expect(out.html).toContain("Returned by: Head Beta.");
    expect(out.html).toContain("Open report</a>");
    expect(out.text).toContain("Reason for return: Add <owner> & note");
    expect(out.text).toContain("Open report: https://example.test/lead/report/r-1");
  });
});
