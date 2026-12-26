// @vitest-environment node

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { readPackageStyleSource } from "../test-utils/package-style-source";

const theme = readPackageStyleSource();
const appCss = readFileSync(path.resolve(process.cwd(), "src/styles/app.css"), "utf8");

function cssBlockAt(source: string, marker: string): string {
  const start = source.indexOf(marker);
  if (start === -1) return "";
  return source.slice(start, source.indexOf("}", start) + 1);
}

describe("one page indent puts every heading at the same top", () => {
  it("names the page indent and the heading gap beside the header tokens", () => {
    const headerStart = theme.indexOf("--app-header-h");
    expect(headerStart).toBeGreaterThan(-1);

    // A bounded window keeps an unrelated assignment from passing the check.
    const tokenBlock = theme.slice(headerStart, headerStart + 500);
    expect(tokenBlock).toContain("--app-page-indent: 1.5rem;");
    expect(tokenBlock).toContain("--app-heading-gap: 1.5rem;");
  });

  it("gives every page frame the one edge gutter and the one indent", () => {
    const frame = cssBlockAt(appCss, ".app-page-frame {");
    expect(frame).toContain("padding-inline: var(--app-gutter);");
    expect(frame).toMatch(/padding-block: var\(--app-page-indent\);/u);
  });

  it("keeps the heading in one 2rem line box hung at its row's top edge", () => {
    const heading = cssBlockAt(appCss, ".app-page-heading {");
    expect(heading).toContain("font-size: var(--text-2xl);");
    expect(heading).toContain("line-height: 2rem;");
    expect(heading).toContain("align-self: flex-start;");
  });

  it("hangs the first block of the page one variable below the heading", () => {
    expect(cssBlockAt(appCss, ".app-page-stack {")).toContain("gap: var(--app-heading-gap);");
  });

  it("takes the scrollport's focus-ring inset back so the frame's indent alone lifts the heading", () => {
    const scrollport = cssBlockAt(appCss, ".lead-completion-scrollport {");
    expect(scrollport).toContain("padding: 0.25rem;");
    expect(scrollport).toContain("margin-block-start: -0.25rem;");
  });

  it("grows the indent with a large reader font and keeps it below 48rem", () => {
    // Both tokens are rem, like --app-header-h, so header and page grow together.
    expect(theme).toMatch(/--app-page-indent: 1\.5rem;/u);
    const compactStart = theme.indexOf("@media (width < 48rem)");
    expect(compactStart).toBeGreaterThan(-1);

    // No compact override: the same 24px sits under both the 60px and the 54px row.
    const compactBlock = theme.slice(compactStart, compactStart + 300);
    expect(compactBlock).not.toContain("--app-page-indent");
    expect(compactBlock).not.toContain("--app-heading-gap");
  });
});
