import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { test } from "vitest";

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
