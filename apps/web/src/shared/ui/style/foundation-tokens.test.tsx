import { readFileSync } from "node:fs";
import path from "node:path";

import { render } from "@testing-library/react";
import { Dialog, DialogContent, DialogTitle } from "@weeklyreport/ui/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@weeklyreport/ui/components/ui/dropdown-menu";
import { Popover, PopoverAnchor, PopoverContent } from "@weeklyreport/ui/components/ui/popover";
import { Sheet, SheetContent, SheetTitle } from "@weeklyreport/ui/components/ui/sheet/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@weeklyreport/ui/components/ui/sheet/tooltip";
import postcss from "postcss";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";

import { FormDialog } from "../dialogs/form-dialog";
import {
  APP_CSS,
  compileApp,
  lightValue,
  sources,
  token,
  tokens,
  UI_SRC,
  WEB_SRC,
} from "./design-css.test-support";

type Rgb = readonly [number, number, number];

// Translucent tokens are composited over the surface they are painted on.
function paint(name: string, surface: Rgb): Rgb {
  const value = lightValue(token(name));
  const hex = /^#([\da-f]{3}|[\da-f]{6})$/iu.exec(value)?.[1];
  if (hex) {
    const full = hex.length === 3 ? hex.replaceAll(/./gu, "$&$&") : hex;
    const channel = (at: number): number => Number.parseInt(full.slice(at, at + 2), 16);
    return [channel(0), channel(2), channel(4)];
  }
  const parts = /^rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)%\)$/u.exec(value)?.slice(1).map(Number);
  if (!parts) throw new Error(`Unsupported color ${name}: ${value}`);
  const [red = 0, green = 0, blue = 0, percent = 0] = parts;
  const over = (top: number, under: number): number =>
    (top * percent + under * (100 - percent)) / 100;
  return [over(red, surface[0]), over(green, surface[1]), over(blue, surface[2])];
}

function luminance(color: Rgb): number {
  const linear = (channel: number): number => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(color[0]) + 0.7152 * linear(color[1]) + 0.0722 * linear(color[2]);
}

function contrast(name: string, surfaceName: string): number {
  const surface = paint(surfaceName, [255, 255, 255]);
  const [first, second] = [luminance(paint(name, surface)), luminance(surface)];
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

const SURFACES = [
  "background",
  "card",
  "popover",
  "surface-muted",
  "surface-hover",
  "surface-empty",
  "muted",
  "accent",
  "success",
  "status-blocked-bg",
  "status-at-risk-bg",
];

describe("control contrast tokens", () => {
  it.each(SURFACES)("keeps the focus ring and field boundary at 3:1 on %s", (surface) => {
    expect(contrast("--color-ring", `--color-${surface}`)).toBeGreaterThanOrEqual(3);
    expect(contrast("--color-input", `--color-${surface}`)).toBeGreaterThanOrEqual(3);
  });

  it("keeps both switch states at 3:1 on a card", () => {
    expect(contrast("--color-brand-accent", "--color-card")).toBeGreaterThanOrEqual(3);
    expect(contrast("--color-input", "--color-card")).toBeGreaterThanOrEqual(3);
  });

  it("draws an error field's focus halo and the tooltip in opaque colors", () => {
    expect(token("--shadow-focus-destructive")).toBe("0 0 0 3px var(--color-destructive)");
    expect(lightValue(token("--color-tooltip"))).toMatch(/^#[\da-f]{6}$/u);
  });
});

describe("ordered scales", () => {
  it("increases corner radii from xs to 2xl", () => {
    const radii = ["xs", "sm", "md", "lg", "xl", "2xl"].map((step) =>
      Number.parseFloat(token(`--radius-${step}`)),
    );
    expect(radii).toEqual([...new Set(radii)].toSorted((left, right) => left - right));
  });

  it("stacks menus and tooltips above dialogs and page popovers below them", () => {
    const layers = ["sticky", "popover", "dialog", "menu", "tooltip", "toast"].map((name) =>
      Number(token(`--layer-${name}`)),
    );
    expect(layers).toEqual([...new Set(layers)].toSorted((left, right) => left - right));
    expect(Number(token("--layer-overlay"))).toBeLessThan(Number(token("--layer-dialog")));
  });
});

describe("stylesheet contracts", () => {
  it("references only defined design tokens", async () => {
    const defined = new Set(tokens.keys());
    postcss.parse(await compileApp([])).walkDecls(/^--/u, ({ prop }) => {
      defined.add(prop);
    });
    const missing = [...sources(WEB_SRC), ...sources(UI_SRC)].flatMap((file) =>
      [
        ...readFileSync(file, "utf8").matchAll(
          /\((--(?:animate|color|layer|opacity|radius|shadow)-[\w-]+)/gu,
        ),
      ]
        .map((match) => match[1] ?? "")
        .filter((name) => !defined.has(name))
        .map((name) => `${path.relative(WEB_SRC, file)}: ${name}`),
    );
    expect(missing).toEqual([]);
  });

  it("applies the field boundary, default border and focus outline from the base layer", async () => {
    const css = await compileApp(["border-input"]);
    const declarations = new Map<string, string>();
    postcss.parse(css).walkAtRules("layer", (layer) => {
      if (layer.params !== "base") return;
      layer.walkRules((rule) => {
        rule.walkDecls(({ prop, value }) => {
          declarations.set(`${rule.selector.replaceAll(/\s+/gu, " ")} ${prop}`, value);
        });
      });
    });

    expect(declarations.get("input, textarea, select --color-border")).toBe("var(--color-input)");
    expect(declarations.get("input, textarea, select --color-border-strong")).toBe(
      "var(--color-input)",
    );
    expect(declarations.get(":focus-visible outline")).toBe("2px solid var(--color-ring)");
    expect(declarations.get(":focus-visible outline-offset")).toBe("2px");
    expect(
      declarations.get("*, ::before, ::after, ::backdrop, ::file-selector-button border-color"),
    ).toBe("var(--color-border)");
    expect(css).toContain(".border-input");
  });

  it("restores a focus outline outside the layers when colors are forced", () => {
    const rules: string[] = [];
    postcss.parse(readFileSync(APP_CSS, "utf8")).each((node) => {
      if (node.type === "atrule" && node.params === "(forced-colors: active)") {
        rules.push(node.toString());
      }
    });
    expect(rules).toHaveLength(1);
    expect(rules[0]).toMatch(/:focus-visible[^{]*\{\s*outline: 2px solid Highlight;/u);
  });
});

const LAYERS: readonly (readonly [slot: string, animation: string, ui: ReactNode])[] = [
  [
    "dialog-content",
    "animate-layer-in",
    <FormDialog key="form" title="Editor" footer={null} onRequestClose={() => undefined}>
      Fields
    </FormDialog>,
  ],
  [
    "dialog-content",
    "animate-layer-in",
    <Dialog open key="dialog">
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>Dialog</DialogTitle>
      </DialogContent>
    </Dialog>,
  ],
  [
    "dialog-overlay",
    "animate-overlay-in",
    <Dialog open key="overlay">
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>Dialog</DialogTitle>
      </DialogContent>
    </Dialog>,
  ],
  [
    "sheet-content",
    "animate-sheet-in",
    <Sheet open key="sheet">
      <SheetContent aria-describedby={undefined}>
        <SheetTitle>Sheet</SheetTitle>
      </SheetContent>
    </Sheet>,
  ],
  [
    "dropdown-menu-content",
    "animate-layer-in",
    <DropdownMenu open key="menu">
      <DropdownMenuTrigger>Open</DropdownMenuTrigger>
      <DropdownMenuContent>Menu</DropdownMenuContent>
    </DropdownMenu>,
  ],
  [
    "popover-content",
    "animate-layer-in",
    <Popover open key="popover">
      <PopoverAnchor />
      <PopoverContent>Popover</PopoverContent>
    </Popover>,
  ],
  [
    "tooltip-content",
    "animate-layer-in",
    <TooltipProvider key="tooltip">
      <Tooltip open>
        <TooltipTrigger>Trigger</TooltipTrigger>
        <TooltipContent>Tooltip</TooltipContent>
      </Tooltip>
    </TooltipProvider>,
  ],
];

describe("layer entrance", () => {
  it.each(LAYERS)("%s enters with %s", async (slot, animation, ui) => {
    render(ui);
    const layer = [...document.querySelectorAll<HTMLElement>("[data-slot]")].find(
      (element) => element.dataset.slot === slot,
    );
    expect(layer).toHaveClass(animation);

    const css = await compileApp([...(layer?.classList ?? [])]);
    expect(css).toContain(`animation: var(--${animation});`);
    expect(css).toContain(`@keyframes ${animation.replace("animate-", "")}`);
  });

  it("limits automatic hyphenation to whole words and narrow error messages", () => {
    const hyphenated: string[] = [];
    const root = postcss.parse(readFileSync(path.join(UI_SRC, "styles/utilities.css"), "utf8"));
    root.walkDecls("hyphens", ({ parent, value }) => {
      if (value === "manual") return;
      if (parent?.type === "rule" && "selector" in parent) hyphenated.push(parent.selector);
    });
    const narrow = ":where(h1, h2, h3, .section-title, .error-message-text)";
    expect(hyphenated).toEqual([".error-message-text", ".whole-word"]);
    root.walkRules(narrow, (rule) => {
      expect(rule.parent).toMatchObject({
        type: "atrule",
        name: "media",
        params: "screen and (width < 48rem)",
      });
      expect(rule.nodes).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ prop: "overflow-wrap", value: "break-word" }),
          expect.objectContaining({ prop: "max-width", value: "100%" }),
          expect.objectContaining({ prop: "min-width", value: "0" }),
        ]),
      );
    });
    expect(
      root.nodes
        .flatMap((node) => (node.type === "atrule" ? node.nodes : []))
        .some((node) => node?.type === "rule" && node.selector === narrow),
    ).toBe(true);

    // No component switches hyphenation back on for ordinary text or a person's name.
    const overrides = [WEB_SRC, UI_SRC]
      .flatMap((directory) => sources(directory))
      .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
      .filter((file) => /\bhyphens-auto\b/u.test(readFileSync(file, "utf8")));
    expect(overrides).toEqual([]);
  });

  it("covers the rounded corners of the sticky toolbar only where it sticks", () => {
    const media: unknown[] = [];
    postcss.parse(readFileSync(APP_CSS, "utf8")).walkRules((rule) => {
      if (rule.selector !== '[data-sticky-toolbar="true"]::before') return;
      media.push(
        rule.parent?.type === "atrule" && "params" in rule.parent ? rule.parent.params : "",
      );
    });
    expect(media).toEqual(["(width >= 48rem)"]);
  });

  it("turns every entrance off when reduced motion is requested", () => {
    const disabled: string[] = [];
    const root = postcss.parse(readFileSync(path.join(UI_SRC, "styles/utilities.css"), "utf8"));
    root.walkAtRules("media", (media) => {
      if (media.params !== "(prefers-reduced-motion: reduce)") return;
      media.walkDecls(/^--animate-/u, ({ prop, value }) => {
        if (value === "none") disabled.push(prop);
      });
    });
    expect(disabled.toSorted()).toEqual([
      "--animate-layer-in",
      "--animate-overlay-in",
      "--animate-sheet-in",
    ]);
  });
});
