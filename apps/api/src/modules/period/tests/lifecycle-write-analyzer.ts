import ts from "typescript";

import { payloadExpressions } from "./lifecycle-write-payloads.js";
import { analyzeExpression, isLifecycleWriteType } from "./lifecycle-write-provenance.js";
import { propertyName, resolvedSymbol, unwrap } from "./lifecycle-write-symbols.js";

const UNRESOLVED = "<unresolved>";

const WRITE_METHODS = new Set([
  "create",
  "createMany",
  "createManyAndReturn",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "upsert",
]);

export interface LifecycleViolation {
  readonly file: string;
  readonly line: number;
  readonly field: string;
  readonly method: string;
  readonly reason: string;
}

interface CallTarget {
  readonly method: string | undefined;
  readonly receiver: ts.Expression;
  readonly boundArguments?: readonly ts.Expression[];
}

function directCallTarget(expression: ts.Expression): CallTarget | undefined {
  if (
    ts.isElementAccessExpression(expression) &&
    ts.isStringLiteral(expression.argumentExpression)
  ) {
    return {
      method: expression.argumentExpression.text,
      receiver: expression.expression,
    };
  }
  if (ts.isPropertyAccessExpression(expression)) {
    return { method: expression.name.text, receiver: expression.expression };
  }
  if (ts.isElementAccessExpression(expression)) {
    return { method: undefined, receiver: expression.expression };
  }
  return undefined;
}

function destructuredCallTarget(element: ts.BindingElement): CallTarget | undefined {
  const pattern = element.parent;
  if (!ts.isObjectBindingPattern(pattern)) return undefined;
  const variable = pattern.parent;
  const bindingName =
    element.propertyName ?? (ts.isIdentifier(element.name) ? element.name : undefined);
  const method = propertyName(bindingName);
  return ts.isVariableDeclaration(variable) && variable.initializer
    ? { method, receiver: variable.initializer }
    : undefined;
}

function aliasedCallTarget(
  checker: ts.TypeChecker,
  alias: ts.Identifier,
  seen: ReadonlySet<ts.Node>,
): CallTarget | undefined {
  const declaration = resolvedSymbol(checker, alias)?.valueDeclaration;
  if (!declaration) return undefined;
  if (ts.isVariableDeclaration(declaration)) {
    return declaration.initializer ? callTarget(checker, declaration.initializer, seen) : undefined;
  }
  return ts.isBindingElement(declaration) ? destructuredCallTarget(declaration) : undefined;
}

function callTarget(
  checker: ts.TypeChecker,
  rawExpression: ts.Expression,
  seen: ReadonlySet<ts.Node> = new Set(),
): CallTarget | undefined {
  const expression = unwrap(rawExpression);
  if (seen.has(expression)) return undefined;
  const nextSeen = new Set([...seen, expression]);
  if (ts.isCallExpression(expression)) {
    return boundCallTarget(checker, expression, nextSeen);
  }
  const direct = directCallTarget(expression);
  if (direct) return direct;
  return ts.isIdentifier(expression) ? aliasedCallTarget(checker, expression, nextSeen) : undefined;
}

function boundCallTarget(
  checker: ts.TypeChecker,
  expression: ts.CallExpression,
  seen: ReadonlySet<ts.Node>,
): CallTarget | undefined {
  const binding = directCallTarget(unwrap(expression.expression));
  if (binding?.method !== "bind") return undefined;
  const target = callTarget(checker, binding.receiver, seen);
  return target
    ? {
        ...target,
        boundArguments: [...(target.boundArguments ?? []), ...expression.arguments.slice(1)],
      }
    : undefined;
}

function isReportDelegate(checker: ts.TypeChecker, receiver: ts.Expression): boolean {
  return checker.typeToString(checker.getTypeAtLocation(receiver)).includes("ReportDelegate");
}

interface WriteSite {
  readonly source: ts.SourceFile;
  readonly node: ts.Node;
  readonly method: string;
}

function violationAt(
  { source, node, method }: WriteSite,
  field: string,
  reason: string,
): LifecycleViolation {
  const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
  return { file: source.fileName, line: line + 1, field, method, reason };
}

function payloadViolations(
  checker: ts.TypeChecker,
  payload: ts.Expression | undefined,
  write: WriteSite,
): LifecycleViolation[] {
  if (!payload) {
    return [violationAt(write, UNRESOLVED, "write payload provenance is unresolved")];
  }
  const provenance = analyzeExpression(checker, payload);
  const site = { ...write, node: payload };
  const violations = provenance.unsafeFields.map((field) =>
    violationAt(site, field, "governed field bypasses buildTransition"),
  );
  if (provenance.unresolved) {
    violations.push(violationAt(site, UNRESOLVED, "write data provenance is unresolved"));
  }
  return violations;
}

function callViolations(
  checker: ts.TypeChecker,
  source: ts.SourceFile,
  call: ts.CallExpression,
): LifecycleViolation[] {
  const target = callTarget(checker, call.expression);
  if (!target || !isReportDelegate(checker, target.receiver)) return [];
  const { method } = target;
  if (!method) {
    const site = { source, node: call, method: UNRESOLVED };
    return [violationAt(site, UNRESOLVED, "report write method is unresolved")];
  }
  if (!WRITE_METHODS.has(method)) return [];

  const argument = target.boundArguments?.[0] ?? call.arguments[0];
  const write = { source, node: call, method };
  return payloadExpressions(checker, argument, method).flatMap((payload) =>
    payloadViolations(checker, payload, write),
  );
}

function isForgedTransition(
  checker: ts.TypeChecker,
  source: ts.SourceFile,
  node: ts.Node,
): boolean {
  return (
    (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) &&
    isLifecycleWriteType(checker.getTypeAtLocation(node)) &&
    !source.fileName.endsWith("period-transition.ts")
  );
}

function nodeViolations(
  checker: ts.TypeChecker,
  source: ts.SourceFile,
  node: ts.Node,
): LifecycleViolation[] {
  const violations = ts.isCallExpression(node) ? callViolations(checker, source, node) : [];
  if (isForgedTransition(checker, source, node)) {
    const site = { source, node, method: "assertion" };
    violations.push(
      violationAt(
        site,
        "<forged-transition>",
        "LifecycleWrite must be produced by buildTransition",
      ),
    );
  }
  return violations;
}

function sourceViolations(checker: ts.TypeChecker, source: ts.SourceFile): LifecycleViolation[] {
  const violations: LifecycleViolation[] = [];
  const visit = (node: ts.Node): void => {
    violations.push(...nodeViolations(checker, source, node));
    ts.forEachChild(node, visit);
  };
  visit(source);
  return violations;
}

export function analyzeLifecycleWrites(
  program: ts.Program,
  sources: readonly ts.SourceFile[],
): LifecycleViolation[] {
  const checker = program.getTypeChecker();
  return sources.flatMap((source) => sourceViolations(checker, source));
}
