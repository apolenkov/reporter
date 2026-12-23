// @vitest-environment node

import { readFileSync } from "node:fs";
import path from "node:path";

import postcss from "postcss";
import { describe, expect, it } from "vitest";

const themePath = [
  path.resolve(process.cwd(), "../../packages/ui/src/styles/theme.css"),
  path.resolve(process.cwd(), "packages/ui/src/styles/theme.css"),
].find((candidate) => {
  try {
    readFileSync(candidate, "utf8");
    return true;
  } catch {
    return false;
  }
});

if (!themePath) throw new Error("Could not locate packages/ui/src/styles/theme.css");

const root = postcss.parse(readFileSync(themePath, "utf8"));

function declarationsFor(selector: string): ReadonlyMap<string, string> {
  const declarations = new Map<string, string>();
  root.each((node) => {
    if (node.type !== "rule" || node.selector !== selector) return;
    node.walkDecls(({ prop, value }) => {
      declarations.set(prop, value);
    });
  });
  return declarations;
}

describe("theme color scheme and print rules", () => {
  it("declares the system color scheme on :root and narrows it only for explicit attributes", () => {
    expect(declarationsFor(":root").get("color-scheme")).toBe("light dark");
    expect(declarationsFor(':root[data-theme="light"]').get("color-scheme")).toBe("light");
    expect(declarationsFor(':root[data-theme="dark"]').get("color-scheme")).toBe("dark");
  });

  it("forces a light color scheme in print even when the html element is marked dark", () => {
    const printRules: { selector: string; value: string }[] = [];
    root.walkAtRules("media", (media) => {
      if (media.params !== "print") return;
      media.walkRules((rule) => {
        rule.walkDecls("color-scheme", ({ value }) => {
          printRules.push({ selector: rule.selector, value });
        });
      });
    });
    expect(
      printRules.some(
        (rule) => rule.selector.includes(':root[data-theme="dark"]') && rule.value === "light",
      ),
    ).toBe(true);
    expect(
      printRules.some((rule) => rule.selector.includes(":root") && rule.value === "light"),
    ).toBe(true);
  });

  it("keeps the print route light on screen whatever the chosen theme is", () => {
    expect(declarationsFor(":root:has([data-print-state])").get("color-scheme")).toBe("light");
  });
});
