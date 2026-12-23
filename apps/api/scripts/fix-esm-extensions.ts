#!/usr/bin/env node

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import ts from "typescript";

export interface TransformRoots {
  readonly apiDistSrc: string;
  readonly apiSharedDistRoot: string;
  readonly apiPersistenceDistRoot: string;
}

export interface TransformResult {
  readonly source: string;
  readonly changedSpecifiers: number;
}

interface SourceEdit {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

const scriptDir = dirname(fileURLToPath(import.meta.url));
const apiRoot = resolve(scriptDir, "..");
const repoRoot = resolve(apiRoot, "../..");
const apiDistRoot = resolve(apiRoot, "dist");
const apiDistSrc = resolve(apiDistRoot, "apps/api/src");
const apiSharedDistRoot = resolve(apiDistRoot, "packages/shared/src");
const apiPersistenceDistRoot = resolve(apiDistRoot, "packages/report-persistence/src");

const scanRoots = [
  apiDistSrc,
  apiSharedDistRoot,
  apiPersistenceDistRoot,
  resolve(repoRoot, "packages/shared/dist"),
].filter(existsSync);

function isApiRuntimeFile(filePath: string, roots: TransformRoots): boolean {
  return filePath.startsWith(roots.apiDistSrc) || filePath.startsWith(roots.apiPersistenceDistRoot);
}

function rewritePackageSpecifier(filePath: string, root: string, subpath: string): string | null {
  const target = resolvePackageSpecifier(root, subpath);
  return target ? toRelativeSpecifier(filePath, target) : null;
}

function rewriteLocalSpecifier(filePath: string, specifier: string): string | null {
  if (!specifier.startsWith("./") && !specifier.startsWith("../")) return null;
  const resolved = resolveRelativeSpecifier(filePath, specifier);
  return resolved === specifier ? null : resolved;
}

// null means the specifier stays as it is written.
function rewriteSpecifier(
  specifier: string,
  filePath: string,
  roots: TransformRoots,
): string | null {
  const internalPackages = [
    ["@weeklyreport/shared", roots.apiSharedDistRoot],
    ["@weeklyreport/report-persistence", roots.apiPersistenceDistRoot],
  ] as const;
  const internalPackage = internalPackages.find(([name]) => specifier.startsWith(name));
  if (!internalPackage) return rewriteLocalSpecifier(filePath, specifier);
  if (!isApiRuntimeFile(filePath, roots)) return null;
  const [name, root] = internalPackage;
  return rewritePackageSpecifier(filePath, root, specifier.slice(name.length));
}

function moduleSpecifierOf(node: ts.Node): ts.Expression | undefined {
  if (ts.isImportDeclaration(node)) return node.moduleSpecifier;
  if (ts.isExportDeclaration(node)) return node.moduleSpecifier;
  if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
    return node.arguments[0];
  }
  return undefined;
}

function collectModuleLiterals(sourceFile: ts.SourceFile): readonly ts.StringLiteral[] {
  const literals: ts.StringLiteral[] = [];
  const visit = (node: ts.Node): void => {
    const specifier = moduleSpecifierOf(node);
    if (specifier && ts.isStringLiteral(specifier)) literals.push(specifier);
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return literals;
}

function collectSpecifierEdits(
  sourceFile: ts.SourceFile,
  filePath: string,
  roots: TransformRoots,
): readonly SourceEdit[] {
  return collectModuleLiterals(sourceFile).flatMap((literal) => {
    const rewritten = rewriteSpecifier(literal.text, filePath, roots);
    if (rewritten === null) return [];
    const start = literal.getStart(sourceFile);
    return [{ start, end: literal.end, text: JSON.stringify(rewritten) }];
  });
}

function applyEdits(source: string, edits: readonly SourceEdit[]): string {
  const sorted = [...edits].sort((left, right) => right.start - left.start);
  return sorted.reduce(
    (result, edit) => result.slice(0, edit.start) + edit.text + result.slice(edit.end),
    source,
  );
}

// Only AST module-specifier literals are rewritten. Runtime strings, comments,
// templates and regular expressions remain byte-identical.
export function transformModuleSource(
  source: string,
  filePath: string,
  roots: TransformRoots,
): TransformResult {
  const sourceFile = ts.createSourceFile(
    filePath,
    source,
    ts.ScriptTarget.ESNext,
    false,
    ts.ScriptKind.JS,
  );
  const edits = collectSpecifierEdits(sourceFile, filePath, roots);
  if (edits.length === 0) return { source, changedSpecifiers: 0 };
  return { source: applyEdits(source, edits), changedSpecifiers: edits.length };
}

function resolvePackageSpecifier(root: string, subpath: string): string | null {
  const cleanSubpath = subpath.startsWith("/") ? subpath.slice(1) : subpath;
  const targetBase =
    cleanSubpath.length === 0 ? resolve(root, "index") : resolve(root, cleanSubpath);

  if (existsSync(`${targetBase}.js`)) return `${targetBase}.js`;
  const indexPath = join(targetBase, "index.js");
  return existsSync(indexPath) ? indexPath : null;
}

function toRelativeSpecifier(fromFile: string, toFile: string): string {
  const relativeSpecifier = relative(dirname(fromFile), toFile).split(sep).join("/");
  return relativeSpecifier.startsWith(".") ? relativeSpecifier : `./${relativeSpecifier}`;
}

function resolveRelativeSpecifier(filePath: string, specifier: string): string {
  const targetBase = resolve(dirname(filePath), specifier);
  if (existsSync(`${targetBase}.js`)) return `${specifier}.js`;
  return existsSync(join(targetBase, "index.js")) ? `${specifier}/index.js` : specifier;
}

function collectJsFiles(directory: string, output: string[]): void {
  for (const entry of readdirSync(directory)) {
    const absolutePath = join(directory, entry);
    const stats = statSync(absolutePath);
    if (stats.isDirectory()) {
      collectJsFiles(absolutePath, output);
    } else if (stats.isFile() && absolutePath.endsWith(".js")) {
      output.push(absolutePath);
    }
  }
}

function main(): void {
  const roots = { apiDistSrc, apiSharedDistRoot, apiPersistenceDistRoot };
  const jsFiles: string[] = [];
  for (const root of scanRoots) collectJsFiles(root, jsFiles);

  let changedFiles = 0;
  let changedSpecifiers = 0;
  for (const filePath of jsFiles) {
    const source = readFileSync(filePath, "utf8");
    const result = transformModuleSource(source, filePath, roots);
    if (result.source !== source) {
      writeFileSync(filePath, result.source);
      changedFiles += 1;
      changedSpecifiers += result.changedSpecifiers;
    }
  }

  if (changedFiles > 0) {
    console.log(`Fixed ESM specifiers in ${changedFiles} files (${changedSpecifiers} specifiers).`);
  }
}

const isEntrypoint =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isEntrypoint) main();
