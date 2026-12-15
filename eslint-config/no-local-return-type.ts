import type { Rule } from "eslint";

type AstRecord = Record<string, unknown>;

const SKIPPED_KEYS = new Set(["parent", "loc", "range"]);

function isRecord(value: unknown): value is AstRecord {
  return typeof value === "object" && value !== null;
}

function isUnknownArray(value: unknown): value is readonly unknown[] {
  return Array.isArray(value);
}

function field(node: AstRecord, key: string): unknown {
  return node[key];
}

function pushNode(stack: unknown[], value: unknown): void {
  if (isUnknownArray(value)) {
    for (const item of value) if (isRecord(item)) stack.push(item);
  } else if (isRecord(value)) {
    stack.push(value);
  }
}

function visitNode(stack: unknown[], node: AstRecord, visit: (node: AstRecord) => void): void {
  visit(node);
  for (const key in node) {
    if (!SKIPPED_KEYS.has(key)) pushNode(stack, field(node, key));
  }
}

function forEachNode(root: unknown, visit: (node: AstRecord) => void): void {
  const stack: unknown[] = [root];
  while (stack.length > 0) {
    const current = stack.pop();
    if (isRecord(current)) visitNode(stack, current, visit);
  }
}

function identifierName(value: unknown): string | undefined {
  if (!isRecord(value) || field(value, "type") !== "Identifier") return undefined;
  const name = field(value, "name");
  return typeof name === "string" ? name : undefined;
}

function declarationName(node: AstRecord): string | undefined {
  const type = field(node, "type");
  if (
    type !== "VariableDeclarator" &&
    type !== "FunctionDeclaration" &&
    type !== "ClassDeclaration"
  ) {
    return undefined;
  }
  return identifierName(field(node, "id"));
}

function addDeclaredName(names: Set<string>, node: AstRecord): void {
  const name = declarationName(node);
  if (name !== undefined) names.add(name);
}

function declaredNames(program: unknown): ReadonlySet<string> {
  const names = new Set<string>();
  forEachNode(program, (node) => {
    addDeclaredName(names, node);
  });
  return names;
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

function isSameFileReturnType(node: AstRecord, localNames: ReadonlySet<string>): boolean {
  if (field(node, "type") !== "TSTypeReference") return false;
  if (identifierName(field(node, "typeName")) !== "ReturnType") return false;
  const params = returnTypeArguments(node);
  if (params.length !== 1) return false;
  const name = typeQueryName(params[0]);
  return name !== undefined && localNames.has(name);
}

export const noLocalReturnTypeRule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Forbid ReturnType<typeof f> in return annotations when f is declared in the same file",
    },
    schema: [],
  },
  create(context) {
    return {
      Program(program) {
        const localNames = declaredNames(program);
        const reported = new Set<AstRecord>();
        forEachNode(program, (node) => {
          const returnType = field(node, "returnType");
          if (isRecord(returnType)) {
            forEachNode(field(returnType, "typeAnnotation"), (typeNode) => {
              if (!isSameFileReturnType(typeNode, localNames) || reported.has(typeNode)) return;
              reported.add(typeNode);
              context.report({
                node: typeNode as unknown as Rule.Node,
                message:
                  "Name the return type instead of ReturnType<typeof> a function declared in the same file.",
              });
            });
          }
        });
      },
    };
  },
};
