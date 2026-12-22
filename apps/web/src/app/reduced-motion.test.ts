import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const APP_CSS_PATH = resolve(import.meta.dirname, "../styles/app.css");
const appCss = readFileSync(APP_CSS_PATH, "utf8");

describe("risk-summary motion preference", () => {
  it("keeps the risk signal static when reduced motion is requested", () => {
    expect(appCss).toContain(".risk-pulse {");
    expect(appCss).toContain("animation: risk-pulse 1.6s ease-in-out infinite;");
    expect(appCss).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*{\s*\.risk-pulse\s*{\s*animation: none;/,
    );
  });
});
