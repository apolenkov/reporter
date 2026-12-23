import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import postcss from "postcss";
import { describe, expect, it } from "vitest";

describe("app.css week tabs", () => {
  it("keeps the one-week layout off paper", () => {
    const css = readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8");
    const parents: string[] = [];
    postcss.parse(css).walkAtRules("container", (rule) => {
      if (rule.params !== "overview (width < 1087px)") return;
      parents.push(rule.parent?.toString().split("{")[0]?.trim() ?? "");
    });

    expect(parents).toEqual(["@media screen"]);
  });

  it("shows the week tabs only where the weeks no longer fit side by side", () => {
    const css = readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8").replaceAll(
      /\s+/gu,
      " ",
    );
    const [wide = "", narrow = ""] = css.split("@container overview (width < 1087px) { ");

    expect(wide).toContain(".overview-week-tabs { display: none;");
    expect(narrow.startsWith(".overview-week-tabs { display: flex;")).toBe(true);
  });
});
