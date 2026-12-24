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

  it("keeps arbitrary sizes and the browser's own small text out of screens", () => {
    expect(
      filesMatching(
        /text-\[(?:length:|[\d.]+(?:px|r?em)\])|(?<!--)text-[3-9]xl|fontSize:|<small\b/u,
      ),
    ).toEqual([]);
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

function statementDeclarations(
  statement: ts.Statement,
  source: ts.SourceFile,
): [string, ts.Node][] {
  if (ts.isFunctionDeclaration(statement) && statement.name) {
    return [[statement.name.text, statement]];
  }
  if (!ts.isVariableStatement(statement)) return [];
  return statement.declarationList.declarations.map((declaration) => [
    declaration.name.getText(source),
    declaration,
  ]);
}

interface TextWalk {
  readonly declarations: ReadonlyMap<string, ts.Node>;
  readonly seen: Set<ts.Node>;
  readonly texts: string[];
}

function collectTexts(node: ts.Node, walk: TextWalk): void {
  if (walk.seen.has(node)) return;
  walk.seen.add(node);
  if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) walk.texts.push(node.text);
  const declaration = ts.isIdentifier(node) ? walk.declarations.get(node.text) : undefined;
  if (declaration) collectTexts(declaration, walk);
  ts.forEachChild(node, (child) => {
    collectTexts(child, walk);
  });
}

// A control's own classes, following the constants and helpers of its file.
function controlClasses(attribute: ts.JsxAttribute, source: ts.SourceFile): string {
  const declarations = new Map(
    source.statements.flatMap((statement) => statementDeclarations(statement, source)),
  );
  const walk: TextWalk = { declarations, seen: new Set(), texts: [] };
  collectTexts(attribute, walk);
  return walk.texts.join(" ");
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
    const captions = ["locale-switcher.tsx", "role-switcher.tsx", "stage-chip.tsx"];
    expect([...new Set(controls)].toSorted()).toEqual(captions);
  });

  it("uses tabular figures only in the numeric analytics table", () => {
    expect(filesMatching(/tabular-nums/u)).toEqual(["analytics-table.tsx"]);
  });
});
