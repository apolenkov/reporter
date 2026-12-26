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
