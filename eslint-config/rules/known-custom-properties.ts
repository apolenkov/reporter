import type { Rule } from "eslint";

const REFERENCE = /(?:var\(\s*|-\()(--[\w-]+)/gu;
const DECLARATION = /["'`[](--[\w-]+)["'`]?\]?\s*:/gu;
const RUNTIME_DECLARATION = /\.setProperty\(\s*["'`](--[\w-]+)/gu;
// Radix sets its measurements on the element at runtime.
const RADIX_PROPERTY = /^--radix-[\w-]+$/u;

const names = (text: string, pattern: RegExp): readonly string[] =>
  [...text.matchAll(pattern)].flatMap(([, name]) => name ?? []);

function isDeclared(name: string, known: ReadonlySet<string>, isFamily: boolean): boolean {
  if (isFamily) return [...known].some((candidate) => candidate.startsWith(name));
  return known.has(name) || RADIX_PROPERTY.test(name);
}

/**
 * Rejects `var(--name)` in TypeScript when nothing declares the property: neither a stylesheet nor
 * the same file. An unknown name renders as no value at all, without an error anywhere.
 */
export const knownCustomPropertiesRule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: { description: "Require every referenced CSS custom property to be declared." },
    messages: {
      unknown:
        "Unknown CSS custom property `{{name}}`. Use a token from packages/ui/src/styles/theme.css or declare it.",
    },
    schema: [{ type: "array", items: { type: "string" }, uniqueItems: true }],
  },
  create(context) {
    const [declared = []] = context.options as readonly (readonly string[])[];
    const { text: source } = context.sourceCode;
    const known = new Set([
      ...declared,
      ...names(source, DECLARATION),
      ...names(source, RUNTIME_DECLARATION),
    ]);
    const check = (node: Rule.Node, text: string, continues: boolean): void => {
      for (const name of names(text, REFERENCE)) {
        // `var(--slide-author-${slot})` names a family: one declared member is enough.
        const isFamily = continues && text.endsWith(name);
        if (!isDeclared(name, known, isFamily)) {
          context.report({ node, messageId: "unknown", data: { name } });
        }
      }
    };
    return {
      Literal(node) {
        if (typeof node.value === "string") check(node, node.value, false);
      },
      TemplateElement(node) {
        check(node, node.value.raw, !node.tail);
      },
    };
  },
};
