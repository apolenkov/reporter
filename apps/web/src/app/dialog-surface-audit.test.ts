// @vitest-environment node

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

// Dialogs use the shared surfaces: no product file under src/ reaches for a raw
// Radix dialog or paints its own full-screen backdrop, and item surfaces go
// through the shared Sheet via the sanctioned wrapper.
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    // Product files only: a test names what it forbids.
    return /(?<!\.test)\.(?:ts|tsx)$/u.test(entry) ? [path] : [];
  });
}

const ROOT = resolve(process.cwd(), "src");
const SOURCES = sourceFiles(ROOT);

function offenders(match: string): string[] {
  return SOURCES.filter((path) => readFileSync(path, "utf8").includes(match)).map((path) =>
    path.slice(ROOT.length + 1),
  );
}

describe("Dialog surface audit", () => {
  it("scans a meaningful slice of the app sources", () => {
    expect(SOURCES.length).toBeGreaterThan(200);
  });

  it("no file imports a Radix dialog directly", () => {
    expect(offenders("@radix-ui/react-dialog")).toEqual([]);
  });

  it("no file paints its own full-screen overlay", () => {
    expect(offenders("fixed inset-0")).toEqual([]);
  });

  it("the overview item surface is the shared Dialog wrapped once", () => {
    const surface = readFileSync(
      resolve(
        ROOT,
        "features/report-pages/ui/lead/shell/overview-input-provider/overview-item-dialog-surface.tsx",
      ),
      "utf8",
    );
    expect(surface).toContain("@weeklyreport/ui/components/ui/dialog");
    expect(surface).toContain("<DialogContent");
  });
});
