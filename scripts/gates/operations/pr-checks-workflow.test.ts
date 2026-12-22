import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { test } from "vitest";
import { parse } from "yaml";

interface Workflow {
  readonly on?: Readonly<Record<string, unknown>>;
  readonly concurrency?: { readonly group?: string; readonly "cancel-in-progress"?: unknown };
}

const workflow = parse(readFileSync(resolve(".github/workflows/pr-checks.yml"), "utf8"), {
  maxAliasCount: 50,
}) as Workflow;

test("the light checks start only by hand", () => {
  assert.deepEqual(Object.keys(workflow.on ?? {}), ["workflow_dispatch"]);
});

test("a repeated start cancels the stale run of the same branch only", () => {
  assert.match(workflow.concurrency?.group ?? "", /github\.ref/u);
  assert.equal(workflow.concurrency?.["cancel-in-progress"], true);
});
