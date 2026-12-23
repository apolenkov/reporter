import type { Rule } from "eslint";

import { RAW_VALUE_PATTERNS } from "./design-classes.ts";

// The class scopes themselves are checked by DESIGN_CLASS_RESTRICTIONS.
const CLASS_ATTRIBUTE = /[cC]lassName$/u;
const CLASS_CALL = /^(?:cn|cva)$/u;
const CLASS_CONSTANT = /class(?:es|_?names?)?$/iu;

// Borders, rings and shadows stay in px; sizes follow the reader's text size. A value in rem may
// still subtract a px border.
const SIZE_PROPERTIES: ReadonlySet<string> = new Set([
  ...["width", "height", "minwidth", "maxwidth", "minheight", "maxheight", "fontsize"],
  ...["padding", "paddingtop", "paddingright", "paddingbottom", "paddingleft"],
  ...["margin", "margintop", "marginright", "marginbottom", "marginleft"],
  ...["gap", "rowgap", "columngap", "top", "right", "bottom", "left", "inset"],
  ...["inlinesize", "blocksize", "mininlinesize", "maxinlinesize", "minblocksize", "maxblocksize"],
  ...["paddinginline", "paddinginlinestart", "paddinginlineend"],
  ...["paddingblock", "paddingblockstart", "paddingblockend"],
  ...["margininline", "margininlinestart", "margininlineend"],
  ...["marginblock", "marginblockstart", "marginblockend", "insetinline", "insetblock"],
  ...["flexbasis", "lineheight"],
]);
// React reads a bare number here as a multiplier, not as px.
const UNITLESS_PROPERTIES: ReadonlySet<string> = new Set(["lineheight"]);
// Expressions that only pick or build a value: the size is whatever holds them.
const VALUE_WRAPPERS: ReadonlySet<string> = new Set([
  ...["TemplateLiteral", "ConditionalExpression", "LogicalExpression", "UnaryExpression"],
  ...["TSAsExpression", "TSSatisfiesExpression"],
]);
// The width of a line (a border, a ring) stays in px, any other width is a size.
const SIZE_CONSTANT =
  /(?:height|padding|margin|gap|font_?size|(?<!(?:border|ring|stroke|outline)_?)width)$/iu;
const PX_VALUE = /[\d.]{1,12}px\b/giu;
const SCALING_UNIT = /\drem\b/iu;
// `${height}px` keeps the number in the expression, so the unit alone tells the size.
const UNIT_AFTER_EXPRESSION = /^px(?![\w-])/iu;

const PATTERNS = RAW_VALUE_PATTERNS.map(
  ([pattern, message]) => [new RegExp(pattern, "iu"), message] as const,
);

// JSX nodes are not part of the ESTree types ESLint declares, and a name is text or another node.
interface NamedNode {
  readonly type: string;
  readonly name?: unknown;
  readonly id?: unknown;
  readonly callee?: unknown;
  readonly key?: unknown;
  readonly quasis?: readonly { readonly value: { readonly raw: string } }[];
}

/** The text in the name of a child node, or in its value when a literal is asked for. */
function textOf(child: unknown, field: "name" | "value" = "name"): string {
  if (typeof child !== "object" || child === null) return "";
  const text = (child as Readonly<Record<string, unknown>>)[field];
  return typeof text === "string" ? text : "";
}

function isClassScope(node: NamedNode): boolean {
  if (node.type === "JSXAttribute") return CLASS_ATTRIBUTE.test(textOf(node.name));
  if (node.type === "CallExpression") return CLASS_CALL.test(textOf(node.callee));
  return node.type === "VariableDeclarator" && CLASS_CONSTANT.test(textOf(node.id));
}

const isStyleAttribute = (node: NamedNode): boolean =>
  node.type === "JSXAttribute" && textOf(node.name) === "style";

const holderOf = (ancestors: readonly NamedNode[]): NamedNode | undefined =>
  ancestors.findLast((node) => !VALUE_WRAPPERS.has(node.type));

// A key is an identifier or, in quotes, a literal.
const propertyName = (node: NamedNode): string =>
  (textOf(node.key) || textOf(node.key, "value")).toLowerCase();

/** Whether the value is the size of something: a style property or a constant named as one. */
function isSize(holder: NamedNode | undefined): boolean {
  if (holder?.type === "Property") return SIZE_PROPERTIES.has(propertyName(holder));
  return holder?.type === "VariableDeclarator" && SIZE_CONSTANT.test(textOf(holder.id));
}

// A px length that does not follow the reader's text size.
function isFixedLength(text: string, parent: NamedNode | undefined): boolean {
  const whole = parent?.quasis?.map((quasi) => quasi.value.raw).join(" ") ?? text;
  if (SCALING_UNIT.test(whole)) return false;
  if (parent?.quasis && UNIT_AFTER_EXPRESSION.test(text)) return true;
  return (text.match(PX_VALUE) ?? []).some((value) => Number.parseFloat(value) !== 0);
}

function checkText(context: Rule.RuleContext, node: Rule.Node, text: string): void {
  const ancestors: readonly NamedNode[] = context.sourceCode.getAncestors(node);
  if (ancestors.some(isClassScope)) return;
  const found = PATTERNS.find(([pattern]) => pattern.test(text));
  if (found) context.report({ node, messageId: "raw", data: { message: found[1] } });
  else if (isFixedLength(text, ancestors.at(-1)) && isSize(holderOf(ancestors))) {
    context.report({ node, messageId: "size" });
  }
}

// React reads a bare number in a style as px.
function checkNumber(context: Rule.RuleContext, node: Rule.Node): void {
  const ancestors: readonly NamedNode[] = context.sourceCode.getAncestors(node);
  const holder = holderOf(ancestors);
  if (!isSize(holder) || !ancestors.some(isStyleAttribute)) return;
  if (holder?.type === "Property" && UNITLESS_PROPERTIES.has(propertyName(holder))) return;
  context.report({ node, messageId: "size" });
}

/**
 * Rejects raw colours and px sizes that reach the screen without passing a class scope: inline
 * styles, size constants and class tables under any other name.
 */
export const rawDesignValuesRule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: { description: "Forbid raw colours and px sizes outside the design tokens." },
    messages: {
      raw: "{{message}}",
      size: "Raw px size is forbidden. Use rem or a token, so the size follows the reader's text size.",
    },
    schema: [],
  },
  create(context) {
    return {
      Literal(node) {
        if (typeof node.value === "string") checkText(context, node, node.value);
        if (typeof node.value === "number" && node.value !== 0) checkNumber(context, node);
      },
      TemplateElement(node) {
        checkText(context, node, node.value.raw);
      },
    };
  },
};
