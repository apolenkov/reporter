import type { Rule } from "eslint";

type AstRecord = Record<string, unknown>;

const UI_ATTRIBUTES = new Set([
  "aria-label",
  "aria-description",
  "aria-placeholder",
  "aria-valuetext",
  "alt",
  "label",
  "placeholder",
  "title",
]);

const UI_PROPERTY_KEYS = new Set([
  "ariaLabel",
  "cancelLabel",
  "confirmLabel",
  "description",
  "emptyText",
  "hint",
  "label",
  "pendingLabel",
  "placeholder",
  "subtitle",
  "title",
]);

const TOAST_METHODS = new Set(["success", "error", "info", "warning", "message", "loading"]);

function isRecord(value: unknown): value is AstRecord {
  return typeof value === "object" && value !== null;
}

function field(node: AstRecord, key: string): unknown {
  return node[key];
}

function hasLetter(value: string): boolean {
  return /\p{L}/u.test(value);
}

function hasCyrillic(value: string): boolean {
  return /[А-Яа-яЁё]/u.test(value);
}

function quasiText(quasi: unknown): string {
  if (!isRecord(quasi)) return "";
  const value = field(quasi, "value");
  if (!isRecord(value)) return "";
  const cooked = field(value, "cooked");
  if (typeof cooked === "string") return cooked;
  const raw = field(value, "raw");
  return typeof raw === "string" ? raw : "";
}

function stringField(node: AstRecord, key: string): string | undefined {
  const value = field(node, key);
  return typeof value === "string" ? value : undefined;
}

function templateText(node: AstRecord): string | undefined {
  const quasis = field(node, "quasis");
  return Array.isArray(quasis) ? quasis.map(quasiText).join(" ") : undefined;
}

function staticString(node: unknown): string | undefined {
  if (!isRecord(node)) return undefined;
  const type = field(node, "type");
  if (type === "Literal") return stringField(node, "value");
  return type === "TemplateLiteral" ? templateText(node) : undefined;
}

function reportCopy(context: Rule.RuleContext, node: Rule.Node, text: string): void {
  context.report({
    node,
    message: `Hardcoded UI copy "${text.trim()}" must come from the ru/en dictionaries.`,
  });
}

function checkText(context: Rule.RuleContext, node: Rule.Node, value: unknown): void {
  if (typeof value !== "string") return;
  const withoutEntities = value.replaceAll(/&[a-z]+;/giu, "").trim();
  if (withoutEntities.length === 0) return;
  if (/^[\p{P}\p{S}\d\s]+$/u.test(withoutEntities)) return;
  if (hasLetter(withoutEntities)) reportCopy(context, node, value);
}

function reportStaticCopy(context: Rule.RuleContext, node: Rule.Node, expression: unknown): void {
  const text = staticString(expression);
  if (text !== undefined && hasLetter(text)) reportCopy(context, node, text);
}

function isUiAttribute(node: AstRecord): boolean {
  const name = field(node, "name");
  if (!isRecord(name) || field(name, "type") !== "JSXIdentifier") return false;
  const attributeName = field(name, "name");
  return typeof attributeName === "string" && UI_ATTRIBUTES.has(attributeName);
}

function unwrapExpressionContainer(value: unknown): unknown {
  if (!isRecord(value) || field(value, "type") !== "JSXExpressionContainer") return value;
  return field(value, "expression");
}

function checkAttribute(context: Rule.RuleContext, node: Rule.Node): void {
  if (!isRecord(node) || !isUiAttribute(node)) return;
  reportStaticCopy(context, node, unwrapExpressionContainer(field(node, "value")));
}

function checkExpression(context: Rule.RuleContext, node: Rule.Node): void {
  if (!isRecord(node)) return;
  const parent = field(node, "parent");
  if (isRecord(parent) && field(parent, "type") === "JSXAttribute") return;
  reportStaticCopy(context, node, field(node, "expression"));
}

function propertyKeyName(key: unknown): string | undefined {
  if (!isRecord(key)) return undefined;
  const type = field(key, "type");
  if (type === "Identifier") return stringField(key, "name");
  return type === "Literal" ? stringField(key, "value") : undefined;
}

function checkProperty(context: Rule.RuleContext, node: Rule.Node): void {
  if (!isRecord(node)) return;
  const keyName = propertyKeyName(field(node, "key"));
  if (keyName === undefined || !UI_PROPERTY_KEYS.has(keyName)) return;
  reportStaticCopy(context, node, field(node, "value"));
}

function isToastMethod(property: unknown): boolean {
  if (!isRecord(property) || field(property, "type") !== "Identifier") return false;
  const method = field(property, "name");
  return typeof method === "string" && TOAST_METHODS.has(method);
}

function isToastCall(node: AstRecord): boolean {
  const callee = field(node, "callee");
  if (!isRecord(callee) || field(callee, "type") !== "MemberExpression") return false;
  const object = field(callee, "object");
  if (!isRecord(object) || field(object, "name") !== "toast") return false;
  return isToastMethod(field(callee, "property"));
}

function checkToastCall(context: Rule.RuleContext, node: Rule.Node): void {
  if (!isRecord(node) || !isToastCall(node)) return;
  const args = field(node, "arguments");
  if (!Array.isArray(args)) return;
  for (const argument of args) reportStaticCopy(context, node, argument);
}

function checkLiteral(context: Rule.RuleContext, node: Rule.Node): void {
  if (!isRecord(node)) return;
  const value = field(node, "value");
  if (typeof value === "string" && hasCyrillic(value)) reportCopy(context, node, value);
}

export const noHardcodedCopyRule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description: "Disallow hardcoded user-visible copy in translated web files",
      schema: [],
    },
  },
  create(context) {
    return {
      JSXText(node: Rule.Node) {
        checkText(context, node, isRecord(node) ? field(node, "raw") : undefined);
      },
      JSXAttribute(node: Rule.Node) {
        checkAttribute(context, node);
      },
      JSXExpressionContainer(node: Rule.Node) {
        checkExpression(context, node);
      },
      CallExpression(node: Rule.Node) {
        checkToastCall(context, node);
      },
      Property(node: Rule.Node) {
        checkProperty(context, node);
      },
      Literal(node: Rule.Node) {
        checkLiteral(context, node);
      },
    };
  },
};

// Every screen of the web application takes its copy from the ru/en dictionaries.
export const TRANSLATED_UI_SCOPE = ["apps/web/src/**/*.{ts,tsx}"] as const;
