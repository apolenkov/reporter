import { readFileSync } from "node:fs";
import path from "node:path";

import { cn } from "@weeklyreport/ui/lib/utils";
import postcss from "postcss";
import ts from "typescript";
import { describe, expect, it } from "vitest";

import { compileApp, sources, UI_SRC, WEB_SRC } from "./design-css.test-support";

const SCALE = { xs: 12, compact: 13, sm: 14, base: 16, lg: 18, xl: 20, "2xl": 24 };
const ROOT_FONT_SIZE = 16;

// The print page renders the PDF and owns its sizes.
const SCREEN_FILES = [...sources(WEB_SRC), ...sources(UI_SRC)].filter(
  (file) => !file.startsWith(path.join(WEB_SRC, "app/print")),
);

// Files held by parallel changes; task 2.4 of the typography-scale change moves
// them. Each check fails once a listed file is on the scale, so a list cannot go stale.
const PENDING_SIZES = [
  "confirm-delete-dialog.tsx",
  "lead-history-list.tsx",
  "lead-history-sidebar.tsx",
  "revoke-lead-button.tsx",
];
const PENDING_LABELS = [
  "dashboard-revoke-all-control.tsx",
  "groups-table.tsx",
  "overview-unit-records.tsx",
];
const PENDING_FIGURES = ["lead-history-sidebar.tsx"];

function filesMatching(pattern: RegExp): string[] {
  return SCREEN_FILES.filter((file) => pattern.test(readFileSync(file, "utf8")))
    .map((file) => path.basename(file))
    .toSorted();
}

describe("type scale", () => {
  it("offers seven sizes from 12 to 24px and drops the larger Tailwind ones", async () => {
    const steps = [...Object.keys(SCALE), "3xl", "4xl", "5xl", "6xl", "7xl", "8xl", "9xl"];
    const sizes = new Map<string, number>();
    const root = postcss.parse(await compileApp(steps.map((step) => `text-${step}`)));
    root.walkRules(/^\.text-/u, (rule) => {
      const step = rule.selector.replace(".text-", "").replace(String.raw`\32 xl`, "2xl");
      rule.walkDecls("font-size", ({ value }) => {
        expect(value).toBe(`var(--text-${step})`);
        root.walkDecls(`--text-${step}`, (token) => {
          sizes.set(step, Number.parseFloat(token.value) * ROOT_FONT_SIZE);
        });
      });
    });

    expect(Object.fromEntries(sizes)).toEqual(SCALE);
  });

  it("lets a caller's size replace a package component's size", () => {
    expect(cn("text-sm text-muted-foreground", "text-compact")).toBe(
      "text-muted-foreground text-compact",
    );
    expect(cn("text-compact", "text-xs")).toBe("text-xs");
  });

  it("keeps arbitrary sizes out of screens", () => {
    expect(
      filesMatching(/text-\[(?:length:|[\d.]+(?:px|r?em)\])|(?<!--)text-[3-9]xl|fontSize:/u),
    ).toEqual(PENDING_SIZES);
  });

  it("takes stylesheet sizes from the scale, except the sign-in wordmark", () => {
    const literal: string[] = [];
    for (const file of SCREEN_FILES.filter((name) => name.endsWith(".css"))) {
      postcss.parse(readFileSync(file, "utf8")).walkDecls("font-size", ({ parent, value }) => {
        if (!value.startsWith("var(--text-") && parent?.type === "rule") {
          literal.push(parent.selector);
        }
      });
    }
    expect(literal).toEqual([".pulse-word", ".pulse-strong"]);
  });
});

const CONTROLS = new Set([
  "a",
  "AlertDialog.Trigger",
  "Button",
  "button",
  "input",
  "Link",
  "select",
  "summary",
  "textarea",
]);

// A control's own classes, following the constants and helpers of its file.
function controlClasses(attribute: ts.JsxAttribute, source: ts.SourceFile): string {
  const declarations = new Map<string, ts.Node>();
  for (const statement of source.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name) {
      declarations.set(statement.name.text, statement);
    }
    if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        declarations.set(declaration.name.getText(source), declaration);
      }
    }
  }
  const seen = new Set<ts.Node>();
  const texts: string[] = [];
  const visit = (node: ts.Node): void => {
    if (seen.has(node)) return;
    seen.add(node);
    if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) texts.push(node.text);
    if (ts.isIdentifier(node)) {
      const declaration = declarations.get(node.text);
      if (declaration) visit(declaration);
    }
    ts.forEachChild(node, visit);
  };
  visit(attribute);
  return texts.join(" ");
}

function captionSizedControls(file: string): string[] {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (
      (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
      CONTROLS.has(node.tagName.getText(source))
    ) {
      const className = node.attributes.properties.find(
        (property): property is ts.JsxAttribute =>
          ts.isJsxAttribute(property) && property.name.getText(source) === "className",
      );
      if (className && /\btext-xs\b/u.test(controlClasses(className, source))) {
        found.push(path.basename(file));
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe("text roles", () => {
  it("sets control labels above the caption size, except chips and the navigation bar", () => {
    const controls = SCREEN_FILES.filter((file) => file.endsWith(".tsx")).flatMap((file) =>
      captionSizedControls(file),
    );
    const captions = [
      "locale-switcher.tsx",
      "nav-logout-button.tsx",
      "role-switcher.tsx",
      "stage-chip.tsx",
    ];
    expect([...new Set(controls)].toSorted()).toEqual([...captions, ...PENDING_LABELS].toSorted());
  });

  it("uses tabular figures only in the numeric analytics table", () => {
    expect(filesMatching(/tabular-nums/u)).toEqual(["analytics-table.tsx", ...PENDING_FIGURES]);
  });
});
