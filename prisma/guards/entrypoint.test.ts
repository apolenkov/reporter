import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";

import { describe, expect, it, onTestFinished } from "vitest";

import { isEntrypoint } from "./entrypoint.js";

const isEntrypointFor = (argvPath: string, modulePath: string): boolean => {
  const previousArgv = process.argv;
  process.argv = [process.execPath, argvPath];
  try {
    return isEntrypoint(pathToFileURL(modulePath).href);
  } finally {
    process.argv = previousArgv;
  }
};

const createFixture = () => {
  const directory = mkdtempSync(join(tmpdir(), "entrypoint-"));
  onTestFinished(() => {
    rmSync(directory, { recursive: true, force: true });
  });
  const scriptPath = join(directory, "operation.ts");
  const otherPath = join(directory, "other.ts");
  const aliasPath = join(directory, "operation-alias.ts");
  writeFileSync(scriptPath, "export {};\n");
  writeFileSync(otherPath, "export {};\n");
  symlinkSync(scriptPath, aliasPath);
  return { directory, scriptPath, otherPath, aliasPath };
};

describe("isEntrypoint", () => {
  it("recognizes a direct invocation by its absolute path", () => {
    const { scriptPath } = createFixture();
    expect(isEntrypointFor(scriptPath, scriptPath)).toBe(true);
  });

  it("recognizes a direct invocation by a cwd-relative argv path", () => {
    const { scriptPath } = createFixture();
    expect(isEntrypointFor(relative(process.cwd(), scriptPath), scriptPath)).toBe(true);
  });

  it("recognizes the entrypoint when argv names a symlink alias", () => {
    const { scriptPath, aliasPath } = createFixture();
    expect(isEntrypointFor(aliasPath, scriptPath)).toBe(true);
  });

  it("recognizes the entrypoint when the module URL is a symlink alias", () => {
    const { scriptPath, aliasPath } = createFixture();
    expect(isEntrypointFor(scriptPath, aliasPath)).toBe(true);
  });

  it("rejects another script in the same directory", () => {
    const { scriptPath, otherPath } = createFixture();
    expect(isEntrypointFor(otherPath, scriptPath)).toBe(false);
  });

  it("rejects an argv path that is not on disk", () => {
    const { directory, scriptPath } = createFixture();
    expect(isEntrypointFor(join(directory, "absent.ts"), scriptPath)).toBe(false);
  });

  it("propagates a filesystem error other than ENOENT for the argv path", () => {
    const { directory, scriptPath } = createFixture();
    // A self-referential symlink makes realpath fail with ELOOP; only a
    // missing file may be read as "not the entrypoint".
    const loopPath = join(directory, "loop.ts");
    symlinkSync("loop.ts", loopPath);
    let thrown: unknown = null;
    try {
      isEntrypointFor(loopPath, scriptPath);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toMatchObject({ code: "ELOOP" });
  });

  it("rejects an invocation without process.argv[1]", () => {
    const { scriptPath } = createFixture();
    const previousArgv = process.argv;
    process.argv = [process.execPath];
    try {
      expect(isEntrypoint(pathToFileURL(scriptPath).href)).toBe(false);
    } finally {
      process.argv = previousArgv;
    }
  });
});
