#!/usr/bin/env node
// Start the tester stand in the local Kubernetes cluster (namespace wr-tester).
//   start.ts [--tag <git-sha>] [--registry <repo-prefix>]
// Uses wr/* images built on this machine by build-images.ts (tag defaults to the newest one).
// --registry <prefix> pulls from a registry instead; login: REGISTRY_USER=... REGISTRY_PASSWORD=...
import { readFileSync, rmSync, writeFileSync } from "node:fs";

import {
  capture,
  check,
  exit,
  fail,
  hasTool,
  main,
  optionValue,
  output,
  pause,
  pipeline,
  QUIET,
  run,
  say,
  sourceEnv,
  warn,
  withCleanup,
} from "../shared/proc.ts";
import { env } from "../shared/secrets.ts";
import { APP_PORT, HERE, KC_PORT, MAIL_PORT, NS, pfStart, REPO, STATE_DIR } from "./env.ts";

const USAGE_STATUS = 2;
const HEALTH_ATTEMPTS = 60;
const HEALTH_WAIT = 2;
const APP_URL = `http://localhost:${APP_PORT}`;

interface Images {
  registry: string;
  tag: string;
}

function parseArguments(args: readonly string[]): Images {
  const images: Images = { registry: "wr", tag: "" };
  const rest = [...args];
  for (let flag = rest.shift(); flag !== undefined; flag = rest.shift()) {
    if (flag === "--tag") {
      images.tag = optionValue(rest.shift(), "--tag needs a value");
    } else if (flag === "--registry") {
      images.registry = optionValue(rest.shift(), "--registry needs a value");
    } else {
      const usage = "[--tag <sha>] [--registry <prefix>]";
      fail(`Usage: ${process.argv[1] ?? ""} ${usage}`, USAGE_STATUS);
    }
  }
  return images;
}

function requireTools(): void {
  for (const tool of "kubectl helm openssl envsubst curl lsof pnpm node".split(" ")) {
    if (!hasTool(tool)) fail(`Missing tool: ${tool} (see README.md)`);
  }
}

async function preflight(): Promise<string> {
  requireTools();
  const context = await output("kubectl", ["config", "current-context"]);
  if (context !== "orbstack" && context !== "docker-desktop") {
    warn(`Kubernetes context is '${context}', not a local one (orbstack, docker-desktop).`);
    fail("Switch with: kubectl config use-context orbstack   (or docker-desktop)");
  }
  if ((await run("kubectl", ["cluster-info"], QUIET)) !== 0) {
    fail(`Cluster '${context}' is not reachable. Start Kubernetes first.`);
  }
  return context;
}

async function newestTag(registry: string): Promise<string> {
  if (registry !== "wr") {
    return output("git", ["-C", REPO, "rev-parse", "HEAD"]);
  }
  const list = await output("docker", ["images", "wr/api", "--format", "{{.Tag}}"]);
  return list.split("\n")[0] ?? "";
}

async function requireLocalImages(tag: string): Promise<void> {
  for (const image of ["api", "migrate", "web", "backup"]) {
    const args = ["image", "inspect", `wr/${image}:${tag}`];
    if ((await run("docker", args, QUIET)) !== 0) {
      fail(
        `Image wr/${image}:${tag} is missing: run deploy/tester-kit/build-images.ts --tag ${tag}.`,
      );
    }
  }
}

async function resolveImages(images: Images): Promise<Images> {
  const tag = images.tag ? images.tag : await newestTag(images.registry);
  const resolved = { registry: images.registry, tag };
  if (!tag) {
    fail("No wr/* images on this machine: run deploy/tester-kit/build-images.ts first.");
  }
  if (resolved.registry === "wr") await requireLocalImages(tag);
  return resolved;
}

// The same document `kubectl create secret docker-registry` would build.
// JSON.stringify escapes every control character, so it stays valid JSON.
function dockerConfig(registry: string, user: string, password: string): string {
  const host = registry.split("/")[0] ?? "";
  const auth = Buffer.from(`${user}:${password}`).toString("base64");
  const auths = { [host]: { username: user, password, auth } };
  return `${JSON.stringify({ auths })}\n`;
}

async function applyPullSecret(file: string): Promise<void> {
  const create = [
    ...["-n", NS, "create", "secret", "generic", "regcred"],
    "--type=kubernetes.io/dockerconfigjson",
    `--from-file=.dockerconfigjson=${file}`,
    ...["--dry-run=client", "-o", "yaml"],
  ];
  const status = await pipeline(["kubectl", create], ["kubectl", ["apply", "-f", "-"]]);
  if (status !== 0) exit(status);
}

// kubectl has no stdin flag for --docker-password; keep the credentials in a
// private file under the 700 STATE_DIR and hand kubectl only its path.
async function pullArguments(registry: string): Promise<string[]> {
  const user = process.env.REGISTRY_USER;
  if (!user) return [];
  const password = process.env.REGISTRY_PASSWORD;
  if (!password) fail(`${process.argv[1] ?? ""}: set REGISTRY_PASSWORD`);
  const file = await output("mktemp", [`${STATE_DIR}/dockerconfigjson.XXXXXX`]);
  await withCleanup(
    async () => {
      writeFileSync(file, dockerConfig(registry, user, password));
      await applyPullSecret(file);
    },
    (status) => {
      rmSync(file, { force: true });
      return Promise.resolve(status);
    },
  );
  return ["--set", "images.pullSecret=regcred"];
}

function idpCertificate(): string {
  try {
    return readFileSync(`${STATE_DIR}/idp-cert.b64`, "utf8").replace(/\n$/u, "");
  } catch (error) {
    warn(error instanceof Error ? error.message : String(error));
    return "";
  }
}

async function install(images: Images, pull: readonly string[]): Promise<void> {
  const settings = [
    `api.env.FRONTEND_URL=${APP_URL}`,
    `api.env.APP_BASE_URL=${APP_URL}`,
    `api.env.KEYCLOAK_SAML_CALLBACK_URL=${APP_URL}/auth/saml/callback`,
    `api.env.KEYCLOAK_SAML_ENTRY_POINT=http://localhost:${KC_PORT}/realms/weeklyreport/protocol/saml`,
  ].flatMap((setting) => ["--set", setting]);
  await check("helm", [
    ...["upgrade", "--install", "weeklyreport"],
    ...[`${REPO}/deploy/helm/weeklyreport`, "-n", NS],
    ...["-f", `${HERE}/values-tester.yaml`],
    ...["--set", `images.registry=${images.registry}`],
    ...["--set", `images.tag=${images.tag}`],
    ...pull,
    ...settings,
    ...["--set-string", `api.env.KEYCLOAK_SAML_CERT=${idpCertificate()}`],
    ...["--wait", "--timeout", "10m"],
  ]);
}

// First start: the schema is migrated by the api pod, demo data and roles are
// loaded here. A failed count is not an empty table — refuse instead of
// resetting a stand that is not proven empty.
async function seedWhenEmpty(): Promise<void> {
  const query = ["psql", "-U", "weeklyreport", "-d", "weeklyreport_e2e", "-Atc"];
  const count = await capture("kubectl", [
    ...["-n", NS, "exec", "statefulset/postgres", "--"],
    ...query,
    'SELECT count(*) FROM "User"',
  ]);
  if (count.status !== 0) {
    fail("Could not count users (psql error above); refusing to reset.");
  }
  if (!/^\d+$/u.test(count.text)) fail("Invalid user count; refusing to reset.");
  if (count.text === "0") {
    await check("node", [`${HERE}/reset.ts`, "--yes"]);
  }
}

async function ready(): Promise<boolean> {
  const args = ["-s", "--max-time", "5", "-o", "/dev/null"];
  const probe = [...args, "-w", "%{http_code}", `${APP_URL}/health/ready`];
  return (await capture("curl", probe)).text === "200";
}

async function awaitReady(): Promise<void> {
  for (let attempt = 0; attempt < HEALTH_ATTEMPTS; attempt += 1) {
    if (await ready()) break;
    await pause(HEALTH_WAIT);
  }
  if (!(await ready())) {
    fail(`/health/ready is not 200. See: kubectl -n ${NS} logs deploy/api`);
  }
}

async function report(): Promise<void> {
  Object.assign(process.env, await sourceEnv(`${STATE_DIR}/secrets.env`));
  say(`
WeeklyReport is ready: /health/ready = 200
  App        ${APP_URL}   (sign in with SAML)
  Mailpit    http://localhost:${MAIL_PORT}   (all e-mails)
  Keycloak   http://localhost:${KC_PORT}   (admin / password in ${STATE_DIR}/secrets.env)
Users (password):
  lead1@weeklyreport.local    ${env("PW_LEAD1")}   (lead)
  head@weeklyreport.local     ${env("PW_HEAD")}   (head)
  viewer@weeklyreport.local   ${env("PW_VIEWER")}   (viewer)
  admin@weeklyreport.local    ${env("PW_ADMIN")}   (admin)
Reset data: reset.ts | stop: stop.ts`);
}

await main(async () => {
  const requested = parseArguments(process.argv.slice(2));
  const context = await preflight();
  const images = await resolveImages(requested);
  say(`Context: ${context} | namespace: ${NS} | images: ${images.registry}/*:${images.tag}`);
  await check("node", [`${HERE}/setup.ts`]);
  await install(images, await pullArguments(images.registry));
  await pfStart({ name: "app", service: "edge", localPort: APP_PORT, remotePort: "8080" });
  await pfStart({ name: "keycloak", service: "keycloak", localPort: KC_PORT, remotePort: "8080" });
  await pfStart({ name: "mailpit", service: "mailpit", localPort: MAIL_PORT, remotePort: "8025" });
  await seedWhenEmpty();
  await awaitReady();
  await report();
});
