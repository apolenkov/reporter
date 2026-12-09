import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { test } from "vitest";
import { parse } from "yaml";

interface Concurrency {
  readonly group?: string;
  readonly "cancel-in-progress"?: string | boolean;
}

interface Workflow {
  readonly concurrency?: Concurrency;
}

const workflow = parse(
  readFileSync(resolve(".github/workflows/ci.yml"), "utf8"),
  { maxAliasCount: 50 },
) as Workflow;

const concurrency = workflow.concurrency;
if (concurrency === undefined) {
  throw new Error(".github/workflows/ci.yml has no concurrency block");
}

const group = concurrency.group;
if (group === undefined) {
  throw new Error(".github/workflows/ci.yml has no concurrency group");
}

// GitHub expression syntax, kept out of a JS template-looking literal.
const PULL_REQUEST_ONLY = [
  "$",
  "{{ github.event_name == 'pull_request' }}",
].join("");

const cancelInProgress = concurrency["cancel-in-progress"];

test("push runs are grouped by ref and commit so distinct commits do not replace each other", () => {
  assert.match(group, /github\.ref/u);
  assert.match(group, /github\.sha/u);
});

test("pull requests use a distinct group branch and cancel stale runs", () => {
  assert.match(
    group,
    /github\.event_name == 'pull_request' && 'pr' \|\| github\.sha/u,
  );
  assert.equal(
    cancelInProgress,
    PULL_REQUEST_ONLY,
    "cancel-in-progress must be limited to pull_request events",
  );
});

test("workflow dispatch uses the per-commit branch and does not cancel runs", () => {
  assert.match(group, /\|\| github\.sha/u);
  assert.equal(
    cancelInProgress,
    PULL_REQUEST_ONLY,
    "cancel-in-progress must be limited to pull_request events",
  );
});
