import type { Rule, Scope, SourceCode } from "eslint";

type AstRecord = Record<string, unknown>;

function isRecord(value: unknown): value is AstRecord {
  return typeof value === "object" && value !== null;
}

function isUnknownArray(value: unknown): value is readonly unknown[] {
  return Array.isArray(value);
}

function field(node: AstRecord, key: string): unknown {
  return node[key];
}

function identifierName(value: unknown): string | undefined {
  if (!isRecord(value) || field(value, "type") !== "Identifier") return undefined;
  const name = field(value, "name");
  return typeof name === "string" ? name : undefined;
}

function returnTypeArguments(node: AstRecord): readonly unknown[] {
  const typeArguments = field(node, "typeArguments");
  if (!isRecord(typeArguments)) return [];
  const params = field(typeArguments, "params");
  return isUnknownArray(params) ? params : [];
}

function typeQueryName(value: unknown): string | undefined {
  if (!isRecord(value) || field(value, "type") !== "TSTypeQuery") return undefined;
  return identifierName(field(value, "exprName"));
}

function referencedName(node: Rule.Node): string | undefined {
  if (!isRecord(node)) return undefined;
  if (field(node, "type") !== "TSTypeReference") return undefined;
  if (identifierName(field(node, "typeName")) !== "ReturnType") return undefined;
  const params = returnTypeArguments(node);
  if (params.length !== 1) return undefined;
  return typeQueryName(params[0]);
}

function nodeRange(node: AstRecord): readonly [number, number] | undefined {
  const range = field(node, "range");
  if (!isUnknownArray(range) || range.length !== 2) return undefined;
  const [start, end] = range;
  if (typeof start !== "number" || typeof end !== "number") return undefined;
  return [start, end];
}

function rangeContains(range: readonly [number, number], start: number, end: number): boolean {
  return range[0] <= start && end <= range[1];
}

function isReturnAnnotationOrAliasAncestor(
  ancestor: AstRecord,
  start: number,
  end: number,
): boolean {
  if (field(ancestor, "type") === "TSTypeAliasDeclaration") return true;
  const returnType = field(ancestor, "returnType");
  if (!isRecord(returnType)) return false;
  const returnTypeRange = nodeRange(returnType);
  return returnTypeRange !== undefined && rangeContains(returnTypeRange, start, end);
}

function isInReturnAnnotationOrAlias(node: Rule.Node, sourceCode: SourceCode): boolean {
  const [start, end] = sourceCode.getRange(node);
  return sourceCode
    .getAncestors(node)
    .some(
      (ancestor) => isRecord(ancestor) && isReturnAnnotationOrAliasAncestor(ancestor, start, end),
    );
}

function resolveVariable(scope: Scope.Scope | null, name: string): Scope.Variable | undefined {
  if (scope === null) return undefined;
  const variable = scope.set.get(name);
  if (variable !== undefined) return variable;
  return resolveVariable(scope.upper, name);
}

function isLocalDeclaration(variable: Scope.Variable): boolean {
  return variable.defs.some(
    (definition) =>
      definition.type === "Variable" ||
      definition.type === "FunctionName" ||
      definition.type === "ClassName",
  );
}

export const noLocalReturnTypeRule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Forbid ReturnType<typeof f> in return annotations or aliases when f is declared in the same file",
    },
    schema: [],
  },
  create(context) {
    const sourceCode = context.sourceCode;
    return {
      TSTypeReference(node: Rule.Node) {
        const name = referencedName(node);
        if (name === undefined) return;
        if (!isInReturnAnnotationOrAlias(node, sourceCode)) return;
        const variable = resolveVariable(sourceCode.getScope(node), name);
        if (variable === undefined || !isLocalDeclaration(variable)) return;
        context.report({
          node,
          message:
            "Name the return type instead of ReturnType<typeof> a function declared in the same file.",
        });
      },
    };
  },
};
