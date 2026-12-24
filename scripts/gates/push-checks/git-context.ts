import { spawnSync } from "node:child_process";
import { lstatSync } from "node:fs";
import { join } from "node:path";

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

export const runGit = (root: string, args: readonly string[]): GitResult => {
  const result = spawnSync(GIT_BIN, ["-C", root, ...args], { encoding: "utf8" });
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

export const readChangedFiles = (root: string, baseRef: string): ChangedFilesResult => {
  const result = spawnSync(
    GIT_BIN,
    ["-C", root, "diff", "--no-renames", "--name-only", "-z", `${baseRef}...HEAD`],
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
