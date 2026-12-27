import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import ts from "typescript";
import { expect, it } from "vitest";

const SOURCE_ROOT = path.resolve(import.meta.dirname, "../../../..");

function isClient(source: ts.SourceFile) {
  const first = source.statements.at(0);
  return (
    first &&
    ts.isExpressionStatement(first) &&
    ts.isStringLiteral(first.expression) &&
    first.expression.text === "use client"
  );
}

function runtimePath(statement: ts.Statement) {
  if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) return;
  const typeOnly = ts.isImportDeclaration(statement)
    ? statement.importClause?.phaseModifier === ts.SyntaxKind.TypeKeyword
    : statement.isTypeOnly;
  const name = statement.moduleSpecifier;
  return !typeOnly && name && ts.isStringLiteral(name) ? name.text : undefined;
}

const CLIENT_API = /^(?:createContext$|use[A-Z])/u;

function reactCalls(statement: ts.Statement): string[] {
  if (!ts.isImportDeclaration(statement) || runtimePath(statement) !== "react") return [];
  const bindings = statement.importClause?.namedBindings;
  if (!bindings || !ts.isNamedImports(bindings)) return [];
  return bindings.elements
    .filter((binding) => CLIENT_API.test((binding.propertyName ?? binding.name).text))
    .map((binding) => binding.name.text);
}

function reactObjects(statement: ts.Statement): string[] {
  if (!ts.isImportDeclaration(statement) || runtimePath(statement) !== "react") return [];
  const bindings = statement.importClause?.namedBindings;
  const named = bindings && ts.isNamespaceImport(bindings) ? [bindings.name.text] : [];
  const main = statement.importClause?.name;
  return main ? [...named, main.text] : named;
}

function usesReact(source: ts.SourceFile) {
  const names = new Set(source.statements.flatMap(reactCalls));
  const objects = new Set(source.statements.flatMap(reactObjects));
  function matches(call: ts.Expression) {
    if (ts.isIdentifier(call)) return names.has(call.text);
    return (
      ts.isPropertyAccessExpression(call) &&
      objects.has(call.expression.getText(source)) &&
      CLIENT_API.test(call.name.text)
    );
  }
  function visit(node: ts.Node): boolean {
    if (ts.isCallExpression(node) && matches(node.expression)) return true;
    return ts.forEachChild(node, visit) ?? false;
  }
  return visit(source);
}

function dependency(file: string, statement: ts.Statement, files: ReadonlySet<string>) {
  const specifier = runtimePath(statement);
  if (!specifier?.startsWith(".")) return;
  const base = path.join(path.dirname(file), specifier);
  return [`${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")].find((name) => files.has(name));
}

function inspect(file: string, files: ReadonlySet<string>, reached: Set<string>) {
  const text = readFileSync(path.join(SOURCE_ROOT, file), "utf8");
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX);
  if (isClient(source)) return false;
  for (const statement of source.statements) {
    const target = dependency(file, statement, files);
    if (target?.startsWith("features/")) reached.add(target);
  }
  return /\bcreateContext[<(]/u.test(text) || usesReact(source);
}

// Follow imports and re-exports until the client boundary, just as a server page does.
it("marks context creators and React hooks reachable from feature indexes as client modules", () => {
  const files = new Set(
    readdirSync(SOURCE_ROOT, { recursive: true, encoding: "utf8" }).filter(
      (file) => /\.tsx?$/u.test(file) && !/\.(?:test|fixtures)\./u.test(file),
    ),
  );
  const reached = new Set(
    [...files].filter(
      (file) =>
        /^features\/.+\/index\.ts$/u.test(file) ||
        /\bcreateContext[<(]/u.test(readFileSync(path.join(SOURCE_ROOT, file), "utf8")),
    ),
  );
  const unmarked = new Set<string>();
  for (const file of reached) {
    if (inspect(file, files, reached)) unmarked.add(file);
  }
  expect([...unmarked]).toEqual([]);
});
