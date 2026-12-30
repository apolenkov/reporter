import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, expect, test, vi } from "vitest";

import { assertOutgoingWorktree, runGit } from "../git-context.ts";
import { compareTrackedContents, readStableRegularFile } from "./content.ts";

vi.mock("node:fs", { spy: true });

const actual = await vi.importActual<typeof fs>("node:fs");
const roots: string[] = [];

afterEach(() => {
  vi.mocked(fs.readFileSync).mockImplementation(actual.readFileSync);
  for (const root of roots.splice(0)) actual.rmSync(root, { recursive: true, force: true });
});

function fixture() {
  const root = actual.realpathSync(actual.mkdtempSync(join(tmpdir(), "tracked-content-")));
  roots.push(root);
  const path = join(root, "tracked.ts");
  const content = "export const value = 1;\n";
  actual.writeFileSync(path, content);
  const id = createHash("sha256")
    .update(`blob ${String(Buffer.byteLength(content))}\0`)
    .update(content)
    .digest("hex");
  return { root, path, content, entry: `100644 blob ${id}\ttracked.ts` };
}

function substituteDuringRead(path: string, replacement: string): void {
  vi.mocked(fs.readFileSync).mockImplementation((file, options) => {
    const bytes = actual.readFileSync(file, options);
    if (file === path || typeof file === "number") {
      actual.rmSync(path);
      actual.symlinkSync(replacement, path);
    }
    return bytes;
  });
}

test("accepts exact regular content and rejects a substituted file during the read", () => {
  const { root, path, content, entry } = fixture();
  expect(compareTrackedContents(root, [entry])).toEqual([]);
  const moved = join(root, "replacement.ts");
  actual.writeFileSync(moved, content);
  substituteDuringRead(path, moved);
  expect(compareTrackedContents(root, [entry])).toEqual(["tracked.ts"]);
});

test("rejects a substituted generated declaration even when its original bytes match", () => {
  const { root } = fixture();
  for (const args of [
    ["init", "-q", "-b", "main"],
    ["config", "user.email", "fixture@example.invalid"],
    ["config", "user.name", "fixture"],
    ["add", "tracked.ts"],
    ["commit", "-q", "-m", "chore: fixture"],
  ]) {
    const result = spawnSync("/usr/bin/git", args, { cwd: root, encoding: "utf8" });
    if (result.status !== 0) throw new Error(result.stderr);
  }
  actual.writeFileSync(join(root, ".git/info/exclude"), "apps/web/next-env.d.ts\n");
  const path = join(root, "apps/web/next-env.d.ts");
  actual.mkdirSync(join(root, "apps/web"), { recursive: true });
  const generated = `/// <reference types="next" />
/// <reference types="next/image-types/global" />
import "./.next/types/routes.d.ts";
import "./.next/types/root-params.d.ts";

// NOTE: This file should not be edited
// see https://nextjs.org/docs/app/api-reference/config/typescript for more information.
`;
  actual.writeFileSync(path, generated);
  const replacement = join(root, ".git/replacement");
  actual.writeFileSync(replacement, generated);
  const head = runGit(root, ["rev-parse", "HEAD"]).stdout;
  expect(() => {
    assertOutgoingWorktree(root, head);
  }).not.toThrow();
  substituteDuringRead(path, replacement);
  expect(() => {
    assertOutgoingWorktree(root, head);
  }).toThrow("ignored source inputs differ");
});

test("reads and closes the same regular file descriptor", () => {
  const { path, content } = fixture();
  vi.clearAllMocks();
  expect(readStableRegularFile(path)?.bytes.toString()).toBe(content);
  const fd = vi.mocked(fs.fstatSync).mock.calls[0]?.[0];
  expect(fd).toEqual(expect.any(Number));
  expect(fs.readFileSync).toHaveBeenCalledExactlyOnceWith(fd);
  expect(fs.closeSync).toHaveBeenCalledExactlyOnceWith(fd);
});

test("closes a directory without reading bytes", () => {
  const { root } = fixture();
  vi.clearAllMocks();
  expect(readStableRegularFile(root)).toBeUndefined();
  expect(fs.readFileSync).not.toHaveBeenCalled();
  expect(fs.closeSync).toHaveBeenCalledExactlyOnceWith(vi.mocked(fs.fstatSync).mock.calls[0]?.[0]);
});

test("compares both Git file modes before and after chmod", () => {
  const { root, path, entry } = fixture();
  const executable = entry.replace("100644", "100755");
  expect(compareTrackedContents(root, [entry])).toEqual([]);
  expect(compareTrackedContents(root, [executable])).toEqual(["tracked.ts"]);
  actual.chmodSync(path, 0o700);
  expect(compareTrackedContents(root, [executable])).toEqual([]);
  expect(compareTrackedContents(root, [entry])).toEqual(["tracked.ts"]);
});

test("leaves a missing file and a link to matching content untouched", () => {
  const { root, path, content } = fixture();
  const link = join(root, "link");
  expect(readStableRegularFile(link)).toBeUndefined();
  actual.symlinkSync(path, link);
  expect(readStableRegularFile(link)).toBeUndefined();
  expect(actual.readlinkSync(link)).toBe(path);
  expect(actual.readFileSync(path, "utf8")).toBe(content);
});
