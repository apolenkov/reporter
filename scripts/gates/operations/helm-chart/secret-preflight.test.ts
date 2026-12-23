import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";

import { test } from "vitest";

import { assertExited } from "./spawn-assert.fixtures.ts";

const requiredKeys = [
  "DB_PASSWORD",
  "AUTH_JWT_SECRET",
  "PDF_EXPORT_JWT_SECRET",
  "AI_PROVIDER_CONFIG_ENCRYPTION_KEY",
  "KC_ADMIN_PASSWORD",
  "PW_LEAD1",
  "PW_HEAD",
  "PW_VIEWER",
  "PW_ADMIN",
] as const;
const marker = "fixture-secret-value-not-diagnostic";

function shapedSecret(key: (typeof requiredKeys)[number]): string {
  const length = {
    DB_PASSWORD: 32,
    AUTH_JWT_SECRET: 64,
    PDF_EXPORT_JWT_SECRET: 64,
    AI_PROVIDER_CONFIG_ENCRYPTION_KEY: 64,
    KC_ADMIN_PASSWORD: 24,
    PW_LEAD1: 8,
    PW_HEAD: 8,
    PW_VIEWER: 8,
    PW_ADMIN: 8,
  }[key];
  const prefix = key.startsWith("PW_") ? `Wr-${key.slice(3).toLowerCase()}-` : "";
  return prefix + "a".repeat(length);
}

type SetupOwner = "tester-kit" | "local-prod";

function copySetupSources(root: string, owner: SetupOwner): void {
  const sources = ["shared/proc.ts", "shared/secrets.ts", `${owner}/setup.ts`];
  if (owner === "tester-kit") sources.push("tester-kit/env.ts");
  for (const source of sources)
    copyFileSync(resolve("deploy", source), join(root, "deploy", source));
}

function setupFixture(owner: SetupOwner, missing: string | null, empty: boolean) {
  mkdirSync(resolve("output"), { recursive: true });
  const root = mkdtempSync(resolve("output/d37-f07-secret-"));
  const here = join(root, "deploy", owner),
    bin = join(root, "bin"),
    state = join(root, "state"),
    events = join(root, "events");
  const shared = join(root, "deploy/shared");
  for (const path of [shared, here, bin, state]) mkdirSync(path, { recursive: true });
  copySetupSources(root, owner);
  for (const name of ["idp.key", "idp.crt"])
    writeFileSync(join(state, name), "synthetic certificate marker\n");
  for (const name of ["realm.template.json", "keycloak.yaml", "mailpit.yaml"])
    writeFileSync(join(here, name), "{}\n");
  mkdirSync(join(here, "keycloak-theme"));
  writeFileSync(join(here, "keycloak-theme/roles.js.tpl"), "// fixture\n");
  // Both owners check the shape of an existing file, so the valid flow needs
  // shaped values; the refusal cases keep the leak marker.
  const valueFor = (key: (typeof requiredKeys)[number]) =>
    missing === null ? shapedSecret(key) : marker;
  writeFileSync(
    join(state, "secrets.env"),
    `${requiredKeys
      .flatMap((key) =>
        key === missing && !empty ? [] : [`${key}='${key === missing ? "" : valueFor(key)}'`],
      )
      .join("\n")}\n`,
    { mode: 0o600 },
  );
  const stub = (name: string, body: string) => {
    writeFileSync(join(bin, name), `#!/bin/bash\nset -euo pipefail\n${body}\n`, { mode: 0o700 });
  };
  stub("openssl", 'printf "fixture-certificate"');
  stub("envsubst", "cat");
  stub(
    "kubectl",
    String.raw`printf 'mutation\n' >> "$TEST_EVENTS"
case "$*" in *'apply -f -'*) cat >/dev/null ;; esac`,
  );
  try {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      PATH: `${bin}:${process.env.PATH ?? ""}`,
      STATE_DIR: state,
      NS: "wr-tester",
      KUBECONFIG: "/dev/null",
      TEST_EVENTS: events,
    };
    // A missing synthetic key must not be supplied by the parent machine.
    for (const key of requiredKeys) Reflect.deleteProperty(env, key);
    const result = spawnSync(process.execPath, [join(here, "setup.ts")], {
      encoding: "utf8",
      timeout: 15_000,
      env,
    });
    return {
      result,
      mutated: existsSync(events) ? readFileSync(events, "utf8") : "",
    };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

for (const owner of ["tester-kit", "local-prod"] as const) {
  test.each(requiredKeys)(
    `${owner} rejects empty consumed key %s before Kubernetes mutation`,
    (key) => {
      const { result, mutated } = setupFixture(owner, key, true);
      assertExited(result);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, new RegExp(key, "u"));
      assert.equal(mutated, "");
      assert.ok(!`${result.stdout}${result.stderr}`.includes(marker));
    },
  );
  test(`${owner} rejects unset consumed key before mutation`, () => {
    const { result, mutated } = setupFixture(owner, "AUTH_JWT_SECRET", false);
    assertExited(result);
    assert.notEqual(result.status, 0);
    assert.equal(mutated, "");
    assert.match(result.stderr, /AUTH_JWT_SECRET/u);
  });
  test(`${owner} preserves the valid existing-secret setup flow`, () => {
    const { result, mutated } = setupFixture(owner, null, false);
    assert.equal(result.status, 0, result.stderr);
    assert.notEqual(mutated, "");
  });
}
