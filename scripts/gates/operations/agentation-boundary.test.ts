import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { test } from "vitest";

// ADR 0029: Agentation is a development-only feedback channel. The runtime
// guards live in the web widget and the API ingress and have their own unit
// tests; this file keeps the boundary visible in the repository layout.

const FEATURE_DIRECTORY = "apps/web/src/features/product-feedback/";
const AGENTATION_PACKAGES: readonly string[] = ["agentation", "agentation-mcp"];
const RUNTIME_DEPENDENCY_FIELDS = [
  "dependencies",
  "optionalDependencies",
  "peerDependencies",
] as const;
const ENABLEMENT_FLAGS = [
  "PRODUCT_FEEDBACK_ENABLED",
  "NEXT_PUBLIC_PRODUCT_FEEDBACK_ENABLED",
  "WR_NEXT_PUBLIC_PRODUCT_FEEDBACK_ENABLED",
] as const;

function trackedFiles(...pathspecs: readonly string[]): readonly string[] {
  // A hook can export GIT_DIR and friends; the lookup must use this checkout.
  const environment = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")),
  );
  return execFileSync("/usr/bin/git", ["ls-files", "-z", "--", ...pathspecs], {
    encoding: "utf8",
    env: environment,
  })
    .split("\0")
    .filter((path) => path !== "");
}

const read = (path: string): string => readFileSync(resolve(path), "utf8");

interface PackageManifest {
  readonly dependencies?: Readonly<Record<string, string>>;
  readonly optionalDependencies?: Readonly<Record<string, string>>;
  readonly peerDependencies?: Readonly<Record<string, string>>;
  readonly devDependencies?: Readonly<Record<string, string>>;
}

function collectDevelopmentDependency(
  path: string,
  manifest: PackageManifest,
  declared: Set<string>,
): void {
  for (const name of Object.keys(manifest.devDependencies ?? {})) {
    if (AGENTATION_PACKAGES.includes(name)) {
      declared.add(`${path}:${name}`);
    }
  }
}

test("the Agentation packages are development dependencies only", () => {
  const manifests = trackedFiles("package.json", "**/package.json");
  const declaredAsDevelopment = new Set<string>();
  for (const path of manifests) {
    const manifest = JSON.parse(read(path)) as PackageManifest;
    const checks = RUNTIME_DEPENDENCY_FIELDS.flatMap((field) =>
      AGENTATION_PACKAGES.map((name) => ({ field, name })),
    );
    for (const { field, name } of checks) {
      assert.equal(
        manifest[field]?.[name],
        undefined,
        `${path}: ${name} must not be listed under ${field}`,
      );
    }
    collectDevelopmentDependency(path, manifest, declaredAsDevelopment);
  }
  assert.deepEqual([...declaredAsDevelopment].toSorted(), [
    "apps/web/package.json:agentation",
    "package.json:agentation-mcp",
  ]);
});

test("only the product feedback feature imports the Agentation package", () => {
  const importsPackage =
    /(?:from|import|require)\s*(?:\(\s*)?["']agentation(?:-mcp)?(?:\/[^"']*)?["']/u;
  const importers = trackedFiles("apps", "packages", "scripts", "e2e", "prisma")
    .filter((path) => /\.(?:ts|tsx|mts|cts|js|mjs|cjs)$/u.test(path))
    .filter((path) => importsPackage.test(read(path)));
  assert.ok(importers.length > 0, "the widget must import the package");
  const outside = importers.filter((path) => !path.startsWith(FEATURE_DIRECTORY));
  assert.deepEqual(outside, []);
});

test("every deployment file keeps product feedback switched off", () => {
  const assignment = new RegExp(
    String.raw`(?:${ENABLEMENT_FLAGS.join("|")})["']?\s*[:=]\s*["']?([A-Za-z]+)`,
    "gu",
  );
  const files = trackedFiles("deploy", "Dockerfile.api", "Dockerfile.web", ".gitlab-ci.yml");
  const assigned: { path: string; value: string }[] = [];
  for (const path of files) {
    for (const match of read(path).matchAll(assignment)) {
      assigned.push({ path, value: match[1] ?? "" });
    }
  }
  assert.ok(assigned.length > 0, "deployment files must set the flags");
  assert.deepEqual(
    assigned.filter(({ value }) => value !== "false"),
    [],
  );
});

test("Agentation loads the patched workspace Zod and initializes its tool schemas", () => {
  const fromRoot = createRequire(resolve("package.json"));
  const fromBridge = createRequire(fromRoot.resolve("agentation-mcp"));
  const fromShared = createRequire(resolve("packages/shared/package.json"));
  assert.equal(fromBridge.resolve("zod"), fromShared.resolve("zod"));
  const bridge = fromRoot("agentation-mcp") as { startMcpServer: unknown };
  assert.equal(typeof bridge.startMcpServer, "function");
});
