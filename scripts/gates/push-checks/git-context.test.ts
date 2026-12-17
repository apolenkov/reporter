import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { describe, expect, test } from "vitest";

import { readChangedFiles, readFileReadingTests, resolveCommit, runGit } from "./git-context.ts";
import { decidePushRefs, parsePushRefs } from "./push-refs.ts";
import { selectPushPlan, type WorkspacePackage } from "./selection.ts";

const GIT_BIN = "/usr/bin/git";
const ZERO = "0".repeat(40);
const OTHER = "b".repeat(40);

const packages: readonly WorkspacePackage[] = [
  {
    name: "@weeklyreport/api",
    dir: "apps/api",
    dependencies: ["@weeklyreport/report-persistence", "@weeklyreport/shared"],
    hasTestScript: true,
    fileReadingTests: [],
  },
  {
    name: "@weeklyreport/web",
    dir: "apps/web",
    dependencies: ["@weeklyreport/api", "@weeklyreport/shared", "@weeklyreport/ui"],
    hasTestScript: true,
    fileReadingTests: [],
  },
  {
    name: "@weeklyreport/report-persistence",
    dir: "packages/report-persistence",
    dependencies: ["@weeklyreport/shared"],
    hasTestScript: true,
    fileReadingTests: [],
  },
  {
    name: "@weeklyreport/shared",
    dir: "packages/shared",
    dependencies: [],
    hasTestScript: true,
    fileReadingTests: [],
  },
  {
    name: "@weeklyreport/ui",
    dir: "packages/ui",
    dependencies: ["react"],
    hasTestScript: false,
    fileReadingTests: [],
  },
];

const git = (root: string, args: readonly string[]): void => {
  const result = spawnSync(GIT_BIN, args, { cwd: root, encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr);
};

const writeFile = (root: string, path: string, content: string): void => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
};

const createRepo = (): { readonly root: string; readonly base: string } => {
  const root = mkdtempSync(join(tmpdir(), "push-checks-git-"));
  git(root, ["init", "-q", "-b", "main"]);
  git(root, ["config", "user.email", "fixture@example.invalid"]);
  git(root, ["config", "user.name", "fixture"]);
  writeFile(root, "packages/shared/src/fixture.ts", "export const fixture = 1;\n");
  writeFile(root, "packages/shared/tsconfig.json", "{}\n");
  writeFile(root, "apps/web/src/keep.ts", "export const keep = true;\n");
  git(root, ["add", "-A"]);
  git(root, ["commit", "-q", "-m", "chore: base"]);
  const base = runGit(root, ["rev-parse", "HEAD"]).stdout;
  runGit(root, ["update-ref", "refs/remotes/origin/main", base]);
  return { root, base };
};

const planFor = (changedFiles: readonly string[]) =>
  selectPushPlan({
    changedFiles,
    existingFiles: changedFiles,
    targetIsMain: false,
    originMainAvailable: true,
    packages,
  });

describe("real Git changed files and selection", () => {
  test("a rename from shared src to web src selects both packages and dependents", () => {
    const { root } = createRepo();
    try {
      git(root, ["checkout", "-q", "-b", "rename-src"]);
      mkdirSync(join(root, "apps/web/src"), { recursive: true });
      renameSync(
        join(root, "packages/shared/src/fixture.ts"),
        join(root, "apps/web/src/fixture.ts"),
      );
      git(root, ["add", "-A"]);
      git(root, ["commit", "-q", "-m", "refactor(shared): move fixture"]);
      const changed = readChangedFiles(root, "origin/main");
      expect(changed.ok).toBe(true);
      expect([...changed.files].sort()).toEqual([
        "apps/web/src/fixture.ts",
        "packages/shared/src/fixture.ts",
      ]);
      const plan = planFor(changed.files);
      expect(plan.kind).toBe("fast");
      if (plan.kind !== "fast") return;
      expect(plan.affectedPackages).toEqual([
        "@weeklyreport/api",
        "@weeklyreport/web",
        "@weeklyreport/report-persistence",
        "@weeklyreport/shared",
      ]);
      expect(plan.directPackages).toEqual(["@weeklyreport/web", "@weeklyreport/shared"]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("tests and helpers that open files are found, production modules are not", () => {
    const { root } = createRepo();
    try {
      const reader = 'import { readFileSync } from "node:fs";\nexport const read = readFileSync;\n';
      writeFile(root, "apps/web/src/styles/app.css", "html { scroll-padding: 5rem; }\n");
      writeFile(root, "apps/web/src/styles/app.scroll-padding.test.ts", reader);
      writeFile(root, "apps/web/src/test-utils/style source.ts", reader.replaceAll('"', "'"));
      writeFile(root, "apps/web/src/lib/logger.ts", reader);
      writeFile(root, "apps/web/src/lib/plain.test.ts", "export const plain = true;\n");
      git(root, ["add", "-A"]);
      expect([...readFileReadingTests(root, "apps/web")].toSorted()).toEqual([
        "src/styles/app.scroll-padding.test.ts",
        "src/test-utils/style source.ts",
      ]);
      expect(readFileReadingTests(root, "packages/shared")).toEqual([]);
      expect(() => readFileReadingTests(join(root, "missing"), "apps/web")).toThrow();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("a renamed configuration file still forces the full set", () => {
    const { root } = createRepo();
    try {
      git(root, ["checkout", "-q", "-b", "rename-config"]);
      renameSync(
        join(root, "packages/shared/tsconfig.json"),
        join(root, "packages/shared/tsconfig.build.json"),
      );
      git(root, ["add", "-A"]);
      git(root, ["commit", "-q", "-m", "chore(shared): rename config"]);
      const changed = readChangedFiles(root, "origin/main");
      expect([...changed.files].sort()).toEqual([
        "packages/shared/tsconfig.build.json",
        "packages/shared/tsconfig.json",
      ]);
      const plan = planFor(changed.files);
      expect(plan.kind).toBe("full");
      if (plan.kind !== "full") return;
      expect(plan.reason).toContain("packages/shared/tsconfig.json");
      expect(plan.reason).toContain("packages/shared/tsconfig.build.json");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("package configs and OpenSpec specs force the full set through real Git", () => {
    const { root } = createRepo();
    try {
      git(root, ["checkout", "-q", "-b", "config-paths"]);
      const paths = [
        "apps/web/next.config.ts",
        "apps/web/postcss.config.json",
        "apps/api/stryker.config.json",
        "openspec/specs/ci-merge-gate/spec.md",
      ];
      for (const [index, path] of paths.entries()) {
        writeFile(root, path, `fixture ${String(index)}\n`);
      }
      git(root, ["add", "-A"]);
      git(root, ["commit", "-q", "-m", "chore: config paths"]);
      const changed = readChangedFiles(root, "origin/main");
      expect([...changed.files].sort()).toEqual([...paths].sort());
      const plan = planFor(changed.files);
      expect(plan.kind).toBe("full");
      if (plan.kind !== "full") return;
      for (const path of paths) expect(plan.reason).toContain(path);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("NUL parsing keeps paths without trimming spaces", () => {
    const { root } = createRepo();
    try {
      git(root, ["checkout", "-q", "-b", "space-path"]);
      const path = "apps/web/src/trailing-space.ts ";
      writeFile(root, path, "export const spaced = true;\n");
      git(root, ["add", "-A"]);
      git(root, ["commit", "-q", "-m", "chore(web): add spaced path"]);
      const changed = readChangedFiles(root, "origin/main");
      expect(changed.files).toEqual([path]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("real HEAD, annotated tag dereference, mismatch, deletion, and main plan", () => {
    const { root } = createRepo();
    try {
      const head = runGit(root, ["rev-parse", "HEAD"]).stdout;
      const matching = parsePushRefs(`refs/heads/topic ${head} refs/heads/topic ${ZERO}\n`);
      expect(decidePushRefs(matching.refs, head, (sha) => resolveCommit(root, sha))).toEqual({
        kind: "checks",
        targetIsMain: false,
      });

      const mismatchLines = parsePushRefs(
        `refs/heads/one ${head} refs/heads/one ${ZERO}\nrefs/heads/two ${OTHER} refs/heads/two ${ZERO}\n`,
      );
      const mismatch = decidePushRefs(mismatchLines.refs, head, (sha) => resolveCommit(root, sha));
      expect(mismatch.kind).toBe("reject");
      expect(mismatch.reason).toBe(
        `checked tree is ${head}, pushed commit is ${OTHER}; check out the branch first`,
      );

      const deletion = parsePushRefs(`refs/heads/old ${ZERO} refs/heads/old ${head}\n`);
      expect(decidePushRefs(deletion.refs, head, (sha) => resolveCommit(root, sha))).toEqual({
        kind: "deletions-only",
        targetIsMain: false,
      });

      git(root, ["tag", "-a", "-m", "annotated", "v1", head]);
      const tagSha = runGit(root, ["rev-parse", "refs/tags/v1"]).stdout;
      expect(tagSha).not.toBe(head);
      expect(resolveCommit(root, tagSha)).toBe(head);
      const tagRef = parsePushRefs(`refs/tags/v1 ${tagSha} refs/tags/v1 ${ZERO}\n`);
      expect(decidePushRefs(tagRef.refs, head, (sha) => resolveCommit(root, sha))).toEqual({
        kind: "checks",
        targetIsMain: false,
      });

      const mainPlan = selectPushPlan({
        changedFiles: [],
        existingFiles: [],
        targetIsMain: true,
        originMainAvailable: true,
        packages,
      });
      expect(mainPlan).toEqual({ kind: "full", reason: "push targets main" });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
