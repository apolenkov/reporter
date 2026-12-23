import { describe, expect, it } from "vitest";

import { lightDarkValues, token, tokens } from "./design-css.test-support";

type Rgba = readonly [red: number, green: number, blue: number, alpha: number];
type Theme = "light" | "dark";

interface Pair {
  readonly fg: string;
  readonly bg: string;
  /** Opaque surface under a translucent background token. */
  readonly over?: string;
}

const THEMES: readonly Theme[] = ["light", "dark"];
const TEXT_MINIMUM = 4.5;
const UI_MINIMUM = 3;
const ALWAYS_DARK_TOKENS: ReadonlyMap<string, string> = new Map([
  // Text on deep brand surfaces (landing gradient, tooltip) that stay dark in both themes.
  ["--color-on-dark", "#f2f0eb"],
  // The sign-in hero looks the same in both themes.
  ["--color-landing-deep", "#0c2620"],
  ["--color-landing-shade", "#143b30"],
  ["--color-landing-mid", "#006241"],
  ["--color-landing-tip", "#00754a"],
  ["--color-landing-text", "#fff"],
]);
const RAW_COLOR = /#[\da-f]{3,8}|rgba?\(/iu;

const TEXT_SURFACES = [
  "background",
  "card",
  "popover",
  "surface-muted",
  "surface-hover",
  "surface-empty",
  "muted",
  "accent",
  "secondary",
  "success",
  "status-blocked-bg",
  "status-at-risk-bg",
  "priority-row-bg",
  "status-in-progress-bg",
  "period-scheduled-bg",
  "period-published-bg",
  "period-archived-bg",
] as const;

const ICON_TOKENS = [
  "decisions-accent",
  "success-foreground",
  "status-in-progress-fg",
  "chip-on-track-text",
  "status-at-risk-fg",
  "destructive",
] as const;

const ICON_SURFACES = ["card", "background", "popover", "surface-empty"] as const;

const STATUS_DOT_TOKENS = [
  "destructive",
  "status-dot-at-risk",
  "primary",
  "muted-foreground",
] as const;

const STATUS_DOT_SURFACES = [
  "card",
  "background",
  "muted",
  "popover",
  "status-at-risk-bg",
] as const;

const STAGE_TOKENS = [
  "planning",
  "analysis",
  "design",
  "development",
  "testing",
  "devops",
  "support",
].map((stage) => `--color-stage-${stage}`);

const AUTHOR_TOKENS = Array.from({ length: 6 }, (_, index) => `--slide-author-${String(index)}`);

function parseColor(name: string, raw: string): Rgba {
  const hex = /^#([\da-f]{3}|[\da-f]{6})$/iu.exec(raw)?.[1];
  if (hex !== undefined) {
    const full = hex.length === 3 ? hex.replaceAll(/./gu, "$&$&") : hex;
    const channel = (offset: number): number => Number.parseInt(full.slice(offset, offset + 2), 16);
    return [channel(0), channel(2), channel(4), 1];
  }
  const match = /^rgb\((\d+)\s+(\d+)\s+(\d+)(?:\s*\/\s*([\d.]+)%)?\)$/iu.exec(raw.trim());
  if (match === null) throw new Error(`Unsupported color ${name}: ${raw}`);
  const [, red = "0", green = "0", blue = "0", alpha] = match;
  return [Number(red), Number(green), Number(blue), alpha === undefined ? 1 : Number(alpha) / 100];
}

function themeColor(name: string, theme: Theme): Rgba {
  const value = token(name);
  const halves = lightDarkValues(value);
  if (halves === undefined) return parseColor(name, value);
  return parseColor(name, theme === "light" ? halves[0] : halves[1]);
}

function composite(top: Rgba, bottom: Rgba): Rgba {
  const alpha = top[3];
  return [
    top[0] * alpha + bottom[0] * (1 - alpha),
    top[1] * alpha + bottom[1] * (1 - alpha),
    top[2] * alpha + bottom[2] * (1 - alpha),
    1,
  ];
}

function resolve(name: string, theme: Theme, overName?: string): Rgba {
  const color = themeColor(name, theme);
  if (color[3] === 1) return color;
  const backdrop = themeColor(overName ?? "--color-background", theme);
  return composite(color, backdrop);
}

function luminance(color: Rgba): number {
  const linear = (channel: number): number => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(color[0]) + 0.7152 * linear(color[1]) + 0.0722 * linear(color[2]);
}

function contrast(fgName: string, bgName: string, theme: Theme, overName?: string): number {
  const background = resolve(bgName, theme, overName);
  const foregroundColor = themeColor(fgName, theme);
  const foreground =
    foregroundColor[3] === 1 ? foregroundColor : composite(foregroundColor, background);
  const [first, second] = [luminance(foreground), luminance(background)];
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

function lightDarkEnd(value: string, start: number): number {
  let index = start + "light-dark(".length;
  let depth = 1;
  while (index < value.length && depth > 0) {
    if (value.startsWith("(", index)) depth += 1;
    if (value.startsWith(")", index)) depth -= 1;
    index += 1;
  }
  return index;
}

function stripLightDark(value: string): string {
  let remaining = "";
  let index = 0;
  while (index < value.length) {
    if (value.startsWith("light-dark(", index)) {
      index = lightDarkEnd(value, index);
      remaining += " ";
    } else {
      remaining += value.at(index) ?? "";
      index += 1;
    }
  }
  return remaining;
}

function textPairs(): readonly Pair[] {
  const color = (name: string): string => `--color-${name}`;
  const surfacePairs = TEXT_SURFACES.flatMap((surface): Pair[] => [
    { fg: color("foreground"), bg: color(surface) },
    { fg: color("muted-foreground"), bg: color(surface) },
    { fg: color("primary"), bg: color(surface) },
  ]);
  const chipPairs = ["on-track", "at-risk", "blocked"].map((tone): Pair => ({
    fg: color(`chip-${tone}-text`),
    bg: color(`chip-${tone}-bg`),
  }));
  const periodPairs = ["scheduled", "published", "archived"].map((state): Pair => ({
    fg: color(`period-${state}-fg`),
    bg: color(`period-${state}-bg`),
  }));
  const destructiveSurfaces = ["card", "background", "popover", "muted", "status-blocked-bg"];
  const emphasisSurfaces = ["card", "background", "popover"];
  const chipBackgrounds = [
    "chip-on-track-bg",
    "chip-at-risk-bg",
    "chip-blocked-bg",
    "status-at-risk-bg",
    "status-in-progress-bg",
  ];
  return [
    ...surfacePairs,
    { fg: color("card-foreground"), bg: color("card") },
    { fg: color("popover-foreground"), bg: color("popover") },
    { fg: color("accent-foreground"), bg: color("accent") },
    { fg: color("secondary-foreground"), bg: color("secondary") },
    { fg: color("primary-foreground"), bg: color("primary") },
    { fg: color("primary-foreground"), bg: color("brand-accent") },
    { fg: color("primary-foreground"), bg: color("toggle-active") },
    { fg: color("destructive-foreground"), bg: color("destructive") },
    { fg: color("tooltip-foreground"), bg: color("tooltip") },
    { fg: color("on-dark"), bg: color("tooltip") },
    { fg: color("brand-accent"), bg: color("background") },
    { fg: color("brand-accent"), bg: color("card") },
    { fg: color("brand-accent"), bg: color("success") },
    { fg: color("success-foreground"), bg: color("success") },
    { fg: color("success-foreground"), bg: color("card") },
    ...destructiveSurfaces.map((surface): Pair => ({
      fg: color("destructive"),
      bg: color(surface),
    })),
    {
      fg: color("destructive"),
      bg: color("destructive-surface-subtle"),
      over: color("card"),
    },
    ...emphasisSurfaces.flatMap((surface): Pair[] => [
      { fg: color("destructive-emphasis"), bg: color(surface) },
      { fg: color("destructive-emphasis-hover"), bg: color(surface) },
    ]),
    ...chipPairs,
    { fg: color("status-at-risk-fg"), bg: color("status-at-risk-bg") },
    { fg: color("status-in-progress-fg"), bg: color("status-in-progress-bg") },
    ...periodPairs,
    { fg: color("foreground"), bg: color("brand-gold") },
    ...AUTHOR_TOKENS.map((bg): Pair => ({ fg: color("foreground"), bg })),
    ...chipBackgrounds.map((surface): Pair => ({ fg: color("foreground"), bg: color(surface) })),
  ];
}

function uiPairs(): readonly Pair[] {
  const color = (name: string): string => `--color-${name}`;
  return [
    ...TEXT_SURFACES.flatMap((surface): Pair[] => [
      { fg: color("ring"), bg: color(surface) },
      { fg: color("input"), bg: color(surface) },
    ]),
    { fg: color("brand-accent"), bg: color("card") },
    ...ICON_TOKENS.flatMap((icon): Pair[] =>
      ICON_SURFACES.map((surface) => ({ fg: color(icon), bg: color(surface) })),
    ),
    ...STAGE_TOKENS.flatMap((stage): Pair[] =>
      ICON_SURFACES.map((surface) => ({ fg: stage, bg: color(surface) })),
    ),
    ...STATUS_DOT_TOKENS.flatMap((dot): Pair[] =>
      STATUS_DOT_SURFACES.map((surface) => ({ fg: color(dot), bg: color(surface) })),
    ),
  ];
}

function failuresFor(pairs: readonly Pair[], theme: Theme, minimum: number): readonly string[] {
  return pairs.flatMap((pair) => {
    const ratio = contrast(pair.fg, pair.bg, theme, pair.over);
    return ratio < minimum
      ? [`${pair.fg} on ${pair.bg}: ${ratio.toFixed(2)} is below ${String(minimum)}`]
      : [];
  });
}

describe.each(THEMES)("%s theme contrast contract", (theme) => {
  it("keeps real text-on-surface pairs at 4.5:1 or higher", () => {
    expect(failuresFor(textPairs(), theme, TEXT_MINIMUM)).toEqual([]);
  });

  it("keeps field boundaries, focus ring, icons and stage colors at 3:1 or higher", () => {
    expect(failuresFor(uiPairs(), theme, UI_MINIMUM)).toEqual([]);
  });
});

describe("theme token pairs", () => {
  it("gives every color token two different values except the documented always-dark tokens", () => {
    const failures = [...tokens]
      .filter(([name]) => name.startsWith("--color-"))
      .flatMap(([name, value]) => {
        const fixed = ALWAYS_DARK_TOKENS.get(name);
        if (fixed !== undefined) return value === fixed ? [] : [`${name} must stay ${fixed}`];
        const halves = lightDarkValues(value);
        if (halves === undefined) return [`${name} must declare light-dark(light, dark)`];
        if (halves[0] === halves[1]) return [`${name} must have two different values`];
        return [];
      });
    expect(failures).toEqual([]);
  });

  it("gives slide author colors two values", () => {
    for (const name of AUTHOR_TOKENS) {
      expect(lightDarkValues(token(name)), `${name} needs light and dark values`).toBeDefined();
    }
  });

  it("wraps every literal color in gradients and shadows with light-dark()", () => {
    const failures = [...tokens]
      .filter(([name]) => !ALWAYS_DARK_TOKENS.has(name))
      .flatMap(([name, value]) => {
        const remaining = stripLightDark(value);
        return RAW_COLOR.test(remaining) ? [`${name}: ${remaining.trim()}`] : [];
      });
    expect(failures).toEqual([]);
  });

  it("keeps dark surfaces green-tinted and rising from background to card to popover", () => {
    const background = themeColor("--color-background", "dark");
    const card = themeColor("--color-card", "dark");
    const popover = themeColor("--color-popover", "dark");
    expect(luminance(background)).toBeGreaterThan(0);
    expect(luminance(background)).toBeLessThan(luminance(card));
    expect(luminance(card)).toBeLessThan(luminance(popover));
    for (const color of [background, card, popover]) {
      expect(color[1]).toBeGreaterThan(color[0]);
      expect(color[1]).toBeGreaterThan(color[2]);
    }
  });
});
