#!/usr/bin/env node
// LOCAL STAND-IN bootstrap (OrbStack/any dev cluster). Generates every secret
// into $STATE_DIR (outside Git), creates the namespace and the two Secrets, and
// deploys Keycloak + Mailpit. Re-running reuses existing files.
//   STATE_DIR=... deploy/local-prod/setup.ts
import {
  chmodSync,
  closeSync,
  existsSync,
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
  output,
  pipeline,
  say,
  sourceEnv,
  withCleanup,
} from "../shared/proc.ts";
import {
  env,
  requireSecrets,
  requireSecretShapes,
  SECRET_SPECS,
} from "../shared/secrets.ts";

const PRIVATE_DIRECTORY = 0o700;
const PRIVATE_FILE = 0o600;
const SECRET_UMASK = 0o077;
const HERE = import.meta.dirname;
const NS = process.env.NS || "wr-local-prod";

async function publicKey(args: string, file: string): Promise<string> {
  const result = await capture("openssl", args.split(" "));
  if (result.status !== 0) {
    fail(`Invalid ${file}: restore a valid matching IdP pair before retrying.`);
  }
  return result.text;
}

async function ensureIdentity(): Promise<void> {
  if (!existsSync("idp.key") && !existsSync("idp.crt")) {
    const request =
      "req -x509 -newkey rsa:2048 -nodes -days 3650 -subj /CN=weeklyreport -keyout idp.key -out idp.crt";
    await check("openssl", request.split(" "));
  }
  if (!isFile("idp.key") || !isFile("idp.crt")) {
    fail(
      "Incomplete IdP identity: restore both idp.key and idp.crt before retrying.",
    );
  }
  const certificate = await publicKey(
    "x509 -in idp.crt -pubkey -noout",
    "idp.crt",
  );
  const key = await publicKey("pkey -in idp.key -pubout", "idp.key");
  if (certificate !== key) {
    fail(
      "Mismatched idp.crt and idp.key: restore a matching IdP pair before retrying.",
    );
  }
}

async function writeSecrets(partial: string): Promise<void> {
  const lines: string[] = [];
  for (const { name, bytes, prefix } of SECRET_SPECS) {
    const random = await capture("openssl", ["rand", "-hex", String(bytes)]);
    // A short password would pass the required-secret check: refuse here, so
    // that no secrets.env is published.
    if (random.status !== 0) fail(`could not generate ${name}`);
    lines.push(`${name}=${prefix}${random.text}\n`);
  }
  const descriptor = openSync(partial, "w");
  await check("cat", [], { input: lines.join(""), stdout: descriptor });
  closeSync(descriptor);
  chmodSync(partial, PRIVATE_FILE);
  renameSync(partial, "secrets.env");
}

// Publish atomically: the temporary file lives in the current directory
// (STATE_DIR, possibly relative), so an interrupted generation leaves no
// partial secrets.env for the existence gate here to reuse.
async function ensureSecrets(): Promise<void> {
  if (isFile("secrets.env")) return;
  process.umask(SECRET_UMASK);
  const partial = await output("mktemp", ["./secrets.env.XXXXXX"]);
  await withCleanup(
    () => writeSecrets(partial),
    (status) => {
      rmSync(partial, { force: true });
      return Promise.resolve(status);
    },
  );
}

async function der(args: string): Promise<string> {
  const result = await capture("openssl", args.split(" "));
  if (result.status !== 0) exit(result.status);
  return result.raw.toString("base64");
}

async function apply(args: readonly string[], namespace: readonly string[]) {
  const status = await pipeline(
    ["kubectl", [...args, "--dry-run=client", "-o", "yaml"]],
    ["kubectl", [...namespace, "apply", "-f", "-"]],
  );
  if (status !== 0) exit(status);
}

async function createResources(): Promise<void> {
  await apply(["create", "namespace", NS], []);
  const scoped = ["-n", NS];
  const literals = [
    "DB_PASSWORD",
    "AUTH_JWT_SECRET",
    "PDF_EXPORT_JWT_SECRET",
    "AI_PROVIDER_CONFIG_ENCRYPTION_KEY",
  ].map((name) => `--from-literal=${name}=${env(name)}`);
  const application = ["create", "secret", "generic", "weeklyreport-secrets"];
  await apply([...scoped, ...application, ...literals], scoped);
  const realm = ["create", "secret", "generic", "keycloak-realm"];
  const password = `--from-literal=ADMIN_PASSWORD=${env("KC_ADMIN_PASSWORD")}`;
  await apply(
    [...scoped, ...realm, "--from-file=realm.json", password],
    scoped,
  );
  const manifests = [`${HERE}/keycloak.yaml`, `${HERE}/mailpit.yaml`];
  await check("kubectl", [
    ...scoped,
    "apply",
    ...manifests.flatMap((file) => ["-f", file]),
  ]);
  const rollout =
    "rollout status deploy/keycloak deploy/mailpit --timeout=300s";
  await check("kubectl", [...scoped, ...rollout.split(" ")]);
}

await main(async () => {
  const origin = process.env.APP_ORIGIN || "http://localhost:8080";
  process.env.APP_ORIGIN = origin;
  const stateDir =
    process.env.STATE_DIR ||
    fail(`${process.argv[1] ?? ""}: set STATE_DIR to a directory outside Git`);
  mkdirSync(stateDir, { recursive: true });
  chmodSync(stateDir, PRIVATE_DIRECTORY);
  process.chdir(stateDir);

  await ensureIdentity();
  await ensureSecrets();
  Object.assign(process.env, await sourceEnv("./secrets.env"));
  requireSecrets();
  requireSecretShapes();

  process.env.IDP_CERT_B64 = await der("x509 -in idp.crt -outform der");
  process.env.IDP_KEY_B64 = await der(
    "pkcs8 -topk8 -nocrypt -in idp.key -outform der",
  );
  const template = openSync(`${HERE}/realm.template.json`, "r");
  const realm = openSync("realm.json", "w");
  await check("envsubst", [], { stdin: template, stdout: realm });
  closeSync(template);
  closeSync(realm);
  // value for api.env.KEYCLOAK_SAML_CERT
  writeFileSync("idp-cert.b64", env("IDP_CERT_B64"));

  await createResources();
  say(
    `IdP cert: ${stateDir}/idp-cert.b64 ; passwords: ${stateDir}/secrets.env`,
  );
});
