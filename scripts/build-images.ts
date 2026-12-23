import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { valueOrFallback } from "../deploy/shared/proc.ts";
import {
  assertPlatformInIndex,
  buildxArgs,
  getImageTargets,
  type ImageTarget,
  parseEnvFile,
  readReleaseConfig,
  RELEASE_ENV_FILE,
  type ReleaseConfig,
} from "./build-images-plan.ts";

export interface BuildOptions {
  readonly push: boolean;
  readonly targets?: readonly string[] | undefined;
}

function parseOptionValue(args: readonly string[], index: number, option: string): string {
  const value = args[index];
  if (value === undefined || value.length === 0) {
    throw new Error(`Missing value for ${option}`);
  }
  return value;
}

function parseTargetList(args: readonly string[], index: number, option: string): string[] {
  return parseOptionValue(args, index, option)
    .split(",")
    .map((name) => name.trim());
}

function toBuildOptions(push: boolean, targets: readonly string[]): BuildOptions {
  return { push, targets: targets.length > 0 ? targets : undefined };
}

export function parseCliArgs(args: readonly string[]): BuildOptions {
  let push = true;
  const targets: string[] = [];
  let index = 0;
  while (index < args.length) {
    const argument = args[index++];
    if (argument === undefined) break;

    switch (argument) {
      case "--no-push":
        push = false;
        break;
      case "--push":
        push = true;
        break;
      case "-h":
      case "--help":
        printHelpAndExit();
        break;
      case "--only":
      case "--target":
        targets.push(...parseTargetList(args, index++, argument));
        break;
      default:
        throw new Error(`Unknown option: ${argument}`);
    }
  }

  return toBuildOptions(push, targets);
}

function printHelpAndExit(): never {
  console.log(`Usage: pnpm images:build [options]
Registry and platform come only from deploy/images/release.env.
Options:
  --no-push            Build images locally without pushing to remote registry
  --push               Push images after build (default: true)
  --target, --only     Comma-separated list of targets to build (api, migrate, web, backup)
  -h, --help           Show this help message`);
  process.exit(0);
}

function findCommand(name: string): string {
  try {
    return execFileSync("/usr/bin/which", [name], { encoding: "utf8" }).trim();
  } catch {
    return name;
  }
}

const GIT_BIN = findCommand("git");
const DOCKER_BIN = findCommand("docker");
const GITLAB_MAIN = "gitlab/main";
const WEB_ENV_FILE = "deploy/images/web-public.env";

function execGit(args: readonly string[]): string {
  try {
    return execFileSync(GIT_BIN, args, {
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    }).trim();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`git ${args.join(" ")} failed: ${message}`, { cause: error });
  }
}

function isAncestor(ancestor: string, descendant: string): boolean {
  try {
    execGit(["merge-base", "--is-ancestor", ancestor, descendant]);
    return true;
  } catch {
    return false;
  }
}

function checkGitPreconditions(requireLineage: boolean): string {
  const status = execGit(["status", "--porcelain"]);
  if (status.length > 0) {
    throw new Error(`Working tree is dirty. Refusing to build release images.\n${status}`);
  }

  const headSha = execGit(["rev-parse", "HEAD"]);
  // The lineage check guards what gets published. A build that pushes nothing
  // also runs on a checkout that never had the GitLab remote.
  if (requireLineage) assertOnReleaseLineage(headSha);
  return headSha;
}

function assertOnReleaseLineage(headSha: string): void {
  const mainSha = execGit(["rev-parse", GITLAB_MAIN]);
  const isRelated =
    headSha === mainSha || isAncestor("HEAD", GITLAB_MAIN) || isAncestor(GITLAB_MAIN, "HEAD");

  if (!isRelated) {
    throw new Error(`HEAD (${headSha}) is not on ${GITLAB_MAIN} lineage (${mainSha}).`);
  }
}

function loadReleaseConfig(): ReleaseConfig {
  const envPath = resolve(RELEASE_ENV_FILE);
  if (!existsSync(envPath)) {
    throw new Error(
      `Missing release config: ${RELEASE_ENV_FILE}. Refusing to build without a registry and platform.`,
    );
  }
  return readReleaseConfig(readFileSync(envPath, "utf8"));
}

function loadWebPublicEnv(): Record<string, string> {
  const envPath = resolve(WEB_ENV_FILE);
  if (!existsSync(envPath)) {
    throw new Error(`Missing web build config file: ${WEB_ENV_FILE}.`);
  }
  const parsed = parseEnvFile(readFileSync(envPath, "utf8"));

  const requiredKeys = [
    "WR_NEXT_PUBLIC_CLIENT_LOG_FORWARDING",
    "WR_NEXT_PUBLIC_WEB_VITALS",
    "WR_NEXT_PUBLIC_PRODUCT_FEEDBACK_ENABLED",
    "WR_NEXT_PUBLIC_PRODUCT_FEEDBACK_INBOX_ROLES",
  ];

  for (const key of requiredKeys) {
    const resolved = valueOrFallback(process.env[key], parsed[key]);
    if (!resolved) {
      throw new Error(`Missing web config: ${key} (not in env or ${WEB_ENV_FILE}).`);
    }
    parsed[key] = resolved;
  }
  return parsed;
}

function dockerConfigPath(): string {
  const homeDir = process.env.HOME ?? "";
  return process.env.DOCKER_CONFIG
    ? resolve(process.env.DOCKER_CONFIG, "config.json")
    : resolve(homeDir, ".docker", "config.json");
}

function assertRegistryListed(configPath: string, registryHost: string): void {
  const config = JSON.parse(readFileSync(configPath, "utf8")) as {
    readonly auths?: Readonly<Record<string, unknown>>;
  };
  const hasAuth = Object.keys(config.auths ?? {}).some(
    (host) => host === registryHost || host.startsWith(`${registryHost}/`),
  );
  if (!hasAuth) {
    throw new Error(`No auth for '${registryHost}' in ${configPath}.`);
  }
}

function checkDockerAuth(registryHost: string): void {
  const configPath = dockerConfigPath();
  if (!existsSync(configPath)) {
    throw new Error(`Docker config not found at ${configPath}.`);
  }

  try {
    assertRegistryListed(configPath, registryHost);
  } catch (error) {
    if (error instanceof Error && error.message.includes("No auth")) throw error;
    throw new Error(`Failed to read Docker config at ${configPath}`, { cause: error });
  }
}

interface BuildRun {
  readonly commitSha: string;
  readonly push: boolean;
}

function buildTarget(target: ImageTarget, release: ReleaseConfig, run: BuildRun): void {
  const { commitSha, push } = run;
  const fullImageTag = `${release.registry}/${target.name}:${commitSha}`;
  console.log(`\n=== Building ${target.name} -> ${fullImageTag} ===`);

  const args = buildxArgs(target, fullImageTag, { platform: release.platform, push });
  console.log(`Running: ${DOCKER_BIN} ${args.join(" ")}`);
  try {
    execFileSync(DOCKER_BIN, args, { stdio: "inherit" });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    throw new Error(`docker buildx build failed for ${target.name}: ${msg}`, { cause: error });
  }

  if (push) {
    const index = execFileSync(
      DOCKER_BIN,
      ["buildx", "imagetools", "inspect", "--raw", fullImageTag],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );
    assertPlatformInIndex(index, fullImageTag, release.platform);
  }
  console.log(`Successfully built ${fullImageTag}`);
}

export function main(): void {
  const options = parseCliArgs(process.argv.slice(2));
  const release = loadReleaseConfig();
  const commitSha = checkGitPreconditions(options.push);

  if (options.push) {
    checkDockerAuth(release.registry.split("/")[0] ?? "");
  }

  const needsWeb = !options.targets || options.targets.includes("web");
  const webEnv = needsWeb ? loadWebPublicEnv() : {};

  const allTargets = getImageTargets(commitSha, webEnv);
  const targetsToBuild = options.targets
    ? allTargets.filter((candidate) => options.targets?.includes(candidate.name))
    : allTargets;

  if (targetsToBuild.length === 0) {
    throw new Error(`No valid targets selected to build.`);
  }

  for (const target of targetsToBuild) {
    buildTarget(target, release, { commitSha, push: options.push });
  }
  console.log("\nAll requested images built successfully.");
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  try {
    main();
  } catch (error) {
    console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
