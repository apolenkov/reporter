import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, test, vi } from "vitest";

import { createFullRunStand, steps } from "./tester-kit-full-run.fixtures.ts";
import { named, type Stand } from "./tester-kit-stand.fixtures.ts";

vi.setConfig({ testTimeout: 30_000 });

let stand: Stand | undefined;

afterEach(() => {
  stand?.remove();
});

test("a busy tester lock skips the writing scenario and keeps the lock", () => {
  const current = createFullRunStand();
  stand = current;
  const out = join(current.root, "run");
  const owner = join(current.state, "mutation.lock", "owner");
  mkdirSync(join(current.state, "mutation.lock"));
  writeFileSync(owner, "1\n");

  const result = current.run("full-run.ts", ["--out", out]);

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /Tester stand is busy/u);
  const lines = steps(result.calls, out);
  assert.ok(named(result.calls, "pnpm").length > 0, "the run did not go on");
  assert.deepEqual(
    lines.filter((line) => line.includes("scenario.ts")),
    [],
  );
  assert.match(
    readFileSync(join(out, "timings.txt"), "utf8"),
    /scenario exited non-zero/u,
  );
  assert.equal(existsSync(owner), true);
  assert.equal(readFileSync(owner, "utf8"), "1\n");
});
