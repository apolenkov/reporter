import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { afterEach, test } from "vitest";

import { parseCliArgs } from "./build-images.ts";
import {
  assertPlatformInIndex,
  buildxArgs,
  getImageTargets,
  parseEnvFile,
  readReleaseConfig,
} from "./build-images-plan.ts";

const SHA = "0123456789abcdef0123456789abcdef01234567";
const WEB_ENV = {
  WR_NEXT_PUBLIC_CLIENT_LOG_FORWARDING: "false",
  WR_NEXT_PUBLIC_WEB_VITALS: "false",
  WR_NEXT_PUBLIC_PRODUCT_FEEDBACK_ENABLED: "false",
  WR_NEXT_PUBLIC_PRODUCT_FEEDBACK_INBOX_ROLES: "admin",
};

// Captured from `docker buildx imagetools inspect --raw` after a
// `buildx build --platform linux/amd64 --push` on a local registry:2.
const PUSHED_INDEX = JSON.stringify({
  schemaVersion: 2,
  mediaType: "application/vnd.oci.image.index.v1+json",
  manifests: [
    {
      mediaType: "application/vnd.oci.image.manifest.v1+json",
      digest:
        "sha256:e4942749eb81f835b3c6f028297c42ef2686d8a32516228ba7ab9543cc681954",
      size: 476,
      platform: { architecture: "amd64", os: "linux" },
    },
    {
      mediaType: "application/vnd.oci.image.manifest.v1+json",
      digest:
        "sha256:4de7d87c8acf9b593b9128bc8c0e0987e8b3fc850d441dd14a1ef85134cadd4a",
      size: 835,
      annotations: {
        "vnd.docker.reference.type": "attestation-manifest",
      },
      platform: { architecture: "unknown", os: "unknown" },
    },
  ],
});

const workspaces = new Set<string>();
afterEach(() => {
  for (const root of workspaces) rmSync(root, { recursive: true, force: true });
  workspaces.clear();
});

test("the CLI defaults to a pushing build of every target", () => {
  assert.deepEqual(parseCliArgs([]), { push: true, targets: undefined });
});

test("the CLI selects targets and disables the push", () => {
  assert.deepEqual(parseCliArgs(["--no-push", "--only", "api, backup"]), {
    push: false,
    targets: ["api", "backup"],
  });
  assert.deepEqual(parseCliArgs(["--target", "web"]), {
    push: true,
    targets: ["web"],
  });
});

test("the CLI has no registry override, so the committed file stays the only source", () => {
  assert.throws(() => parseCliArgs(["--registry", "example.test/x"]), {
    message: "Unknown option: --registry",
  });
});

test("the CLI rejects an option without its value and unknown options", () => {
  assert.throws(() => parseCliArgs(["--only"]), /Missing value for --only/u);
  assert.throws(() => parseCliArgs(["--bogus"]), /Unknown option/u);
});

test("the example release coordinates parse with a registry port", () => {
  const release = readReleaseConfig(
    "IMAGE_REGISTRY=registry.example.com:5005/example/weeklyreport\nIMAGE_PLATFORM=linux/amd64\n",
  );
  assert.deepEqual(release, {
    registry: "registry.example.com:5005/example/weeklyreport",
    platform: "linux/amd64",
  });
});

test("the committed release file provides a registry prefix and platform", () => {
  const { registry } = readReleaseConfig(
    readFileSync(resolve("deploy/images/release.env"), "utf8"),
  );
  assert.match(
    registry,
    /^[A-Za-z\d.-]+(?::\d+)?(?:\/[a-z\d]+(?:[._-]+[a-z\d]+)*)+$/u,
  );
});

test("a release file without a registry or platform is refused, naming the key", () => {
  const valid = "IMAGE_REGISTRY=example.test/x\nIMAGE_PLATFORM=linux/amd64\n";
  assert.throws(
    () => readReleaseConfig(valid.replace(/IMAGE_REGISTRY=.*\n/u, "")),
    /Missing IMAGE_REGISTRY in deploy\/images\/release\.env/u,
  );
  assert.throws(
    () => readReleaseConfig(valid.replace("linux/amd64", "")),
    /Missing IMAGE_PLATFORM/u,
  );
  assert.throws(() => readReleaseConfig(""), /Missing IMAGE_REGISTRY/u);
});

test("a malformed platform is refused before it reaches buildx", () => {
  assert.throws(
    () =>
      readReleaseConfig(
        "IMAGE_REGISTRY=example.test/x\nIMAGE_PLATFORM=amd64\n",
      ),
    /IMAGE_PLATFORM must look like os\/architecture/u,
  );
});

test("env files ignore comments and blank lines and keep values after the first equals sign", () => {
  assert.deepEqual(parseEnvFile("# note\n\nKEY=a=b \n  OTHER = c\n"), {
    KEY: "a=b",
    OTHER: "c",
  });
});

test("every image is built for the release platform with its Dockerfile and build args", () => {
  const targets = getImageTargets(SHA, WEB_ENV);
  assert.deepEqual(
    targets.map((target) => target.name),
    ["api", "migrate", "web", "backup"],
  );
  for (const target of targets) {
    const args = buildxArgs(
      target,
      `example.test/x/${target.name}:${SHA}`,
      "linux/amd64",
      true,
    );
    assert.equal(
      args[args.indexOf("--platform") + 1],
      "linux/amd64",
      target.name,
    );
    assert.equal(args.at(-2), "--push", target.name);
    assert.equal(args.at(-1), target.context, target.name);
    assert.ok(args.includes(`example.test/x/${target.name}:${SHA}`));
  }
});

test("the migrator target and web build args match the former CI job", () => {
  const targets = getImageTargets(SHA, WEB_ENV);
  const migrateTarget = targets.find((target) => target.name === "migrate");
  assert.ok(migrateTarget);
  const migrate = buildxArgs(
    migrateTarget,
    "example.test/x/migrate:tag",
    "linux/amd64",
    false,
  );
  assert.deepEqual(
    migrate.slice(migrate.indexOf("--target"), migrate.indexOf("--target") + 2),
    ["--target", "migrator"],
  );
  assert.equal(migrate.at(-2), "--load");

  const web = targets.find((target) => target.name === "web");
  assert.ok(web?.buildArgs.includes("NEXT_PUBLIC_WEB_VITALS=false"));
  assert.ok(web?.buildArgs.includes(`NEXT_PUBLIC_APP_VERSION=${SHA}`));
});

test("the pushed registry index must list the release platform", () => {
  assert.doesNotThrow(() =>
    assertPlatformInIndex(
      PUSHED_INDEX,
      "example.test/x/api:tag",
      "linux/amd64",
    ),
  );
});

test("an index without the release platform fails and names image and platform", () => {
  const arm64Only = JSON.stringify({
    manifests: [{ platform: { architecture: "arm64", os: "linux" } }],
  });
  assert.throws(
    () =>
      assertPlatformInIndex(arm64Only, "example.test/x/api:tag", "linux/amd64"),
    /example\.test\/x\/api:tag does not list platform linux\/amd64/u,
  );
});

test("a single manifest without an index cannot prove the platform", () => {
  const single = JSON.stringify({ schemaVersion: 2, config: {} });
  assert.throws(() =>
    assertPlatformInIndex(single, "example.test/x/api:tag", "linux/amd64"),
  );
});

test("a registry answer that is not JSON fails closed", () => {
  assert.throws(() =>
    assertPlatformInIndex("not json", "example.test/x/api:tag", "linux/amd64"),
  );
});

test("the CLI refuses before any git or Docker call when the release file is missing", () => {
  const directory = mkdtempSync(join(tmpdir(), "build-images-"));
  workspaces.add(directory);
  const result = spawnSync(
    resolve(import.meta.dirname, "..", "node_modules", ".bin", "tsx"),
    [resolve(import.meta.dirname, "build-images.ts"), "--no-push"],
    { cwd: directory, encoding: "utf8" },
  );
  assert.equal(result.status, 1, result.stderr);
  assert.match(
    result.stderr,
    /Missing release config: deploy\/images\/release\.env/u,
  );
  assert.doesNotMatch(result.stderr, /git /u);
});

// Fixture repositories must resolve their own Git directory: an inherited GIT_DIR
// or GIT_WORK_TREE would point the fixture's git calls at the repository that
// runs the tests. Every GIT_* variable is dropped, then the config is pinned.
function isolatedGitEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [name, value] of Object.entries(process.env)) {
    if (!name.startsWith("GIT_")) env[name] = value;
  }
  return {
    ...env,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    ...extra,
  };
}

function runImageCli(directory: string, args: readonly string[]) {
  // The fake docker lives outside the checkout, which must stay clean.
  const tools = mkdtempSync(join(tmpdir(), "build-images-docker-"));
  workspaces.add(tools);
  const bin = join(tools, "bin");
  mkdirSync(bin);
  const log = join(tools, "docker.log");
  writeFileSync(join(bin, "docker"), `#!/bin/sh\necho "$@" >> '${log}'\n`, {
    mode: 0o755,
  });
  const result = spawnSync(
    resolve(import.meta.dirname, "..", "node_modules", ".bin", "tsx"),
    [resolve(import.meta.dirname, "build-images.ts"), ...args],
    {
      cwd: directory,
      encoding: "utf8",
      env: isolatedGitEnv({ PATH: `${bin}:${process.env.PATH ?? ""}` }),
    },
  );
  const calls = existsSync(log)
    ? readFileSync(log, "utf8").trim().split("\n")
    : [];
  return { result, calls };
}

// A repository shaped like a fresh GitHub checkout: the committed release
// files, no gitlab remote and so no gitlab/main reference.
function makeCheckout(): string {
  const directory = mkdtempSync(join(tmpdir(), "build-images-"));
  workspaces.add(directory);
  const root = resolve(import.meta.dirname, "..");
  mkdirSync(join(directory, "deploy", "images"), { recursive: true });
  for (const file of ["release.env", "web-public.env"]) {
    copyFileSync(
      join(root, "deploy", "images", file),
      join(directory, "deploy", "images", file),
    );
  }
  const git = (...args: string[]): void => {
    execFileSync("/usr/bin/git", args, {
      cwd: directory,
      env: isolatedGitEnv(),
    });
  };
  git("init", "--quiet");
  git("add", ".");
  git(
    "-c",
    "user.name=test",
    "-c",
    "user.email=test@example.test",
    "commit",
    "--quiet",
    "-m",
    "test",
  );
  return directory;
}

test("a build that pushes nothing needs no gitlab/main reference", () => {
  const { result, calls } = runImageCli(makeCheckout(), [
    "--no-push",
    "--only",
    "backup,web",
  ]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(calls.length, 2);
  for (const call of calls) {
    assert.match(call, /--platform linux\/amd64/u);
    assert.match(call, /--load/u);
    assert.doesNotMatch(call, /--push/u);
  }
  const web = calls.find((call) => call.includes("Dockerfile.web")) ?? "";
  assert.match(web, /API_URL=http:\/\/api:3001/u);
  assert.match(web, /NEXT_PUBLIC_PRODUCT_FEEDBACK_INBOX_ROLES=admin/u);
});

test("a pushing build without gitlab/main refuses before any Docker call", () => {
  const { result, calls } = runImageCli(makeCheckout(), ["--only", "backup"]);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /gitlab\/main/u);
  assert.deepEqual(calls, []);
});

test("a dirty working tree is refused even when nothing is pushed", () => {
  const directory = makeCheckout();
  writeFileSync(join(directory, "stray.txt"), "uncommitted\n");
  const { result, calls } = runImageCli(directory, ["--no-push"]);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /Working tree is dirty/u);
  assert.deepEqual(calls, []);
});

test("an inherited GIT_DIR does not send the fixture's git calls to another repository", () => {
  const outer = mkdtempSync(join(tmpdir(), "build-images-outer-"));
  workspaces.add(outer);
  execFileSync("/usr/bin/git", ["init", "--quiet"], {
    cwd: outer,
    env: isolatedGitEnv(),
  });
  const before = readFileSync(join(outer, ".git", "HEAD"), "utf8");
  const saved = process.env.GIT_DIR;
  process.env.GIT_DIR = join(outer, ".git");
  try {
    const { result, calls } = runImageCli(makeCheckout(), [
      "--no-push",
      "--only",
      "backup",
    ]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(calls.length, 1);
  } finally {
    if (saved === undefined) delete process.env.GIT_DIR;
    else process.env.GIT_DIR = saved;
  }
  assert.equal(readFileSync(join(outer, ".git", "HEAD"), "utf8"), before);
  assert.equal(
    execFileSync("/usr/bin/git", ["rev-list", "--all", "--count"], {
      cwd: outer,
      encoding: "utf8",
      env: isolatedGitEnv(),
    }).trim(),
    "0",
  );
});
