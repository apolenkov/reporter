// @vitest-environment node

import { readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

// Next.js fails at request time, not at build time, when a server module calls
// a function exported by a "use client" module. Unit tests render both kinds
// alike, so this test walks the real import graph from every route file.

const SRC = resolve(import.meta.dirname, "..");
const ROUTE_NAMES: ReadonlySet<string> = new Set(
  ["page", "layout", "loading", "not-found", "template", "default", "route"].flatMap((name) => [
    `${name}.ts`,
    `${name}.tsx`,
  ]),
);

interface Dependency {
  readonly target: string;
  readonly names: readonly string[];
}

interface Module {
  readonly client: boolean;
  readonly called: ReadonlySet<string>;
  readonly dependencies: readonly Dependency[];
}

type Modules = ReadonlyMap<string, Module>;

function importedNames(statement: ts.Statement): readonly string[] {
  if (!ts.isImportDeclaration(statement)) return [];
  const bindings = statement.importClause?.namedBindings;
  if (bindings === undefined || !ts.isNamedImports(bindings)) return [];
  return bindings.elements
    .filter((element) => !element.isTypeOnly)
    .map((element) => element.name.text);
}

function isTypeOnly(statement: ts.ImportDeclaration | ts.ExportDeclaration): boolean {
  return ts.isImportDeclaration(statement)
    ? statement.importClause?.phaseModifier === ts.SyntaxKind.TypeKeyword
    : statement.isTypeOnly;
}

function calledNames(node: ts.Node): readonly string[] {
  const own =
    ts.isCallExpression(node) && ts.isIdentifier(node.expression) ? [node.expression.text] : [];
  return [...own, ...node.getChildren().flatMap((child) => calledNames(child))];
}

function parseModule(file: string, text: string, files: ReadonlySet<string>): Module {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const first = source.statements.at(0);
  const client =
    first !== undefined &&
    ts.isExpressionStatement(first) &&
    ts.isStringLiteral(first.expression) &&
    first.expression.text === "use client";
  const dependencies = source.statements.flatMap((statement): readonly Dependency[] => {
    if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) return [];
    const specifier = statement.moduleSpecifier;
    if (specifier === undefined || !ts.isStringLiteral(specifier)) return [];
    if (isTypeOnly(statement) || !specifier.text.startsWith(".")) return [];
    const base = resolve(dirname(file), specifier.text);
    const target = [`${base}.ts`, `${base}.tsx`, join(base, "index.ts")].find((candidate) =>
      files.has(candidate),
    );
    return target === undefined ? [] : [{ target, names: importedNames(statement) }];
  });
  return { client, called: new Set(calledNames(source)), dependencies };
}

function parseModules(sources: ReadonlyMap<string, string>): Modules {
  const files = new Set(sources.keys());
  return new Map([...sources].map(([file, text]) => [file, parseModule(file, text, files)]));
}

function serverDependencies(file: string, modules: Modules): readonly string[] {
  const targets = modules.get(file)?.dependencies.map(({ target }) => target) ?? [];
  return targets.filter((target) => modules.get(target)?.client === false);
}

/** Modules Next.js runs on the server: everything up to a "use client" file. */
function serverModules(routes: readonly string[], modules: Modules): ReadonlySet<string> {
  const reached = new Set(routes.filter((file) => modules.get(file)?.client === false));
  // A Set iterates over entries added during the loop, so this is the whole walk.
  for (const file of reached) {
    for (const target of serverDependencies(file, modules)) reached.add(target);
  }
  return reached;
}

function clientCalls(routes: readonly string[], modules: Modules): readonly string[] {
  return [...serverModules(routes, modules)]
    .flatMap((file) => {
      const current = modules.get(file);
      return (current?.dependencies ?? [])
        .filter(({ target }) => modules.get(target)?.client === true)
        .flatMap(({ names }) => names.filter((name) => current?.called.has(name)))
        .map((name) => `${relative(SRC, file)}: ${name}()`);
    })
    .toSorted((left, right) => left.localeCompare(right));
}

function readSources(): ReadonlyMap<string, string> {
  return new Map(
    readdirSync(SRC, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/u.test(file) && !/\.test\.tsx?$/u.test(file))
      .map((file) => [join(SRC, file), readFileSync(join(SRC, file), "utf8")]),
  );
}

describe("server and client module boundary", () => {
  it("finds a client hook called through a re-export, and allows client components", () => {
    const at = (name: string): string => join(SRC, "sample", name);
    const modules = parseModules(
      new Map([
        [at("page.tsx"), 'import { Row, Safe } from "./index";\nexport default () => <Row />;'],
        [at("index.ts"), 'export { Row } from "./row";\nexport { Safe } from "./safe";'],
        [at("row.tsx"), 'import { useText } from "./text";\nexport const Row = () => useText();'],
        [at("safe.tsx"), '"use client";\nimport { useText } from "./text";\nuseText();'],
        [at("text.ts"), '"use client";\nexport const useText = () => "text";'],
      ]),
    );

    expect(clientCalls([at("page.tsx")], modules)).toEqual(["sample/row.tsx: useText()"]);
  });

  it("no route reaches a server module that calls a client function", () => {
    const modules = parseModules(readSources());
    const routes = [...modules.keys()].filter(
      (file) => relative(SRC, file).startsWith("app/") && ROUTE_NAMES.has(basename(file)),
    );

    expect(routes.length).toBeGreaterThan(0);
    expect(clientCalls(routes, modules)).toEqual([]);
  });
});
