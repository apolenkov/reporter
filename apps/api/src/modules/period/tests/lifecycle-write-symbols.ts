import ts from "typescript";

export const GOVERNED_FIELDS = new Set([
  "periodState",
  "status",
  "periodStatus",
  "archived",
  "autoPublished",
  "autoArchived",
  "publishedAt",
  "publishedById",
  "reopenedAt",
]);

export function propertyName(node: ts.PropertyName | undefined): string | undefined {
  if (!node) return undefined;
  if (ts.isIdentifier(node) || ts.isStringLiteral(node)) return node.text;
  if (ts.isComputedPropertyName(node) && ts.isStringLiteral(node.expression)) {
    return node.expression.text;
  }
  return undefined;
}

export function unwrap(expression: ts.Expression): ts.Expression {
  if (
    ts.isParenthesizedExpression(expression) ||
    ts.isAsExpression(expression) ||
    ts.isSatisfiesExpression(expression) ||
    ts.isNonNullExpression(expression)
  ) {
    return unwrap(expression.expression);
  }
  return expression;
}

export function resolvedSymbol(checker: ts.TypeChecker, node: ts.Node): ts.Symbol | undefined {
  const symbol = checker.getSymbolAtLocation(node);
  return symbol && (symbol.flags & ts.SymbolFlags.Alias) !== 0
    ? checker.getAliasedSymbol(symbol)
    : symbol;
}

export function declarationExpression(
  checker: ts.TypeChecker,
  expression: ts.Expression,
): ts.Expression | undefined {
  const symbol =
    ts.isIdentifier(expression) && ts.isShorthandPropertyAssignment(expression.parent)
      ? checker.getShorthandAssignmentValueSymbol(expression.parent)
      : resolvedSymbol(checker, expression);
  const declaration = symbol?.valueDeclaration ?? symbol?.declarations?.[0];
  if (!declaration) return undefined;
  if (ts.isVariableDeclaration(declaration)) return declaration.initializer;
  return ts.isPropertyAssignment(declaration) ? declaration.initializer : undefined;
}

export function symbolInitializer(symbol: ts.Symbol | undefined): ts.Expression | undefined {
  const declaration = symbol?.valueDeclaration ?? symbol?.declarations?.[0];
  return declaration && ts.isVariableDeclaration(declaration) ? declaration.initializer : undefined;
}

export function isTransitionCall(checker: ts.TypeChecker, expression: ts.CallExpression): boolean {
  const symbol = resolvedSymbol(checker, expression.expression);
  return (
    symbol?.getName() === "buildTransition" &&
    symbol.declarations?.some((declaration) =>
      declaration.getSourceFile().fileName.endsWith("period-transition.ts"),
    ) === true
  );
}

function collectReturns(body: ts.Block): readonly ts.Expression[] {
  const returns: ts.Expression[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isReturnStatement(node) && node.expression) {
      returns.push(node.expression);
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(body);
  return returns;
}

function functionValueReturns(value: ts.Expression | undefined): readonly ts.Expression[] {
  if (!value || !(ts.isArrowFunction(value) || ts.isFunctionExpression(value))) return [];
  const { body } = value;
  return ts.isExpression(body) ? [body] : collectReturns(body);
}

function declaredReturns(declaration: ts.Declaration): readonly ts.Expression[] {
  if (ts.isFunctionDeclaration(declaration) || ts.isMethodDeclaration(declaration)) {
    return declaration.body ? collectReturns(declaration.body) : [];
  }
  return ts.isVariableDeclaration(declaration) ? functionValueReturns(declaration.initializer) : [];
}

export function returnedExpressions(
  checker: ts.TypeChecker,
  call: ts.CallExpression,
): readonly ts.Expression[] {
  const symbol = resolvedSymbol(checker, call.expression);
  return (symbol?.declarations ?? []).flatMap(declaredReturns);
}
