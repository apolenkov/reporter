import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { test } from "vitest";

const path = "assets/readme/demo-en.gif";
const maximumBytes = 5_000_000;
const maximumCentiseconds = 1500;

// GIF data is organized into length-prefixed sub-blocks ending in a zero byte.
function skipSubBlocks(bytes: Buffer, start: number): number {
  let offset = start;
  while (offset < bytes.length) {
    const length = bytes.readUInt8(offset);
    offset += length + 1;
    if (length === 0) return offset;
  }
  throw new Error("Unterminated GIF data");
}

function colorTableBytes(flags: number): number {
  return flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0;
}

function skipImage(bytes: Buffer, offset: number): number {
  const tableBytes = colorTableBytes(bytes.readUInt8(offset + 9));
  return skipSubBlocks(bytes, offset + 11 + tableBytes);
}

interface Animation {
  readonly frames: number;
  readonly centiseconds: number;
}

function extensionDelay(bytes: Buffer, offset: number, previous: number): number {
  return bytes.readUInt8(offset + 1) === 0xf9 ? bytes.readUInt16LE(offset + 4) : previous;
}

function readAnimation(bytes: Buffer): Animation {
  assert.equal(bytes.toString("ascii", 0, 6), "GIF89a");
  let offset = 13 + colorTableBytes(bytes.readUInt8(10));
  let frames = 0;
  let centiseconds = 0;
  let delay = 0;
  while (offset < bytes.length && bytes.readUInt8(offset) !== 0x3b) {
    const marker = bytes.readUInt8(offset);
    if (marker === 0x2c) {
      assert.ok(delay > 0, "Every frame must have a positive explicit delay");
      frames += 1;
      centiseconds += delay;
      delay = 0;
      offset = skipImage(bytes, offset);
    } else {
      assert.equal(marker, 0x21);
      delay = extensionDelay(bytes, offset, delay);
      offset = skipSubBlocks(bytes, offset + 2);
    }
  }
  assert.ok(offset < bytes.length, "GIF trailer missing");
  return { frames, centiseconds };
}

test("README embeds a local accessible animated demo within the media limits", () => {
  const readme = readFileSync("README.md", "utf8");
  assert.ok(readme.includes(`](${path})`));
  assert.match(readme, /!\[[^\]\n]+\]\(assets\/readme\/demo-en\.gif\)/u);
  const bytes = readFileSync(path);
  assert.ok(bytes.length <= maximumBytes);
  const animation = readAnimation(bytes);
  assert.ok(animation.frames > 1);
  assert.ok(animation.centiseconds > 0);
  assert.ok(animation.centiseconds <= maximumCentiseconds);
});

test("the first quick start clones the project before repository-local commands", () => {
  const readme = readFileSync("README.md", "utf8");
  const quickStart = readme.split("## Quick start")[1]?.split("\n## ")[0] ?? "";
  const clone = quickStart.indexOf("git clone https://github.com/apolenkov/reporter.git");
  const checkout = quickStart.indexOf("\ncd reporter\n");
  const nodeSetup = quickStart.indexOf("nvm install");
  const dependencies = quickStart.indexOf("\npnpm install\n");
  assert.ok(clone !== -1 && checkout > clone, "Clone and enter the project first");
  assert.ok(
    nodeSetup > checkout && dependencies > checkout,
    "Use the project pin only after entering the checkout",
  );
});

const pnpmBuiltins = new Set(["install", "exec"]);
const readmes = ["README.md", "README.ru.md"];

function fenceLine(
  line: string,
  marker: string | undefined,
  fence: string | undefined,
): "open" | "close" | "prose" | "code" {
  if (fence === undefined) return marker === undefined ? "prose" : "open";
  return marker?.startsWith(fence) && line.trim() === marker ? "close" : "code";
}

function fencedParts(markdown: string): { blocks: string[]; prose: string } {
  const blocks: string[] = [];
  const prose: string[] = [];
  let fence: string | undefined;
  let lines: string[] = [];
  for (const line of markdown.split(/\r?\n/u)) {
    const marker = /^ {0,3}(`{3,}|~{3,})/u.exec(line)?.[1];
    switch (fenceLine(line, marker, fence)) {
      case "open":
        fence = marker;
        lines = [];
        break;
      case "close":
        blocks.push(lines.join("\n"));
        fence = undefined;
        break;
      case "prose":
        prose.push(line);
        break;
      case "code":
        lines.push(line);
        break;
    }
  }
  if (fence !== undefined) blocks.push(lines.join("\n"));
  return { blocks, prose: prose.join("\n") };
}

function codeSnippets(markdown: string): string[] {
  const { blocks, prose } = fencedParts(markdown);
  const spans = [...prose.matchAll(/(?<!`)(`+)(?!`)([\s\S]*?)(?<!`)\1(?!`)/gu)].map(
    (match) => match[2] ?? "",
  );
  return [...blocks, ...spans];
}

function appendToken(command: string[] | undefined, token: string, adjacent: boolean): void {
  assert.ok(command);
  const prefix = adjacent ? (command.pop() ?? "") : "";
  command.push(prefix + token);
}

// Keep quoted values intact; shell operators outside quotes start the next command.
function shellCommands(code: string): string[][] {
  const continued = code.replaceAll(/\\\r?\n/gu, " ");
  const tokens = continued.matchAll(/#[^\n]*|'[^']*'|"[^"]*"|\\.|[^\s;&|"'\\]+|[\n;&|]/gu);
  const commands: string[][] = [[]];
  let end = -1;
  for (const match of tokens) {
    const token = match[0];
    if (/^[\n;&|]$/u.test(token)) commands.push([]);
    else if (!token.startsWith("#")) appendToken(commands.at(-1), token, match.index === end);
    end = match.index + token.length;
  }
  return commands;
}

function pnpmName(command: readonly string[]): string | undefined {
  const start = command.findIndex((token) => !/^[A-Za-z_]\w*=/u.test(token));
  if (command[start] !== "pnpm") return undefined;
  const name = command[start + 1];
  if (name === undefined || !/^[A-Za-z0-9][\w:.-]*$/u.test(name)) return undefined;
  return /^\d+(?:\.\d+){1,2}(?:[-+][\w.-]+)?$/u.test(name) ? undefined : name;
}

function pnpmCommands(markdown: string): string[] {
  const names = codeSnippets(markdown)
    .flatMap(shellCommands)
    .map(pnpmName)
    .filter((name): name is string => name !== undefined);
  return [...new Set(names)].toSorted();
}

function verifyCommands(markdown: string, scripts: ReadonlySet<string>, filename: string): void {
  const names = pnpmCommands(markdown);
  assert.ok(names.length > 0, `${filename}: no pnpm commands found`);
  const missing = names.filter((name) => !scripts.has(name) && !pnpmBuiltins.has(name));
  assert.deepEqual(missing, [], `${filename}: unknown pnpm scripts: ${missing.join(", ")}`);
}

test("pnpm commands in both READMEs exist in the root package", () => {
  const rootPackage = JSON.parse(readFileSync("package.json", "utf8")) as {
    readonly scripts: Record<string, string>;
  };
  const scripts = new Set(Object.keys(rootPackage.scripts));
  for (const filename of readmes) {
    verifyCommands(readFileSync(filename, "utf8"), scripts, filename);
  }
});

test("README command extraction handles code, quoted environment variables and versions", () => {
  const example = [
    "pnpm prose-only is not a code example.",
    "`pnpm 12.16.1` and `npm install -g pnpm@12.16.1`.",
    "`pnpm check:full`",
    "```bash",
    "MODE='two words; pnpm ignored' \\",
    "  pnpm deps:up && pnpm dev",
    "# pnpm comment-only",
    "echo 'pnpm quoted-only'",
    "pnpm install",
    "```",
    "~~~sh",
    "pnpm exec echo",
    "~~~~",
  ].join("\n");
  assert.deepEqual(pnpmCommands(example), ["check:full", "deps:up", "dev", "exec", "install"]);
});

test("README validation rejects nonexistent scripts in fenced and inline code", () => {
  const example = [
    "`pnpm missing-inline`",
    "```sh",
    "MODE='test only' pnpm missing-fenced",
    "```",
  ].join("\n");
  assert.throws(() => {
    verifyCommands(example, new Set(["dev"]), "sample README");
  }, /sample README: unknown pnpm scripts: missing-fenced, missing-inline/u);
});
