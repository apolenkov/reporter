import assert from "node:assert/strict";
import { existsSync, realpathSync } from "node:fs";
import { join } from "node:path";

import { afterEach, test, vi } from "vitest";

import { createFullRunStand, steps } from "./tester-kit-full-run.fixtures.ts";
import { named, type Stand } from "./tester-kit-stand.fixtures.ts";

vi.setConfig({ testTimeout: 30_000 });

let stand: Stand | undefined;

afterEach(() => {
  stand?.remove();
});

// The stand starts the script in its own temporary root, outside the repository,
// while the scenario and the analysis run with the repository as their base.
test("a relative --out is resolved once against the caller's directory", () => {
  const current = createFullRunStand();
  stand = current;
  const out = join(realpathSync(current.root), "run");

  const result = current.run("full-run.ts", ["--out", "run"]);

  assert.equal(result.status, 0, result.stderr);
  const outputs = steps(result.calls, out).filter((line) =>
    /walk\.ts|dogfood\.ts|scenario\.ts|analyze\.ts/u.test(line),
  );
  assert.equal(outputs.length, 5);
  for (const line of outputs) assert.match(line, / RUN(?:\/|$| )/u, line);
  assert.ok(named(result.calls, "pnpm").length > 0);
  for (const file of ["scenarios/scenario.log", "procedures.json"]) {
    assert.ok(existsSync(join(out, file)), file);
  }
  assert.ok(result.stdout.includes(`Full run report: ${out}/report.md`));
});
