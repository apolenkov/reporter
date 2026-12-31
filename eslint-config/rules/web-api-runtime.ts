import type { Rule } from "eslint";
import importX from "eslint-plugin-import-x";

const restrictedPathsRule = importX.rules["no-restricted-paths"] as unknown as Rule.RuleModule;
const restrictedPathsMeta = restrictedPathsRule.meta;
if (restrictedPathsMeta === undefined) {
  throw new Error("eslint-plugin-import-x no-restricted-paths rule has no meta");
}

interface DeclarationNode {
  readonly importKind?: string;
  readonly exportKind?: string;
  readonly source?: { readonly value?: unknown };
  readonly specifiers?: readonly {
    readonly type?: string;
    readonly imported?: { readonly name?: string; readonly value?: unknown };
    readonly local?: { readonly name?: string };
  }[];
}

function isTypeOnly(node: DeclarationNode): boolean {
  return node.importKind === "type" || node.exportKind === "type";
}

function importedNameOf(specifier: {
  readonly type?: string;
  readonly imported?: { readonly name?: string; readonly value?: unknown };
  readonly local?: { readonly name?: string };
}): string | undefined {
  if (specifier.type === "ImportSpecifier") {
    return (
      specifier.imported?.name ??
      (typeof specifier.imported?.value === "string" ? specifier.imported.value : undefined)
    );
  }
  if (specifier.type === "ExportSpecifier") {
    return specifier.local?.name;
  }
  return undefined;
}

function isAllowedApiTypeDeclaration(node: DeclarationNode): boolean {
  if (node.source?.value !== "@weeklyreport/api") return true;
  if (!node.specifiers || node.specifiers.length === 0) return false;
  return node.specifiers.every((specifier) => importedNameOf(specifier) === "AppRouter");
}

function handleDeclaration(
  context: Rule.RuleContext,
  node: Rule.Node,
  fallback: ((target: never) => void) | undefined,
): void {
  const declaration = node as unknown as DeclarationNode;
  if (!isTypeOnly(declaration)) {
    fallback?.(node as never);
    return;
  }
  if (!isAllowedApiTypeDeclaration(declaration)) {
    context.report({ node, messageId: "onlyAppRouterType" });
  }
}

function handleExportAll(
  context: Rule.RuleContext,
  node: Rule.Node,
  fallback: ((target: never) => void) | undefined,
): void {
  const declaration = node as unknown as DeclarationNode;
  if (!isTypeOnly(declaration)) {
    fallback?.(node as never);
    return;
  }
  if (declaration.source?.value === "@weeklyreport/api") {
    context.report({ node, messageId: "onlyAppRouterType" });
  }
}

// Reuse import-x resolution/zone semantics; only declaration-level type-only
// imports/re-exports bypass it, and @weeklyreport/api exposes only AppRouter.
export const webApiRuntimeRule: Rule.RuleModule = {
  meta: {
    ...restrictedPathsMeta,
    messages: {
      ...restrictedPathsMeta.messages,
      onlyAppRouterType:
        "Only `import type { AppRouter }` or `export type { AppRouter }` is allowed from @weeklyreport/api (module-import-boundaries).",
    },
  },
  create(context) {
    const listeners = restrictedPathsRule.create(context);
    return {
      ...listeners,
      ImportDeclaration(node) {
        handleDeclaration(context, node, listeners.ImportDeclaration);
      },
      ExportNamedDeclaration(node) {
        handleDeclaration(context, node, listeners.ExportNamedDeclaration);
      },
      ExportAllDeclaration(node) {
        handleExportAll(context, node, listeners.ExportAllDeclaration);
      },
    };
  },
};
