import ts from "typescript";

export const PRODUCTION_DIST_MODES = ["--all", "--api", "--shared"] as const;

export type ProductionDistMode = (typeof PRODUCTION_DIST_MODES)[number];

export const isProductionDistMode = (value: string): value is ProductionDistMode =>
  (PRODUCTION_DIST_MODES as readonly string[]).includes(value);

export const checksApiRuntime = (mode: ProductionDistMode): boolean =>
  mode === "--all" || mode === "--api";

const INTERNAL_PACKAGES = ["@weeklyreport/shared", "@weeklyreport/report-persistence"] as const;

const isInternalPackageSpecifier = (specifier: string): boolean =>
  INTERNAL_PACKAGES.some(
    (packageName) => specifier === packageName || specifier.startsWith(`${packageName}/`),
  );

const staticModuleSpecifier = (node: ts.Node): string | undefined => {
  if (!ts.isImportDeclaration(node) && !ts.isExportDeclaration(node)) return undefined;
  const specifier = node.moduleSpecifier;
  return specifier !== undefined && ts.isStringLiteralLike(specifier) ? specifier.text : undefined;
};

const dynamicImportSpecifier = (node: ts.Node): string | undefined => {
  if (!ts.isCallExpression(node) || node.expression.kind !== ts.SyntaxKind.ImportKeyword) {
    return undefined;
  }
  const [argument] = node.arguments;
  return argument !== undefined && ts.isStringLiteralLike(argument) ? argument.text : undefined;
};

const literalModuleSpecifier = (node: ts.Node): string | undefined =>
  staticModuleSpecifier(node) ?? dynamicImportSpecifier(node);

const containsInternalPackageImport = (node: ts.Node): boolean => {
  const specifier = literalModuleSpecifier(node);
  return (
    (specifier !== undefined && isInternalPackageSpecifier(specifier)) ||
    ts.forEachChild(node, (child) => (containsInternalPackageImport(child) ? true : undefined)) ===
      true
  );
};

export const hasBareInternalPackageImport = (source: string): boolean =>
  containsInternalPackageImport(
    ts.createSourceFile(
      "production-runtime.js",
      source,
      ts.ScriptTarget.Latest,
      false,
      ts.ScriptKind.JS,
    ),
  );
