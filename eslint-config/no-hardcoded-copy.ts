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

function staticString(node: unknown): string | undefined {
  if (!isRecord(node)) return undefined;
  const type = field(node, "type");
  if (type === "Literal") {
    const value = field(node, "value");
    return typeof value === "string" ? value : undefined;
  }
  if (type !== "TemplateLiteral") return undefined;
  const quasis = field(node, "quasis");
  if (!Array.isArray(quasis)) return undefined;
  return quasis.map(quasiText).join(" ");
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

function checkAttribute(context: Rule.RuleContext, node: Rule.Node): void {
  if (!isRecord(node)) return;
  const name = field(node, "name");
  if (!isRecord(name) || field(name, "type") !== "JSXIdentifier") return;
  const attributeName = field(name, "name");
  if (typeof attributeName !== "string" || !UI_ATTRIBUTES.has(attributeName)) return;
  const value = field(node, "value");
  let expressionNode: unknown = value;
  if (isRecord(value) && field(value, "type") === "JSXExpressionContainer") {
    expressionNode = field(value, "expression");
  }
  const text = staticString(expressionNode);
  if (text !== undefined && hasLetter(text)) reportCopy(context, node, text);
}

function checkExpression(context: Rule.RuleContext, node: Rule.Node): void {
  if (!isRecord(node)) return;
  const parent = field(node, "parent");
  if (isRecord(parent) && field(parent, "type") === "JSXAttribute") return;
  const text = staticString(field(node, "expression"));
  if (text !== undefined && hasLetter(text)) reportCopy(context, node, text);
}

function propertyKeyName(key: unknown): string | undefined {
  if (!isRecord(key)) return undefined;
  const type = field(key, "type");
  if (type === "Identifier") {
    const name = field(key, "name");
    return typeof name === "string" ? name : undefined;
  }
  if (type === "Literal") {
    const value = field(key, "value");
    return typeof value === "string" ? value : undefined;
  }
  return undefined;
}

function checkProperty(context: Rule.RuleContext, node: Rule.Node): void {
  if (!isRecord(node)) return;
  const keyName = propertyKeyName(field(node, "key"));
  if (keyName === undefined || !UI_PROPERTY_KEYS.has(keyName)) return;
  const text = staticString(field(node, "value"));
  if (text !== undefined && hasLetter(text)) reportCopy(context, node, text);
}

function checkToastArgument(context: Rule.RuleContext, node: Rule.Node, argument: unknown): void {
  const text = staticString(argument);
  if (text !== undefined && hasLetter(text)) reportCopy(context, node, text);
}

function checkToastCall(context: Rule.RuleContext, node: Rule.Node): void {
  if (!isRecord(node)) return;
  const callee = field(node, "callee");
  if (!isRecord(callee) || field(callee, "type") !== "MemberExpression") return;
  const object = field(callee, "object");
  const property = field(callee, "property");
  if (!isRecord(object) || field(object, "name") !== "toast") return;
  if (!isRecord(property) || field(property, "type") !== "Identifier") return;
  const method = field(property, "name");
  if (typeof method !== "string" || !TOAST_METHODS.has(method)) return;
  const args = field(node, "arguments");
  if (!Array.isArray(args)) return;
  for (const argument of args) checkToastArgument(context, node, argument);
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

// Explicit file scope for the hardcoded-UI-copy lint. Stage 1 covers the
// translated lead weekly report screen and shared chrome; stage 2 widens this
// list to the whole web application without changing the rule.
export const TRANSLATED_UI_SCOPE = [
  "apps/web/src/app/layout.tsx",
  "apps/web/src/i18n/**/*.{ts,tsx}",
  "apps/web/src/shared/ui/navigation/**/*.{ts,tsx}",
  "apps/web/src/shared/ui/dialogs/**/*.{ts,tsx}",
  "apps/web/src/shared/ui/forms/**/*.{ts,tsx}",
  "apps/web/src/shared/ui/feedback/**/*.{ts,tsx}",
  "apps/web/src/shared/ui/report-shell/**/*.{ts,tsx}",
  "apps/web/src/shared/lib/format/**/*.{ts,tsx}",
  "apps/web/src/shared/lib/status/**/*.{ts,tsx}",
  "apps/web/src/shared/lib/errors/**/*.{ts,tsx}",
  "apps/web/src/shared/hooks/query/**/*.{ts,tsx}",
  "apps/web/src/features/report-pages/ui/lead/**/*.{ts,tsx}",
  "apps/web/src/features/report-pages/ui/lead-report-assistant*.{ts,tsx}",
  "apps/web/src/features/report-sections/ui/activity/**/*.{ts,tsx}",
  "apps/web/src/features/report-sections/ui/activity-lanes-block.tsx",
  "apps/web/src/features/report-sections/ui/board-*.{ts,tsx}",
  "apps/web/src/features/report-sections/ui/item-card-*.{ts,tsx}",
  "apps/web/src/features/report-sections/ui/item-card-status-icons/**/*.{ts,tsx}",
  "apps/web/src/features/report-sections/ui/item-edit-dialog/**/*.{ts,tsx}",
  "apps/web/src/features/report-sections/ui/item-inline-editor/**/*.{ts,tsx}",
  "apps/web/src/features/report-sections/ui/overview-record-context/**/*.{ts,tsx}",
  "apps/web/src/features/report-sections/ui/overview-week-grid/**/*.{ts,tsx}",
  "apps/web/src/features/report-sections/ui/next-week/**/*.{ts,tsx}",
  "apps/web/src/features/report-sections/ui/records/**/*.{ts,tsx}",
  "apps/web/src/features/report-sections/ui/stage/**/*.{ts,tsx}",
  "apps/web/src/features/report-sections/ui/status-overview/**/*.{ts,tsx}",
  "apps/web/src/features/report-sections/ui/status-overview-activity-draft/**/*.{ts,tsx}",
  "apps/web/src/features/report-sections/ui/status-overview-inline-item-editor/**/*.{ts,tsx}",
  "apps/web/src/features/report-sections/ui/status-overview-item-metadata/**/*.{ts,tsx}",
  "apps/web/src/features/report-sections/ui/status-overview-outcome-audit/**/*.{ts,tsx}",
  "apps/web/src/features/report-sections/ui/status-overview-status-input/**/*.{ts,tsx}",
  "apps/web/src/features/report-sections/ui/use-item-reply-composer/**/*.{ts,tsx}",
  "apps/web/src/features/report-sections/model/activity/**/*.{ts,tsx}",
  "apps/web/src/features/report-sections/model/lead-form/**/*.{ts,tsx}",
  "apps/web/src/features/report-sections/model/lead-form-2/**/*.{ts,tsx}",
  "apps/web/src/features/report-sections/model/lead-submit-readiness/**/*.{ts,tsx}",
  "apps/web/src/features/report-sections/model/status-overview-next-step/**/*.{ts,tsx}",
  "apps/web/src/features/report-sections/model/item-status/**/*.{ts,tsx}",
  "apps/web/src/features/review/ui/**/*.{ts,tsx}",
  "apps/web/src/features/period/ui/activity-status-section.tsx",
  "apps/web/src/features/period/ui/current-week-add-button.tsx",
  "apps/web/src/features/period/ui/current-week-section.tsx",
  "apps/web/src/features/period/ui/decision-card.tsx",
  "apps/web/src/features/period/ui/decision-edit-dialog-fields.tsx",
  "apps/web/src/features/period/ui/decision-edit-dialog-model/**/*.{ts,tsx}",
  "apps/web/src/features/period/ui/fill-from-button/**/*.{ts,tsx}",
  "apps/web/src/features/period/ui/lead-history-skeleton/**/*.{ts,tsx}",
  "apps/web/src/features/period/ui/history/**/*.{ts,tsx}",
  "apps/web/src/features/period/ui/report-history-toolbar/request-reopen-dialog.tsx",
  "apps/web/src/features/period/ui/report-history-toolbar/sdlc-collapsed-indicator.tsx",
  "apps/web/src/features/period/ui/report-history-toolbar/sdlc-pipeline.tsx",
  "apps/web/src/features/period/ui/report-history-toolbar/sdlc-product-card.tsx",
  "apps/web/src/features/period/model/retained-draft-source.ts",
  "apps/web/src/features/period/model/report-history-role.ts",
  "apps/web/src/features/period/model/use-lead-form-fill-from/**/*.{ts,tsx}",
  "apps/web/src/app/(app)/feedback/**/*.{ts,tsx}",
  "apps/web/src/app/(app)/head/**/*.{ts,tsx}",
  "apps/web/src/app/(app)/reporter/**/*.{ts,tsx}",
  "apps/web/src/app/(app)/reports/**/*.{ts,tsx}",
  "apps/web/src/features/analytics/**/*.{ts,tsx}",
  "apps/web/src/features/dashboard/**/*.{ts,tsx}",
  "apps/web/src/features/product-feedback/**/*.{ts,tsx}",
  "apps/web/src/features/report-pages/**/*.{ts,tsx}",
  "apps/web/src/features/report-sections/**/*.{ts,tsx}",
  "apps/web/src/features/viewer/**/*.{ts,tsx}",
  "apps/web/src/features/period/ui/dialogs/**/*.{ts,tsx}",
  "apps/web/src/features/period/ui/navigation/**/*.{ts,tsx}",
  "apps/web/src/features/period/ui/periods-action-icon-row/**/*.{ts,tsx}",
  "apps/web/src/features/period/ui/periods-tab/**/*.{ts,tsx}",
  "apps/web/src/features/period/ui/report-history-toolbar/report-history-toolbar.tsx",
  "apps/web/src/features/period/ui/report-history-toolbar/settings-periods-field-controls.tsx",
  "apps/web/src/features/period/ui/report-history-toolbar/settings-periods-fields-base-helpers.ts",
  "apps/web/src/features/period/ui/settings-periods-fields-base/settings-periods-fields-base.tsx",
  "apps/web/src/features/period/ui/settings-periods-fields-base/settings-periods-fields-cycle.tsx",
  "apps/web/src/features/period/ui/settings-periods-fields-base/settings-periods-sub-tab.tsx",
  "apps/web/src/app/(app)/admin/**/*.{ts,tsx}",
  "apps/web/src/features/admin/**/*.{ts,tsx}",
  "apps/web/src/features/organization/**/*.{ts,tsx}",
] as const;
