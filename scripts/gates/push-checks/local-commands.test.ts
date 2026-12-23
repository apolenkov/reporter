import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { test } from "vitest";

const read = (path: string): string => readFileSync(resolve(path), "utf8");
const { scripts } = JSON.parse(read("package.json")) as {
  readonly scripts: Readonly<Record<string, string | undefined>>;
};

// A gate that is renamed or shortened still exits 0, so the commands are fixed here.
test("the local gates keep every step", () => {
  assert.equal(
    scripts.check,
    "pnpm standards:verify && pnpm format:check && pnpm lint && pnpm layers && pnpm copies && pnpm typecheck && pnpm test",
  );
  assert.equal(scripts["audit:dependencies"], "pnpm audit --prod && pnpm audit --audit-level high");
  assert.equal(scripts["scan:secrets"], "node scripts/gates/secret-scan.ts");
  assert.equal(
    scripts["test:coverage"],
    "REQUIRED_INTEGRATION_DEPS=true pnpm --filter @weeklyreport/api test:coverage && pnpm --filter @weeklyreport/web test:coverage",
  );
  assert.equal(
    scripts["test:integration"],
    "REQUIRED_INTEGRATION_DEPS=true pnpm --filter @weeklyreport/api test:integration",
  );
  assert.equal(
    scripts["db:migrate:reset"],
    "tsx prisma/operations/migrate-reset.ts && tsx prisma/seeds/profiles/seed-profile-validate/seed-profile.ts full",
  );
});

test("the secret scan covers the tree and the history and proves both by a planted secret", () => {
  const scanner = read("scripts/gates/secret-scan.ts");
  assert.match(scanner, /git\(root, "archive", "--format=tar"/u);
  assert.match(scanner, /historyArgs\(root, revision\)/u);
  assert.match(scanner, /assertControl\("fail", "secret in HEAD tree"/u);
  assert.match(scanner, /assertControl\("fail", "history-only secret, history"/u);
});

test("the pre-push checks start without a list of changed files", () => {
  assert.match(read("lefthook.yml"), /files: "echo lefthook\.yml"/u);
});

test("GitLab does not repeat the checks that run locally and on GitHub", () => {
  assert.doesNotMatch(
    read(".gitlab-ci.yml"),
    /\n(?:quality|coverage|api-integration|migrate-reset|production-build|secret-scan|dependency-scan|renovate|node-toolchain):/u,
  );
});
