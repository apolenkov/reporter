#!/usr/bin/env node
// TESTER KIT bootstrap (OrbStack or Docker Desktop with Kubernetes).
// Generates secrets and the IdP key into $STATE_DIR (outside Git), creates the namespace,
// the two Secrets, Keycloak and Mailpit. Called by start.ts; re-running reuses secrets.
import {
  chmodSync,
  closeSync,
  mkdirSync,
  openSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";

import {
  capture,
  check,
  exit,
  fail,
  isFile,
  main,
  pipeline,
  say,
  sourceEnv,
  valueOrFallback,
} from "../shared/proc.ts";
import { env, requireSecrets, requireSecretShapes, SECRET_SPECS } from "../shared/secrets.ts";
import { APP_PORT, HERE, KC_PORT, NS, STATE_DIR } from "./env.ts";

const PRIVATE_DIRECTORY = 0o700;
const SECRET_UMASK = 0o077;

// Stops the run with a non-zero exit before any kubectl call. Secret values are never printed.
const abort = (message: string): never => fail(`ERROR: ${message}`);

// openssl errors stay on stderr. Files are written under temporary names and
// renamed only on success, so a failed run never leaves a half-written key pair.
async function ensureIdentity(): Promise<void> {
  if (isFile("idp.key") && isFile("idp.crt")) return;
  say("Generating SAML IdP certificate...");
  const request =
    "req -x509 -newkey rsa:2048 -nodes -days 3650 -subj /CN=weeklyreport -keyout idp.key.tmp -out idp.crt.tmp";
  const result = await capture("openssl", request.split(" "), {
    stdout: "inherit",
  });
  if (result.status !== 0) {
    rmSync("idp.key.tmp", { force: true });
    rmSync("idp.crt.tmp", { force: true });
    abort("could not generate the SAML IdP certificate");
  }
  renameSync("idp.key.tmp", "idp.key");
  renameSync("idp.crt.tmp", "idp.crt");
}

// Every value is computed before the file is written; a failed rand call stops here.
async function ensureSecrets(): Promise<void> {
  if (isFile("secrets.env")) return;
  say("Generating secrets...");
  process.umask(SECRET_UMASK);
  const lines: string[] = [];
  for (const { name, bytes, prefix } of SECRET_SPECS) {
    const random = await capture("openssl", ["rand", "-hex", String(bytes)]);
    if (random.status !== 0) abort(`could not generate ${name}`);
    lines.push(`${name}=${prefix}${random.text}\n`);
  }
  const partial = openSync("secrets.env.tmp", "w");
  await check("cat", [], { input: lines.join(""), stdout: partial });
  closeSync(partial);
  renameSync("secrets.env.tmp", "secrets.env");
  say(`✓ Secrets created at ${STATE_DIR}/secrets.env`);
}

async function derBase64(args: string, subject: string): Promise<string> {
  const result = await capture("openssl", args.split(" "));
  if (result.status !== 0) abort(`could not encode ${subject}`);
  return result.raw.toString("base64");
}

async function render(
  template: string,
  target: string,
  variables: readonly string[] = [],
): Promise<void> {
  const input = openSync(template, "r");
  const rendered = openSync(target, "w");
  await check("envsubst", variables, { stdin: input, stdout: rendered });
  closeSync(input);
  closeSync(rendered);
}

async function kubectlApply(
  source: readonly [string, readonly string[]],
  namespace: readonly string[] = ["-n", NS],
): Promise<void> {
  const status = await pipeline(source, ["kubectl", [...namespace, "apply", "-f", "-"]]);
  if (status !== 0) exit(status);
}

const create = (...args: string[]): readonly [string, string[]] => [
  "kubectl",
  ["-n", NS, "create", ...args, "--dry-run=client", "-o", "yaml"],
];

async function createNamespace(): Promise<void> {
  say(`Creating namespace ${NS}...`);
  await kubectlApply(
    ["kubectl", ["create", "namespace", NS, "--dry-run=client", "-o", "yaml"]],
    [],
  );
}

async function createSecrets(): Promise<void> {
  say("Creating Kubernetes secrets...");
  const literal = (name: string): string => `--from-literal=${name}=${env(name)}`;
  await kubectlApply(
    create(
      "secret",
      "generic",
      "weeklyreport-secrets",
      literal("DB_PASSWORD"),
      literal("AUTH_JWT_SECRET"),
      literal("PDF_EXPORT_JWT_SECRET"),
      literal("AI_PROVIDER_CONFIG_ENCRYPTION_KEY"),
    ),
  );
  await kubectlApply(
    create(
      "secret",
      "generic",
      "keycloak-realm",
      "--from-file=realm.json",
      `--from-literal=ADMIN_PASSWORD=${env("KC_ADMIN_PASSWORD")}`,
    ),
  );
}

async function createThemeConfig(): Promise<void> {
  await kubectlApply(
    create(
      "configmap",
      "keycloak-theme",
      `--from-file=theme.properties=${HERE}/keycloak-theme/theme.properties`,
      "--from-file=roles.js",
      `--from-file=roles.css=${HERE}/keycloak-theme/roles.css`,
    ),
  );
}

async function createResources(): Promise<void> {
  await createNamespace();
  await createSecrets();
  await createThemeConfig();
}

async function deploy(): Promise<void> {
  say("Deploying Keycloak and Mailpit...");
  const manifest = openSync(`${HERE}/keycloak.yaml`, "r");
  const status = await pipeline(
    ["envsubst", ["$KC_ORIGIN"], { stdin: manifest }],
    ["kubectl", ["-n", NS, "apply", "-f", "-"]],
  );
  closeSync(manifest);
  if (status !== 0) exit(status);
  await check("kubectl", ["-n", NS, "apply", "-f", `${HERE}/mailpit.yaml`]);
  say("Waiting for deployments...");
  const rollout = "rollout status deploy/keycloak deploy/mailpit --timeout=300s";
  await check("kubectl", ["-n", NS, ...rollout.split(" ")]);
  say("✓ Infrastructure ready");
}

// Relative paths of the generated files resolve inside the private STATE_DIR.
function enterStateDirectory(): void {
  mkdirSync(STATE_DIR, { recursive: true });
  chmodSync(STATE_DIR, PRIVATE_DIRECTORY);
  process.chdir(STATE_DIR);
}

// IdP identity for the Keycloak realm.
async function renderRealm(): Promise<void> {
  process.env.IDP_CERT_B64 = await derBase64(
    "x509 -in idp.crt -outform der",
    "the IdP certificate",
  );
  process.env.IDP_KEY_B64 = await derBase64(
    "pkcs8 -topk8 -nocrypt -in idp.key -outform der",
    "the IdP key",
  );
  await render(`${HERE}/realm.template.json`, "realm.json");
  writeFileSync("idp-cert.b64", env("IDP_CERT_B64"));
}

// Login theme with role buttons; the passwords come from secrets.env, outside Git.
async function renderLoginTheme(): Promise<void> {
  const passwords = ["PW_LEAD1", "PW_HEAD", "PW_VIEWER", "PW_ADMIN"];
  await render(`${HERE}/keycloak-theme/roles.js.tpl`, "roles.js", [
    passwords.map((name) => `\${${name}}`).join(" "),
  ]);
}

await main(async () => {
  const appOrigin = valueOrFallback(process.env.APP_ORIGIN, `http://localhost:${APP_PORT}`);
  const kcOrigin = valueOrFallback(process.env.KC_ORIGIN, `http://localhost:${KC_PORT}`);
  Object.assign(process.env, { APP_ORIGIN: appOrigin, KC_ORIGIN: kcOrigin });

  enterStateDirectory();

  await ensureIdentity();
  await ensureSecrets();
  Object.assign(process.env, await sourceEnv("./secrets.env"));
  requireSecrets();
  requireSecretShapes();

  await renderRealm();
  await renderLoginTheme();

  await createResources();
  await deploy();
});
