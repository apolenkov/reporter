import { describe, expect, it } from "vitest";

import { createTranslatorFor } from "../../../../i18n/translate";
import type { ReportContentSummary } from "./report-content";
import { reportHasContent, submitSchemaIssueLabel, validationIssueLabel } from "./report-content";

function makeSummary(overrides: Partial<ReportContentSummary> = {}): ReportContentSummary {
  return {
    needsAttention: undefined,
    currentWeek: [],
    nextWeek: [],
    risks: [],
    decisions: [],
    priorities: [],
    ...overrides,
  };
}

describe("reportHasContent — content-detection contract", () => {
  it("returns false when every content field is empty", () => {
    expect(reportHasContent(makeSummary())).toBe(false);
  });

  it.each([
    ["needsAttention", { needsAttention: "SLA breach" }],
    ["currentWeek", { currentWeek: [{}] }],
    ["nextWeek", { nextWeek: [{}] }],
    ["risks", { risks: [{}] }],
    ["decisions", { decisions: [{}] }],
    ["priorities", { priorities: [{}] }],
    ["unbackedMark", { unbackedMark: "yellow" }],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ] as const)("returns true when only the %s field carries content", (_field, overrides) => {
    expect(reportHasContent(makeSummary({ ...overrides }))).toBe(true);
  });

  it("treats whitespace-only needsAttention as no attention", () => {
    expect(reportHasContent(makeSummary({ needsAttention: " ".repeat(3) }))).toBe(false);
  });

  it("treats an empty-string needsAttention as no attention", () => {
    expect(reportHasContent(makeSummary({ needsAttention: "" }))).toBe(false);
  });
});

describe("validation issue labels", () => {
  const t = createTranslatorFor("ru", "leadHeader");

  it("uses the dictionary fallback instead of an unmapped issue message", () => {
    const label = validationIssueLabel(
      { code: "STAGE_NOT_OWNED", message: "Stage must be owned by the author." },
      undefined,
      t,
    );
    expect(label).toBe("Проверьте заполнение раздела перед отправкой.");
    expect(label).not.toContain("owned");
  });

  it("labels Zod submit schema issues from the dictionary by code and message", () => {
    expect(
      submitSchemaIssueLabel(
        { code: "too_big", message: "String must contain at most 200 character(s)" },
        t,
      ),
    ).toBe("Слишком длинный текст.");
    expect(
      submitSchemaIssueLabel(
        {
          code: "custom",
          message: "Only unfinished current work may have a next-period commitment.",
        },
        t,
      ),
    ).toBe("Следующий шаг можно указать только для незавершённой текущей работы.");
    expect(
      submitSchemaIssueLabel({ code: "custom", message: "Some unknown schema sentence." }, t),
    ).toBe("Проверьте заполнение раздела перед отправкой.");
  });

  it("does not return a raw English traffic-light template", () => {
    expect(
      validationIssueLabel(
        { code: "MISSING_TRAFFIC_LIGHT", message: "Some unknown schema sentence." },
        undefined,
        t,
      ),
    ).toBe("Проверьте заполнение раздела перед отправкой.");
    expect(
      validationIssueLabel(
        {
          code: "MISSING_TRAFFIC_LIGHT",
          message: "Project Portal must have a traffic light status.",
        },
        "Portal",
        t,
      ),
    ).toBe("У продукта «Portal» не установлен статус.");
  });
});
