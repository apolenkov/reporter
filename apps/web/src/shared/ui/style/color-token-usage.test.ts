import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { sources, UI_SRC, WEB_SRC } from "./design-css.test-support";

const REPO_ROOT = path.resolve(WEB_SRC, "../../..");

// Literal colors are allowed only in files that own an always-the-same palette.
const OWNED_COLOR_FILES: readonly { readonly owner: string; readonly reason: string }[] = [
  {
    owner: "packages/ui/src/styles/theme.css",
    reason: "the token palette authors light and dark colors with light-dark()",
  },
  {
    owner: "apps/web/src/styles/print.css",
    reason: "browser printing always uses black ink on white paper",
  },
  {
    owner: "apps/web/src/app/print/",
    reason: "print and PDF output owns an always-light palette",
  },
];

const RAW_COLOR_PATTERNS: readonly { readonly label: string; readonly pattern: RegExp }[] = [
  { label: "hex color", pattern: /#[\da-f]{3,8}\b/iu },
  { label: "rgb() color", pattern: /\brgba?\(/iu },
  { label: "Tailwind red or amber utility", pattern: /\b(?:red|amber)-\d+\b/u },
  {
    label: "Tailwind white or black utility",
    pattern:
      /\b(?:text|bg|border|ring|fill|stroke|from|via|to|shadow|outline|decoration)-(?:white|black)(?:\/\d+)?\b/u,
  },
];

function relativePath(file: string): string {
  return path.relative(REPO_ROOT, file).split(path.sep).join("/");
}

function ownedBy(file: string): boolean {
  const relative = relativePath(file);
  return OWNED_COLOR_FILES.some(({ owner }) =>
    owner.endsWith("/") ? relative.startsWith(owner) : relative === owner,
  );
}

describe("color token usage", () => {
  it("keeps raw colors out of components and styles except the named palette owners", () => {
    const failures = [...sources(WEB_SRC), ...sources(UI_SRC)]
      .filter((file) => !ownedBy(file))
      .flatMap((file) => {
        const content = readFileSync(file, "utf8");
        return RAW_COLOR_PATTERNS.filter(({ pattern }) => pattern.test(content)).map(
          ({ label }) => `${relativePath(file)}: ${label}`,
        );
      });
    expect(failures).toEqual([]);
  });

  it("names a reason for every owned palette exception", () => {
    for (const { reason } of OWNED_COLOR_FILES) {
      expect(reason.trim().length).toBeGreaterThan(0);
    }
  });

  it("keeps the always-dark sign-in hero identical in both themes", () => {
    const pulse = readFileSync(path.join(REPO_ROOT, "apps/web/src/styles/pulse.css"), "utf8");
    expect(pulse).not.toContain("light-dark(");
    expect(pulse).not.toContain("data-theme");
    const themed = [...pulse.matchAll(/var\((--color-[\w-]+)\)/gu)]
      .map(([, name]) => name)
      .filter((name) => name?.startsWith("--color-landing-") !== true);
    expect(new Set(themed)).toEqual(new Set(["--color-tooltip"]));
  });
});
