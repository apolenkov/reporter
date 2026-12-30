import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { describe, expect, test } from "vitest";

import {
  assertOutgoingWorktree,
  presentFiles,
  readChangedFiles,
  resolveCommit,
  runGit,
} from "./git-context.ts";
import { decidePushRefs, parsePushRefs } from "./push-refs.ts";

const GIT_BIN = "/usr/bin/git";
const ZERO = "0".repeat(40);
const OTHER = "b".repeat(40);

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

describe("real Git changed files and selection", () => {
  test("a rename lists the old and the new path", () => {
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
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("a renamed configuration file lists both names", () => {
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
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("added configuration and specification files are listed", () => {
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
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("only regular files of the tree go to format and linters", () => {
    const { root } = createRepo();
    try {
      symlinkSync("keep.ts", join(root, "apps/web/src/link.ts"));
      const files = [
        "apps/web/src/keep.ts",
        "apps/web/src/link.ts",
        "apps/web/src/gone.ts",
        "apps",
      ];
      expect(presentFiles(root, files)).toEqual(["apps/web/src/keep.ts"]);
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

  test("real HEAD, annotated tag dereference, mismatch and deletion", () => {
    const { root } = createRepo();
    try {
      const head = runGit(root, ["rev-parse", "HEAD"]).stdout;
      const matching = parsePushRefs(`refs/heads/topic ${head} refs/heads/topic ${ZERO}\n`);
      expect(decidePushRefs(matching.refs, head, (sha) => resolveCommit(root, sha))).toEqual({
        kind: "checks",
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
      });

      git(root, ["tag", "-a", "-m", "annotated", "v1", head]);
      const tagSha = runGit(root, ["rev-parse", "refs/tags/v1"]).stdout;
      expect(tagSha).not.toBe(head);
      expect(resolveCommit(root, tagSha)).toBe(head);
      const tagRef = parsePushRefs(`refs/tags/v1 ${tagSha} refs/tags/v1 ${ZERO}\n`);
      expect(decidePushRefs(tagRef.refs, head, (sha) => resolveCommit(root, sha))).toEqual({
        kind: "checks",
      });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

const CHECK_PUSH = resolve("scripts/gates/push-checks/check-push.ts");
const CHANGED_FILE = "packages/shared/src/fixture.ts";

// Isolate the admission gate from the expensive lint/Prisma steps. The actual
// check:push entrypoint still reads real Git state and invokes its selected steps.
function prepareCliFixture(root: string): string {
  for (const name of ["push-checks/commit-identity.ts", "secret-scan.ts"]) {
    writeFile(root, `scripts/gates/${name}`, "process.exitCode = 0;\n");
  }
  git(root, ["add", "-A"]);
  git(root, ["commit", "-q", "-m", "chore: fixture check commands"]);
  git(root, ["update-ref", "refs/remotes/origin/main", "HEAD"]);
  writeFile(root, CHANGED_FILE, "export const fixture = ;\n");
  git(root, ["add", CHANGED_FILE]);
  git(root, ["commit", "-q", "-m", "chore: committed source"]);
  return runGit(root, ["rev-parse", "HEAD"]).stdout;
}

function runFixturePush(root: string, bin: string, commit: string) {
  return spawnSync(
    process.execPath,
    [CHECK_PUSH, "--push-refs", `refs/heads/main ${commit} refs/heads/main ${ZERO}`],
    {
      cwd: root,
      env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? ""}` },
      encoding: "utf8",
    },
  );
}

describe("outgoing commit admission", () => {
  test.each([
    [
      "deleted tracked source",
      (root: string) => {
        rmSync(join(root, CHANGED_FILE));
      },
      "working files differ",
    ],
    [
      "corrected only in the worktree",
      (root: string) => {
        writeFile(root, CHANGED_FILE, "export const fixture = 1;\n");
      },
      "working files differ",
    ],
    [
      "staged source",
      (root: string) => {
        writeFile(root, CHANGED_FILE, "export const fixture = 1;\n");
        git(root, ["add", CHANGED_FILE]);
      },
      "index differs",
    ],
    [
      "assume-unchanged",
      (root: string) => {
        git(root, ["update-index", "--assume-unchanged", CHANGED_FILE]);
        writeFile(root, CHANGED_FILE, "export const fixture = 1;\n");
      },
      "assume-unchanged or skip-worktree",
    ],
    [
      "skip-worktree",
      (root: string) => {
        git(root, ["update-index", "--skip-worktree", CHANGED_FILE]);
        writeFile(root, CHANGED_FILE, "export const fixture = 1;\n");
      },
      "assume-unchanged or skip-worktree",
    ],
    [
      "locally ignored source",
      (root: string) => {
        writeFile(root, ".git/info/exclude", "packages/shared/src/ignored.ts\n");
        writeFile(root, "packages/shared/src/ignored.ts", "export const hidden = true;\n");
      },
      "ignored source inputs differ",
    ],
    [
      "locally ignored script",
      (root: string) => {
        writeFile(root, ".git/info/exclude", "scripts/.hidden.ts\n");
        writeFile(root, "scripts/.hidden.ts", "export const hidden = true;\n");
      },
      "ignored source inputs differ",
    ],
    [
      "locally ignored web root file",
      (root: string) => {
        writeFile(root, ".git/info/exclude", "apps/web/.hidden.config.ts\n");
        writeFile(root, "apps/web/.hidden.config.ts", "export const hidden = true;\n");
      },
      "ignored source inputs differ",
    ],
    [
      "edited Next declarations",
      (root: string) => {
        writeFile(root, ".git/info/exclude", "apps/web/next-env.d.ts\n");
        writeFile(root, "apps/web/next-env.d.ts", "declare const injected: string;\n");
      },
      "ignored source inputs differ",
    ],
    // Table-driven cases: each mutation changes only the fixture tree or index.
  ] as const)("refuses %s before running steps", (_name, mutate, message) => {
    const { root } = createRepo();
    const bin = mkdtempSync(join(tmpdir(), "push-checks-bin-"));
    try {
      writeFileSync(join(bin, "pnpm"), "#!/bin/sh\nexit 0\n", { mode: 0o700 });
      const commit = prepareCliFixture(root);
      assertOutgoingWorktree(root, commit);
      mutate(root);
      const result = runFixturePush(root, bin, commit);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(message);
      expect(result.stdout).not.toContain("[start]");
    } finally {
      rmSync(bin, { recursive: true, force: true });
      rmSync(root, { recursive: true, force: true });
    }
  });

  test.each([".next", ".next-docker-dev", ".next-lane_a", ".next-lane_b/dev"])(
    "Finder metadata and generated files for %s do not stop the push",
    (dist) => {
      const { root } = createRepo();
      try {
        const head = runGit(root, ["rev-parse", "HEAD"]).stdout;
        writeFile(root, ".git/info/exclude", "apps/web/next-env.d.ts\n*.tsbuildinfo\n");
        writeFile(
          root,
          "apps/web/next-env.d.ts",
          `/// <reference types="next" />
/// <reference types="next/image-types/global" />
import "./${dist}/types/routes.d.ts";
import "./${dist}/types/root-params.d.ts";

// NOTE: This file should not be edited
// see https://nextjs.org/docs/app/api-reference/config/typescript for more information.
`,
        );
        for (const path of [
          ".DS_Store",
          "scripts/.DS_Store",
          "apps/web/.DS_Store",
          "apps/web/src/.DS_Store",
          "apps/web/tsconfig.tsbuildinfo",
        ]) {
          writeFile(root, path, "local\n");
        }
        expect(() => {
          assertOutgoingWorktree(root, head);
        }).not.toThrow();
        const declaration = join(root, "apps/web/next-env.d.ts");
        const generated = join(root, ".git/generated.d.ts");
        renameSync(declaration, generated);
        symlinkSync(generated, declaration);
        expect(() => {
          assertOutgoingWorktree(root, head);
        }).toThrow("ignored source inputs differ");
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    },
  );

  test("browser dependencies leave ignored script sources visible to the gate", () => {
    const { root } = createRepo();
    try {
      const head = runGit(root, ["rev-parse", "HEAD"]).stdout;
      writeFile(root, ".git/info/exclude", "node_modules/\n.hidden.ts\n");
      writeFile(root, "scripts/tools/browser/node_modules/pkg/index.js", "installed\n");
      expect(() => {
        assertOutgoingWorktree(root, head);
      }).not.toThrow();
      writeFile(root, "scripts/tools/browser/.hidden.ts", "export const hidden = true;\n");
      expect(() => {
        assertOutgoingWorktree(root, head);
      }).toThrow("ignored source inputs differ");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("ignored build output and dependencies of the web app do not stop the push", () => {
    const { root } = createRepo();
    try {
      const head = runGit(root, ["rev-parse", "HEAD"]).stdout;
      writeFile(root, ".git/info/exclude", ".next/\nnode_modules/\n");
      writeFile(root, "apps/web/.next/server/page.js", "built\n");
      writeFile(root, "apps/web/node_modules/pkg/index.js", "installed\n");
      expect(() => {
        assertOutgoingWorktree(root, head);
      }).not.toThrow();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("refuses a tracked file changed while a step was running", () => {
    const { root } = createRepo();
    const bin = mkdtempSync(join(tmpdir(), "push-checks-bin-"));
    try {
      writeFileSync(
        join(bin, "pnpm"),
        `#!/bin/sh\necho changed > "${join(root, CHANGED_FILE)}"\n`,
        {
          mode: 0o700,
        },
      );
      const commit = prepareCliFixture(root);
      const result = runFixturePush(root, bin, commit);
      expect(result.status).toBe(1);
      expect(result.stdout).toContain("[start] lint:changed");
      expect(result.stderr).toContain("working files differ");
    } finally {
      rmSync(bin, { recursive: true, force: true });
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("a clean matching commit still runs the selected steps", () => {
    const { root } = createRepo();
    const bin = mkdtempSync(join(tmpdir(), "push-checks-bin-"));
    try {
      writeFileSync(join(bin, "pnpm"), "#!/bin/sh\nexit 0\n", { mode: 0o700 });
      const commit = prepareCliFixture(root);
      const result = runFixturePush(root, bin, commit);
      expect(result.status).toBe(0);
      expect(result.stdout).toContain(`working files and index match ${commit}`);
      expect(result.stdout).toContain("[start] lint:changed");
    } finally {
      rmSync(bin, { recursive: true, force: true });
      rmSync(root, { recursive: true, force: true });
    }
  });
});
