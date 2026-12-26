// @vitest-environment node

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { readPackageStyleSource } from "../../../test-utils/package-style-source";

const theme = readPackageStyleSource();
const appCss = readFileSync(path.resolve(process.cwd(), "src/styles/app.css"), "utf8");

describe("one application header height and one page edge", () => {
  it("names the desktop header height and page edge", () => {
    expect(theme).toMatch(/--app-header-h: 3\.75rem/u);
    expect(theme).toMatch(/--app-gutter: 1.75rem/u);
  });

  it("lowers both values below the 48rem compact boundary", () => {
    const mediaStart = theme.indexOf("@media (width < 48rem)");
    expect(mediaStart).toBeGreaterThan(-1);

    // A bounded window keeps an unrelated assignment from passing the check.
    const mediaBlock = theme.slice(mediaStart, mediaStart + 300);
    expect(mediaBlock).toContain("--app-header-h: 3.375rem");
    expect(mediaBlock).toContain("--app-gutter: 0.75rem");
  });

  it("gives one height to the shared row so both appearances measure the same box", () => {
    expect(appCss).toMatch(/\.app-header-row\s*\{[^}]*min-height: var\(--app-header-h\);/u);
  });

  it("lays the hairline and the accent over the row edge instead of adding to it", () => {
    expect(appCss).toMatch(/\.app-header-quiet,\s*\.app-header-full\s*\{[^}]*position: relative;/u);
    expect(appCss).toMatch(/\.app-header-quiet::after\s*\{[^}]*height: 1px;/u);
    expect(appCss).toMatch(/\.app-header-quiet::after\s*\{[^}]*bottom: 0;/u);
  });

  it("shares one row edge and one wide-screen menu place between the appearances", () => {
    expect(appCss).toMatch(/\.app-header-row\s*\{[^}]*padding-inline: var\(--app-gutter\);/u);
    expect(appCss).toMatch(
      /\.app-header-row\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\) auto;/u,
    );

    const wideStart = appCss.indexOf("@media (width >= 80rem)");
    expect(wideStart).toBeGreaterThan(-1);
    expect(appCss.slice(wideStart, wideStart + 200)).toContain(
      "grid-template-columns: 9rem auto minmax(max-content, 1fr);",
    );
  });
});
