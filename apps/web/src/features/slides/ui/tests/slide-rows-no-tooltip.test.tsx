// @vitest-environment node

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

// Finding 08·a11y-10: a truncated slide row hid its full text in a Tooltip,
// which keyboard and touch users cannot open. The slides rows show the whole
// text inline instead, so the feature must never import a Tooltip again.
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(?:ts|tsx)$/u.test(entry) ? [path] : [];
  });
}

const ROOT = resolve(process.cwd(), "src/features/slides");
const SOURCES = sourceFiles(ROOT);

describe("Slides rows carry no Tooltip (finding 08·a11y-10)", () => {
  it("scans the whole slides feature", () => {
    expect(SOURCES.length).toBeGreaterThan(20);
  });

  it("no slides file imports or renders a Tooltip", () => {
    const offenders = SOURCES.filter((path) => {
      const text = readFileSync(path, "utf8");
      return /\bTooltip\b/u.test(text);
    }).map((path) => path.slice(ROOT.length + 1));
    expect(offenders).toEqual([]);
  });
});
