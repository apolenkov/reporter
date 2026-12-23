import { readFileSync } from "node:fs";

import postcss from "postcss";
import { describe, expect, it } from "vitest";

import { APP_CSS, PRINT_CSS } from "./design-css.test-support";

function printCss(): string {
  const blocks: string[] = [];
  for (const file of [APP_CSS, PRINT_CSS]) {
    const root = postcss.parse(readFileSync(file, "utf8"));
    root.walkAtRules("media", (media) => {
      if (media.params === "print") blocks.push(media.toString());
    });
  }
  return blocks.join("\n");
}

describe("browser print sheet", () => {
  it("is part of the application stylesheet", () => {
    const imports: string[] = [];
    postcss.parse(readFileSync(APP_CSS, "utf8")).walkAtRules("import", ({ params }) => {
      imports.push(params);
    });

    expect(imports).toContain('"./print.css"');
  });

  it("scopes app print rules away from the standalone print document", () => {
    const css = printCss();

    expect(css).toContain("body:not(:has([data-print-state]))");
    expect(css).toContain("background: transparent");
    expect(css).not.toContain("print-color-adjust: exact");
    expect(css).not.toContain("!important");
  });

  it("hides menus, toolbars, buttons, layers and page chrome", () => {
    const css = printCss();

    expect(css).toContain('[data-testid="nav-bar"]');
    expect(css).toContain('[data-testid="report-toolbar"]');
    expect(css).toContain('[data-print-hide="true"]');
    expect(css).toContain('[role="dialog"]');
    expect(css).toContain("[data-sonner-toaster]");
    // The development feedback button lives in this element's shadow root.
    expect(css).toContain("agentation-toolbar");
    expect(css).toContain(':not([data-print-content="true"])');
  });

  it("expands accordion content and hides empty sections", () => {
    const css = printCss();

    expect(css).toContain('[data-print-expand="true"]');
    expect(css).toContain("grid-template-rows: 1fr");
    expect(css).toContain('[data-print-empty="true"]');
    expect(css).toContain("details::details-content");
  });

  it("keeps cards and table rows from breaking across pages", () => {
    const css = printCss();

    expect(css).toContain("break-inside: avoid");
    expect(css).toContain("thead");
    expect(css).toContain("table-header-group");
    expect(css).toContain("tr");
  });
});
