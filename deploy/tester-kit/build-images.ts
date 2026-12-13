#!/usr/bin/env node
// Build the four stand images on this machine (no registry needed), then start the stand.
//   build-images.ts [--tag <git-sha>]      default tag = HEAD of this checkout
// Needs Docker. The first build takes 10-15 minutes and downloads packages, so it needs network.
import {
  check,
  fail,
  hasTool,
  main,
  optionValue,
  output,
  run,
  say,
} from "../shared/proc.ts";
import { REPO } from "./env.ts";

const USAGE_STATUS = 2;
const API_DOCKERFILE = "Dockerfile.api";

function parseTag(args: readonly string[]): string {
  let tag = "";
  const rest = [...args];
  for (let flag = rest.shift(); flag !== undefined; flag = rest.shift()) {
    if (flag !== "--tag") {
      const usage = `Usage: ${process.argv[1] ?? ""} [--tag <git-sha>]`;
      fail(usage, USAGE_STATUS);
    }
    tag = optionValue(rest.shift(), "--tag needs a value");
  }
  return tag;
}

const buildArgs = (tag: string, args: readonly string[]): string[] => [
  "build",
  "-q",
  "--build-arg",
  `BUILD_VERSION=${tag}`,
  ...args,
];

const build = (tag: string, ...args: string[]): Promise<void> =>
  check("docker", buildArgs(tag, args), { stdout: "ignore" });

async function buildAll(tag: string): Promise<void> {
  say(`Building wr/{api,migrate,web,backup}:${tag} ...`);
  await build(tag, "-f", API_DOCKERFILE, "-t", `wr/api:${tag}`, ".");
  await build(
    tag,
    ...["-f", API_DOCKERFILE, "--target", "migrator"],
    ...["-t", `wr/migrate:${tag}`, "."],
  );
  const settings = [
    "API_URL=http://api:3001",
    "NEXT_PUBLIC_AUTH_STUB=false",
    "NEXT_PUBLIC_DEV_ROLE_SWITCHER=false",
    `NEXT_PUBLIC_APP_VERSION=${tag}`,
    "NEXT_PUBLIC_CLIENT_LOG_FORWARDING=false",
    "NEXT_PUBLIC_WEB_VITALS=false",
    "NEXT_PUBLIC_PRODUCT_FEEDBACK_ENABLED=false",
    "NEXT_PUBLIC_PRODUCT_FEEDBACK_INBOX_ROLES=admin",
  ].flatMap((setting) => ["--build-arg", setting]);
  await build(
    tag,
    ...["-f", "Dockerfile.web", "-t", `wr/web:${tag}`],
    ...settings,
    ".",
  );
  await build(
    tag,
    ...["-f", "deploy/postgres/Dockerfile.backup"],
    ...["-t", `wr/backup:${tag}`, "deploy/postgres"],
  );
}

// A failed network at build time can leave the Prisma schema engine out of the migrate image;
// the stand then fails on migration. Rebuild its dependency layer once if it is missing.
async function enginePresent(tag: string): Promise<boolean> {
  const probe =
    "ls /app/node_modules/.pnpm/@prisma+engines@*/node_modules/@prisma/engines | grep -q schema-engine";
  const args = ["run", "--rm", "--entrypoint", "sh", `wr/migrate:${tag}`];
  return (await run("docker", [...args, "-c", probe])) === 0;
}

async function ensureEngine(tag: string): Promise<void> {
  if (await enginePresent(tag)) return;
  say(
    "Prisma schema engine missing in wr/migrate; rebuilding its dependency layer ...",
  );
  await build(
    tag,
    ...["-f", API_DOCKERFILE, "--target", "migrator"],
    ...["--no-cache-filter", "migrator-deps", "-t", `wr/migrate:${tag}`, "."],
  );
  if (!(await enginePresent(tag))) {
    fail(
      "Prisma schema engine is still missing: check the network and re-run.",
    );
  }
}

await main(async () => {
  let tag = parseTag(process.argv.slice(2));
  if (!hasTool("docker")) fail("Missing tool: docker");
  tag ||= await output("git", ["-C", REPO, "rev-parse", "HEAD"]);
  process.chdir(REPO);
  await buildAll(tag);
  await ensureEngine(tag);
  say(`Done. Start the stand: deploy/tester-kit/start.ts --tag ${tag}`);
});
