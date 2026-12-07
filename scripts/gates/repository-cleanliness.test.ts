import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  assertRepositoryClean,
  inventoryRepository,
  validateDependencyIntegrity,
  validateInventory,
  validateOpenSpecIndex,
} from "./repository-cleanliness.ts";

const execFileAsync = promisify(execFile);
const roots: string[] = [];

// Git hooks export GIT_DIR, GIT_INDEX_FILE and friends. The temporary
// repositories below must never inherit that target.
function clearHookGitEnvironment(): void {
  for (const key of Object.keys(process.env)) {
    if (key.startsWith("GIT_")) vi.stubEnv(key, undefined);
  }
}

async function repository(): Promise<string> {
  clearHookGitEnvironment();
  const root = await mkdtemp(join(tmpdir(), "weeklyreport-clean-"));
  roots.push(root);
  await execFileAsync("git", ["init", "-q", "-b", "main"], { cwd: root });
  await execFileAsync("git", ["config", "user.email", "test@example.com"], {
    cwd: root,
  });
  await execFileAsync("git", ["config", "user.name", "Test"], { cwd: root });
  return root;
}

afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  );
});

describe("repository cleanliness", () => {
  it("is not redirected by GIT_ variables that a hook exports", async () => {
    vi.stubEnv("GIT_DIR", join(tmpdir(), "weeklyreport-clean-wrong-target"));
    vi.stubEnv(
      "GIT_INDEX_FILE",
      join(tmpdir(), "weeklyreport-clean-wrong-index"),
    );
    const root = await repository();
    await writeFile(join(root, "note.txt"), "note");
    await execFileAsync("git", ["add", "."], { cwd: root });
    expect(validateInventory(await inventoryRepository(root))).toEqual([]);
    await expect(readFile(join(root, ".git/HEAD"), "utf8")).resolves.toContain(
      "main",
    );
  });

  it("detects tracked OpenSpec archive and deferred topology", async () => {
    const root = await repository();
    await mkdir(join(root, "openspec/changes/archive"), { recursive: true });
    await mkdir(join(root, "openspec/deferred"), { recursive: true });
    await writeFile(join(root, "openspec/changes/archive/old.md"), "old");
    await writeFile(join(root, "openspec/deferred/old.md"), "old");
    await execFileAsync("git", ["add", "."], { cwd: root });
    expect(validateInventory(await inventoryRepository(root))).toEqual([
      "tracked: openspec/changes/archive/old.md",
      "tracked: openspec/deferred/old.md",
    ]);
  });

  it("distinguishes forbidden untracked and ignored artifacts", async () => {
    const root = await repository();
    await writeFile(
      join(root, ".gitignore"),
      "ignored/**\n.cache/**\n.env\nnode_modules/\n.next-docker-dev/\napps/web/next-env.d.ts\n",
    );
    await mkdir(join(root, "browser-harness"), { recursive: true });
    await writeFile(join(root, "browser-harness/run.json"), "{}");
    await mkdir(join(root, "ignored"), { recursive: true });
    await writeFile(join(root, "ignored/HANDOFF-test.md"), "handoff");
    await writeFile(join(root, "junk.tmp"), "junk");
    await mkdir(join(root, ".cache"), { recursive: true });
    await writeFile(join(root, ".cache/junk"), "junk");
    await writeFile(join(root, ".env"), "LOCAL_ONLY=true");
    await mkdir(join(root, "node_modules/pkg"), { recursive: true });
    await mkdir(join(root, ".next-docker-dev/cache"), { recursive: true });
    await mkdir(join(root, "apps/web"), { recursive: true });
    await writeFile(join(root, ".next-docker-dev/cache/build"), "generated");
    await writeFile(join(root, "apps/web/next-env.d.ts"), "generated");
    await execFileAsync("git", ["add", ".gitignore"], { cwd: root });
    const inventory = await inventoryRepository(root);
    expect(validateInventory(inventory)).toEqual([
      "ignored: .cache/junk",
      "ignored: ignored/HANDOFF-test.md",
      "untracked: browser-harness/run.json",
      "untracked: junk.tmp",
    ]);
    expect(inventory.ignored).toContain(".env");
    expect(
      inventory.ignored.some((path) => path.startsWith("node_modules/")),
    ).toBe(false);
  });

  it("detects empty directories while allowing stock generated and env trees", async () => {
    const root = await repository();
    await mkdir(join(root, "empty-dir"));
    await mkdir(join(root, ".next/cache"), { recursive: true });
    await mkdir(join(root, ".next-docker-dev/cache"), { recursive: true });
    await mkdir(join(root, ".turbo/cache"), { recursive: true });
    await mkdir(join(root, "dist/assets"), { recursive: true });
    await mkdir(join(root, "coverage/raw"), { recursive: true });
    await mkdir(join(root, "node_modules/pkg"), { recursive: true });
    await writeFile(join(root, ".gitignore"), ".env\n");
    await writeFile(join(root, ".env"), "LOCAL_ONLY=true");
    await expect(assertRepositoryClean(root)).rejects.toThrow(
      "empty: empty-dir",
    );
    expect((await inventoryRepository(root)).emptyDirectories).toEqual([
      "empty-dir",
    ]);
  });

  it("rejects ignored agent and hook installations", async () => {
    const root = await repository();
    await writeFile(join(root, ".gitignore"), ".agents/**\n.husky/_/**\n");
    for (const skill of ["openspec-apply-change", "hand-made"]) {
      await mkdir(join(root, `.agents/skills/${skill}`), { recursive: true });
      await writeFile(join(root, `.agents/skills/${skill}/SKILL.md`), "x");
    }
    await mkdir(join(root, ".husky/_"), { recursive: true });
    await writeFile(join(root, ".husky/_/husky.sh"), "generated");
    await execFileAsync("git", ["add", ".gitignore"], { cwd: root });

    // Generated OpenSpec skills are recreated after cloning; nothing else is.
    expect(validateInventory(await inventoryRepository(root))).toEqual([
      "ignored: .agents/skills/hand-made/SKILL.md",
      "ignored: .husky/_/husky.sh",
    ]);
  });

  it("allows owned local artifacts while keeping Pi configuration tracked", async () => {
    const root = await repository();
    await writeFile(
      join(root, ".gitignore"),
      await readFile(new URL("../../.gitignore", import.meta.url), "utf8"),
    );
    for (const directory of [
      ".worktrees/other-session",
      ".pnpm-store/v3",
      ".logs",
      "apps/api/.logs",
      ".codegraph",
      ".kilo",
      ".superpowers/sdd",
      ".devin",
      ".devin-artifacts",
      "apps/web/.next-lane_a",
      "ci-reports",
      "apps/api/storage/pdf",
      ".pi/skills/openspec-apply-change",
      ".pi/subagents",
      ".pi/prompts",
    ]) {
      await mkdir(join(root, directory, "empty"), { recursive: true });
      await writeFile(
        join(
          root,
          directory,
          directory === ".pi/prompts" ? "opsx-apply.md" : "state",
        ),
        "local",
      );
    }
    await mkdir(join(root, ".pi"), { recursive: true });
    await writeFile(join(root, ".pi/settings.json"), "{}");
    await execFileAsync("git", ["add", ".gitignore", ".pi/settings.json"], {
      cwd: root,
    });
    const inventory = await inventoryRepository(root);
    expect(validateInventory(inventory)).toEqual([]);
    expect(inventory.tracked).toContain(".pi/settings.json");
  });

  it("rejects force-added generated output without rejecting source near names", async () => {
    const root = await repository();
    await writeFile(
      join(root, ".gitignore"),
      "node_modules/\n.next/\n.next-docker-dev/\ndist/\ncoverage/\n.turbo/\n*.tsbuildinfo\n.worktrees/\n.pnpm-store/\n.logs/\nci-reports/\napps/api/storage/\n",
    );
    const generated = [
      "node_modules/generated.js",
      "apps/api/node_modules/generated.js",
      ".next/cache/generated.js",
      "apps/web/.next/cache/generated.js",
      ".next-docker-dev/cache/generated.js",
      "apps/web/.next-docker-dev/cache/generated.js",
      "dist/generated.js",
      "packages/shared/dist/generated.js",
      "coverage/coverage.json",
      "apps/api/coverage/coverage.json",
      ".turbo/cache/generated.js",
      "packages/shared/.turbo/cache/generated.js",
      "build.tsbuildinfo",
      "apps/web/tsconfig.tsbuildinfo",
      ".worktrees/other-session/generated.ts",
      ".pnpm-store/v3/generated.js",
      ".logs/app.log",
      "ci-reports/results.json",
      "apps/api/storage/pdf/job.pdf",
    ];
    const source = [
      ".env.example",
      "docs/current.md",
      "distance/config.ts",
      "src/node_modules-helper.ts",
    ];
    for (const path of [...generated, ...source]) {
      await mkdir(dirname(join(root, path)), { recursive: true });
      await writeFile(join(root, path), "fixture");
    }
    await mkdir(join(root, "apps/web/.next/local"), { recursive: true });
    await writeFile(join(root, "apps/web/.next/local/cache"), "ignored");
    await execFileAsync(
      "git",
      ["add", "-f", ".gitignore", ...generated, ...source],
      { cwd: root },
    );
    const inventory = await inventoryRepository(root);
    expect(validateInventory(inventory)).toEqual(
      generated
        .map((path) => `tracked: ${path}`)
        .sort((left, right) => left.localeCompare(right)),
    );
    expect(inventory.ignored).toContain("apps/web/.next/local/cache");
  });

  it("allows per-machine Pi runtime state and session exports", async () => {
    const root = await repository();
    await writeFile(
      join(root, ".gitignore"),
      ".pi/goals/\n.pi/.goals-pool-snapshot.json\n.pi/pi-goal-x-settings.json\npi-session-*.html\n",
    );
    await mkdir(join(root, ".pi/goals/.locks"), { recursive: true });
    await writeFile(join(root, ".pi/goals/goal_events.jsonl"), "{}\n");
    await writeFile(join(root, ".pi/.goals-pool-snapshot.json"), "{}\n");
    await writeFile(join(root, ".pi/pi-goal-x-settings.json"), "{}\n");
    await writeFile(
      join(root, "pi-session-2026-09-16T21-19-40-299Z_test.html"),
      "<html></html>",
    );
    await execFileAsync("git", ["add", ".gitignore"], { cwd: root });

    expect(validateInventory(await inventoryRepository(root))).toEqual([]);
  });

  it("rejects patchedDependencies declarations and tracked patch files", async () => {
    const root = await repository();
    await mkdir(join(root, "patches"), { recursive: true });
    await mkdir(join(root, "apps/api"), { recursive: true });
    await writeFile(
      join(root, "pnpm-workspace.yaml"),
      "packages:\n  - apps/*\npatchedDependencies:\n  pkg@1.0.0: patches/pkg@1.0.0.patch\n",
    );
    await writeFile(join(root, "patches/pkg@1.0.0.patch"), "patch-body");
    await writeFile(
      join(root, "apps/api/package.json"),
      JSON.stringify({
        name: "api",
        pnpm: { patchedDependencies: { "dep@1.0.0": "patches/d.patch" } },
      }),
    );
    await execFileAsync("git", ["add", "."], { cwd: root });
    const inventory = await inventoryRepository(root);

    expect(validateInventory(inventory)).toEqual([
      "tracked: patches/pkg@1.0.0.patch",
    ]);
    await expect(
      validateDependencyIntegrity(root, inventory.tracked),
    ).resolves.toEqual([
      "dependency-patches: apps/api/package.json",
      "dependency-patches: pnpm-workspace.yaml",
    ]);
    await expect(assertRepositoryClean(root)).rejects.toThrow(
      "dependency-patches: pnpm-workspace.yaml",
    );
  });

  it("rejects quoted and indented patchedDependencies plus .diff files", async () => {
    const quoted = await repository();
    await mkdir(join(quoted, "vendor"), { recursive: true });
    await writeFile(
      join(quoted, "pnpm-workspace.yaml"),
      "packages:\n  - apps/*\n'patchedDependencies':\n  pkg@1.0.0: patches/pkg.patch\n",
    );
    await writeFile(
      join(quoted, "package.json"),
      JSON.stringify({
        name: "root",
        patchedDependencies: { "dep@1.0.0": "patches/d.patch" },
      }),
    );
    await writeFile(join(quoted, "vendor/x.diff"), "diff-body");
    await execFileAsync("git", ["add", "."], { cwd: quoted });
    const quotedInventory = await inventoryRepository(quoted);

    expect(validateInventory(quotedInventory)).toEqual([
      "tracked: vendor/x.diff",
    ]);
    await expect(
      validateDependencyIntegrity(quoted, quotedInventory.tracked),
    ).resolves.toEqual([
      "dependency-patches: package.json",
      "dependency-patches: pnpm-workspace.yaml",
    ]);

    const indented = await repository();
    await writeFile(
      join(indented, "pnpm-workspace.yaml"),
      "  packages:\n    - apps/*\n  patchedDependencies:\n    pkg@1.0.0: patches/pkg.patch\n",
    );
    await execFileAsync("git", ["add", "."], { cwd: indented });
    await expect(
      validateDependencyIntegrity(
        indented,
        (await inventoryRepository(indented)).tracked,
      ),
    ).resolves.toEqual(["dependency-patches: pnpm-workspace.yaml"]);
  });

  it("accepts dependency manifests without patch declarations", async () => {
    const root = await repository();
    await writeFile(
      join(root, "pnpm-workspace.yaml"),
      "packages:\n  - apps/*\noverrides:\n  dep: '>=1 <2'\n",
    );
    await writeFile(join(root, "package.json"), '{"name":"root"}');
    await execFileAsync("git", ["add", "."], { cwd: root });

    await expect(
      validateDependencyIntegrity(
        root,
        (await inventoryRepository(root)).tracked,
      ),
    ).resolves.toEqual([]);
  });

  it("accepts a minimal current repository", async () => {
    const root = await repository();
    await mkdir(join(root, "openspec/specs/current"), { recursive: true });
    await writeFile(join(root, "openspec/specs/current/spec.md"), "current");
    await writeFile(
      join(root, "openspec/specs/README.md"),
      "[current](./current/spec.md)\n",
    );
    await execFileAsync("git", ["add", "."], { cwd: root });
    await expect(assertRepositoryClean(root)).resolves.toBeUndefined();
  });

  it("rejects unindexed, duplicate, and missing OpenSpec entries", async () => {
    const root = await repository();
    await mkdir(join(root, "openspec/specs/current"), { recursive: true });
    await writeFile(join(root, "openspec/specs/current/spec.md"), "current");
    await writeFile(
      join(root, "openspec/specs/README.md"),
      [
        "[missing](./missing/spec.md)",
        "[missing again](./missing/spec.md)",
      ].join("\n"),
    );
    await execFileAsync("git", ["add", "."], { cwd: root });
    const inventory = await inventoryRepository(root);

    await expect(
      validateOpenSpecIndex(root, inventory.tracked),
    ).resolves.toEqual([
      "openspec-index: duplicate missing",
      "openspec-index: missing spec missing",
      "openspec-index: unindexed current",
    ]);
  });
});
