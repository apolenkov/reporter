// @vitest-environment node

import { describe, expect, it } from "vitest";

import { readPackageStyleSource } from "../../../../test-utils/package-style-source";
import { STAGE_COLOR_VARS, STAGE_ICONS, STAGE_ORDER, stageColorVar } from "./stage-presentation";

const css = readPackageStyleSource();

function tokenHex(name: string, theme: "light" | "dark"): string {
  const match = new RegExp(
    String.raw`--${name}:\s*light-dark\((#[0-9a-fA-F]{6}),\s*(#[0-9a-fA-F]{6})\)`,
  ).exec(css);
  const hex = match?.[theme === "light" ? 1 : 2];
  if (hex === undefined) throw new Error(`missing token --${name}`);
  return hex;
}

function channelLuminance(hex: string, offset: number): number {
  const value = Number.parseInt(hex.slice(offset, offset + 2), 16);
  const scaled = value / 255;
  return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  return (
    0.2126 * channelLuminance(hex, 1) +
    0.7152 * channelLuminance(hex, 3) +
    0.0722 * channelLuminance(hex, 5)
  );
}

function contrast(first: string, second: string): number {
  const lighter = Math.max(relativeLuminance(first), relativeLuminance(second));
  const darker = Math.min(relativeLuminance(first), relativeLuminance(second));
  return (lighter + 0.05) / (darker + 0.05);
}

describe("stage presentation dictionary", () => {
  it("covers seven stages with one icon and one colour each", () => {
    expect(STAGE_ORDER).toHaveLength(7);
    expect(new Set(Object.values(STAGE_ICONS)).size).toBe(7);
    expect(new Set(Object.values(STAGE_COLOR_VARS)).size).toBe(7);
    for (const name of STAGE_ORDER) {
      expect(Object.hasOwn(STAGE_ICONS, name)).toBe(true);
      expect(stageColorVar(name)).toBe(STAGE_COLOR_VARS[name]);
    }
  });

  it.each(["light", "dark"] as const)(
    "uses no error colour and keeps 3:1 contrast on the %s card surface",
    (theme) => {
      const destructive = tokenHex("color-destructive", theme).toLowerCase();
      const card = tokenHex("color-card", theme);
      for (const name of STAGE_ORDER) {
        const token = STAGE_COLOR_VARS[name]?.replace(/^var\(--/, "").replace(/\)$/, "") ?? "";
        const hex = tokenHex(token, theme);
        expect(hex.toLowerCase()).not.toBe(destructive);
        expect(contrast(hex, card)).toBeGreaterThanOrEqual(3);
      }
    },
  );

  it("falls back to muted foreground for an unknown stage", () => {
    expect(Object.hasOwn(STAGE_ICONS, "Unknown")).toBe(false);
    expect(stageColorVar("Unknown")).toBe("var(--color-muted-foreground)");
  });
});
