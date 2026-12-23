import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { join, resolve } from "node:path";

import { test, vi } from "vitest";

import { createTestStand, named } from "../tester-kit-dogfood/tester-kit-stand.fixtures.ts";

vi.setConfig({ testTimeout: 30_000 });

const setup = () => {
  const stand = createTestStand();
  stand.stub("git", "echo head-sha");
  stand.stub(
    "docker",
    `rec cwd "$PWD"
case "$1" in
  run) bump probe; [ "$n" -gt "\${PROBE_FAILS:-0}" ] ;;
  build)
    echo noisy-image-id
    bump build; [ "$n" = "\${FAIL_BUILD:-0}" ] && exit 7
    exit 0 ;;
  *) unexpected "$@" ;;
esac`,
  );
  const run = (args: string[] = [], environment: Record<string, string> = {}) =>
    stand.run("build-images.ts", args, environment);
  return { run, stand };
};

const build = (tag: string, ...args: string[]) => [
  "build",
  "-q",
  "--build-arg",
  `BUILD_VERSION=${tag}`,
  ...args,
];

const probe = (tag: string) => [
  "run",
  "--rm",
  "--entrypoint",
  "sh",
  `wr/migrate:${tag}`,
  "-c",
  "ls /app/node_modules/.pnpm/@prisma+engines@*/node_modules/@prisma/engines | grep -q schema-engine",
];

const webSettings = (tag: string) =>
  [
    "API_URL=http://api:3001",
    "NEXT_PUBLIC_AUTH_STUB=false",
    "NEXT_PUBLIC_DEV_ROLE_SWITCHER=false",
    `NEXT_PUBLIC_APP_VERSION=${tag}`,
    "NEXT_PUBLIC_CLIENT_LOG_FORWARDING=false",
    "NEXT_PUBLIC_WEB_VITALS=false",
    "NEXT_PUBLIC_PRODUCT_FEEDBACK_ENABLED=false",
    "NEXT_PUBLIC_PRODUCT_FEEDBACK_INBOX_ROLES=admin",
  ].flatMap((setting) => ["--build-arg", setting]);

const images = (tag: string) => [
  build(tag, "-f", "Dockerfile.api", "-t", `wr/api:${tag}`, "."),
  build(
    tag,
    ...["-f", "Dockerfile.api", "--target", "migrator"],
    ...["-t", `wr/migrate:${tag}`, "."],
  ),
  build(tag, ...["-f", "Dockerfile.web", "-t", `wr/web:${tag}`], ...webSettings(tag), "."),
  build(
    tag,
    ...["-f", "deploy/postgres/Dockerfile.backup"],
    ...["-t", `wr/backup:${tag}`, "deploy/postgres"],
  ),
];

test("tag defaults to HEAD: four builds in order from the repository root", () => {
  const { run } = setup();
  const result = run();

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(named(result.calls, "git"), [["-C", resolve("."), "rev-parse", "HEAD"]]);
  assert.deepEqual(named(result.calls, "docker"), [...images("head-sha"), probe("head-sha")]);
  assert.deepEqual(new Set(named(result.calls, "cwd").flat()), new Set([resolve(".")]));
  assert.doesNotMatch(result.stdout, /noisy-image-id/u);
  assert.match(result.stdout, /start\.ts --tag head-sha/u);
});

test("--tag skips git", () => {
  const { run } = setup();
  const result = run(["--tag", "abc123"]);

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(named(result.calls, "git"), []);
  assert.deepEqual(named(result.calls, "docker"), [...images("abc123"), probe("abc123")]);
});

test.each([
  [["--bogus"], 2, /Usage: .*\[--tag <git-sha>\]/u],
  [["--tag"], 1, /--tag needs a value/u],
  [["--tag", ""], 1, /--tag needs a value/u],
] as const)("arguments %j exit %s", (args, status, message) => {
  const { run } = setup();
  const result = run([...args]);

  assert.equal(result.status, status, result.stderr);
  assert.match(result.stderr, message);
  assert.deepEqual(result.calls, []);
});

test("a machine without docker is refused before anything runs", () => {
  const { run, stand } = setup();
  rmSync(join(stand.bin, "docker"));
  const result = run();

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Missing tool: docker/u);
  assert.deepEqual(result.calls, []);
});

test("a failed build stops with the status of docker", () => {
  const { run } = setup();
  const result = run(["--tag", "t1"], { FAIL_BUILD: "2" });

  assert.equal(result.status, 7);
  assert.deepEqual(named(result.calls, "docker"), images("t1").slice(0, 2));
});

test.each([
  [1, 0],
  [2, 1],
])("engine probe failing %s time(s) exits %s", (fails, status) => {
  const { run } = setup();
  const result = run(["--tag", "t1"], { PROBE_FAILS: String(fails) });

  assert.equal(result.status, status, result.stderr);
  assert.deepEqual(named(result.calls, "docker").slice(4), [
    probe("t1"),
    build(
      "t1",
      ...["-f", "Dockerfile.api", "--target", "migrator"],
      ...["--no-cache-filter", "migrator-deps", "-t", "wr/migrate:t1", "."],
    ),
    probe("t1"),
  ]);
  if (status === 0) assert.match(result.stdout, /Done\./u);
  else assert.match(result.stderr, /still missing/u);
});
