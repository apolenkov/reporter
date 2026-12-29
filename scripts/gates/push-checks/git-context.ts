import { spawnSync } from "node:child_process";
import { lstatSync, realpathSync } from "node:fs";
import { basename, join } from "node:path";

import { compareTrackedContents, readStableRegularFile } from "./worktree/content.ts";

export interface GitResult {
  readonly ok: boolean;
  readonly stdout: string;
  readonly stderr: string;
}

export interface ChangedFilesResult {
  readonly ok: boolean;
  readonly files: readonly string[];
  readonly error?: string;
}

const GIT_BIN = "/usr/bin/git";
const GIT_PATH_BUFFER = 16_777_216;
const NO_REPLACE_OBJECTS = "--no-replace-objects";

export const runGit = (root: string, args: readonly string[]): GitResult => {
  const result = spawnSync(GIT_BIN, [NO_REPLACE_OBJECTS, "-C", root, ...args], {
    encoding: "utf8",
  });
  return {
    ok: result.status === 0,
    stdout: result.stdout.trim(),
    stderr: result.stderr.trim(),
  };
};

export const findRoot = (): string => {
  const result = spawnSync(GIT_BIN, ["rev-parse", "--show-toplevel"], { encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr.trim());
  return result.stdout.trim();
};

export const readChangedFiles = (
  root: string,
  baseRef: string,
  commit = "HEAD",
): ChangedFilesResult => {
  const result = spawnSync(
    GIT_BIN,
    [
      NO_REPLACE_OBJECTS,
      "-C",
      root,
      "diff",
      "--no-renames",
      "--name-only",
      "-z",
      `${baseRef}...${commit}`,
    ],
    { encoding: "utf8" },
  );
  if (result.status !== 0) {
    return { ok: false, files: [], error: result.stderr.trim() || "git diff failed" };
  }
  return { ok: true, files: result.stdout.split("\0").filter((path) => path.length > 0) };
};

export const resolveCommit = (root: string, revision: string): string | undefined => {
  const result = runGit(root, ["rev-parse", "--verify", "--quiet", `${revision}^{commit}`]);
  return result.ok ? result.stdout : undefined;
};

/** Deleted files and symbolic links have nothing to format or lint. */
export const presentFiles = (root: string, files: readonly string[]): readonly string[] =>
  files.filter((path) => lstatSync(join(root, path), { throwIfNoEntry: false })?.isFile() === true);

// NUL-delimited paths cannot be trimmed: a trailing space may be part of the filename.
const gitPaths = (root: string, args: readonly string[]): readonly string[] => {
  const result = spawnSync(GIT_BIN, [NO_REPLACE_OBJECTS, "-C", root, ...args], {
    encoding: "utf8",
    maxBuffer: GIT_PATH_BUFFER,
  });
  if (result.status !== 0) throw new Error(result.stderr.trim() || "cannot inspect Git paths");
  return result.stdout.split("\0").filter((entry) => entry.length > 0);
};

const rejectPaths = (paths: readonly string[], reason: string): void => {
  if (paths.length > 0) throw new Error(`${reason}: ${paths.join(", ")}`);
};

// tsc reads next-env.d.ts. Accept only the Next generator's build and dev output.
const generatedNextEnv = `/// <reference types="next" />
/// <reference types="next/image-types/global" />
import "./.next/types/routes.d.ts";
import "./.next/types/root-params.d.ts";

// NOTE: This file should not be edited
// see https://nextjs.org/docs/app/api-reference/config/typescript for more information.
`;

function isGeneratedNextEnv(root: string, path: string): boolean {
  try {
    const file = readStableRegularFile(join(realpathSync(root), path));
    if (file === undefined) return false;
    const source = file.bytes.toString("utf8").replaceAll("\r\n", "\n");
    const dist =
      /import "\.\/(\.next(?:-docker-dev|-lane_[A-Za-z0-9_-]+)?(?:\/dev)?)\/types\/routes\.d\.ts";/u.exec(
        source,
      )?.[1];
    return dist !== undefined && source === generatedNextEnv.replaceAll(".next/", `${dist}/`);
  } catch {
    return false;
  }
}

const isDisposable = (root: string, path: string): boolean =>
  basename(path) === ".DS_Store" ||
  (path === "apps/web/next-env.d.ts" && isGeneratedNextEnv(root, path)) ||
  path.endsWith(".tsbuildinfo");

const untrackedInputs = (root: string, args: readonly string[]): readonly string[] =>
  gitPaths(root, [...args, ":(exclude,glob)**/node_modules/**"]).filter(
    (path) => !isDisposable(root, path),
  );

const rejectUntrackedInputs = (root: string): void => {
  rejectPaths(
    untrackedInputs(root, ["ls-files", "--others", "--exclude-standard", "-z", "--"]),
    "untracked files differ from the outgoing commit",
  );
  // Local excludes can hide a source file that still affects the package checks.
  const ignoredInputs = untrackedInputs(root, [
    "ls-files",
    "--others",
    "--ignored",
    "--exclude-standard",
    "-z",
    "--",
    "apps/api/src",
    "apps/web/src",
    // Only the root files: build output and dependencies live in subdirectories.
    ":(glob)apps/web/*",
    "scripts",
    ":(glob)packages/*/src/**",
    "prisma",
    "e2e",
  ]);
  rejectPaths(ignoredInputs, "ignored source inputs differ from the outgoing commit");
};

/** Match the exact outgoing commit, not the index or Git's working-tree stat cache. */
export const assertOutgoingWorktree = (root: string, commit: string): void => {
  if (resolveCommit(root, "HEAD") !== commit) {
    throw new Error("HEAD changed during the checks; retry the push");
  }
  // Lowercase tags mean assume-unchanged; S/s means skip-worktree.
  const hidden = gitPaths(root, ["ls-files", "-v", "-z"])
    .filter((entry) => /^[a-zS] /u.test(entry))
    .map((entry) => entry.slice(2));
  rejectPaths(hidden, "index has assume-unchanged or skip-worktree flags");
  rejectPaths(
    gitPaths(root, ["diff", "--cached", "--no-renames", "--name-only", "-z", commit, "--"]),
    "index differs from the outgoing commit",
  );
  rejectUntrackedInputs(root);
  const entries = gitPaths(root, ["ls-tree", "-r", "-z", commit]);
  rejectPaths(
    compareTrackedContents(root, entries),
    "working files differ from the outgoing commit",
  );
};
