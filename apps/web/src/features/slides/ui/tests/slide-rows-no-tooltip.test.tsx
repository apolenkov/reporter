// @vitest-environment node

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

// Keyboard and touch users cannot open a Tooltip, so slide rows show their whole
// text inline and no product file of the feature imports one.
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    // Product files only: a test names what it forbids.
    return /(?<!\.test)\.(?:ts|tsx)$/u.test(entry) ? [path] : [];
  });
}

const ROOT = resolve(process.cwd(), "src/features/slides");
const SOURCES = sourceFiles(ROOT);

describe("Slides rows carry no Tooltip", () => {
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
