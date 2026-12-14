import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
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

import { SECRET_SPECS } from "../../../deploy/shared/secrets.ts";
import { assertExited } from "./spawn-assert.fixtures.ts";

const setupScript = resolve("deploy/tester-kit/setup.ts");
const fixtureRoots = new Set<string>();
const fixtureRandomHex = "00112233445566778899aabbccddeeff";

afterEach(() => {
  for (const root of fixtureRoots) {
    rmSync(root, { recursive: true, force: true });
  }
  fixtureRoots.clear();
});

// Every external command setup.ts shells out to is a PATH stub that records its
// argv. openssl fails on the step named by FAIL_AT; kubectl must never be reached.
const writeStub = (bin: string, name: string, body: string): void => {
  const file = join(bin, name);
  writeFileSync(
    file,
    `#!/bin/sh\nprintf '%s %s\\n' '${name}' "$*" >> "$PROBE_LOG"\n${body}\n`,
  );
  chmodSync(file, 0o755);
};

const OPENSSL_STUB = `case "$1" in
  req)
    echo "openssl: req failed (stub)" >&2
    exit 1 ;;
  rand)
    if [ "$FAIL_AT" = rand4 ] && [ "$3" = 4 ]; then
      echo "openssl: rand 4 failed (stub)" >&2
      exit 1
    fi
    # 2 * N hex characters for N bytes, as openssl prints them.
    printf '%s' ${fixtureRandomHex.repeat(4)} | cut -c1-$(($3 * 2)) ;;
  x509|pkcs8)
    if [ "$FAIL_AT" = "$1" ]; then
      echo "openssl: $1 failed (stub)" >&2
      exit 1
    fi
    printf 'der' ;;
  *)
    echo "unexpected openssl call: $1" >&2
    exit 1 ;;
esac
exit 0`;

type FailAt = "req" | "rand4" | "x509" | "none";

// Synthetic values in the generated shape, assembled at run time from the specs.
const shapedSecrets = (): Record<string, string> =>
  Object.fromEntries(
    SECRET_SPECS.map(({ name, bytes, prefix }) => [
      name,
      prefix + "a".repeat(bytes * 2),
    ]),
  );
const secretsFile = (values: Record<string, string>): string =>
  Object.entries(values)
    .map(([name, value]) => `${name}=${value}\n`)
    .join("");

const runSetup = (
  failAt: FailAt,
  existingIdp: boolean,
  existingSecrets?: string,
) => {
  const directory = mkdtempSync(join(tmpdir(), "tester-kit-setup-"));
  fixtureRoots.add(directory);
  const bin = join(directory, "bin");
  const stateDir = join(directory, "state");
  const probeLog = join(directory, "probe.log");
  mkdirSync(bin);
  mkdirSync(stateDir);
  writeStub(bin, "openssl", OPENSSL_STUB);
  writeStub(bin, "kubectl", "exit 0");
  // Template rendering is not under test; envsubst passes its stdin through.
  writeStub(bin, "envsubst", "cat");
  if (existingIdp) {
    writeFileSync(join(stateDir, "idp.key"), "fixture-key\n");
    writeFileSync(join(stateDir, "idp.crt"), "fixture-cert\n");
  }
  if (existingSecrets !== undefined)
    writeFileSync(join(stateDir, "secrets.env"), existingSecrets, {
      mode: 0o600,
    });

  const result = spawnSync(process.execPath, [setupScript], {
    encoding: "utf8",
    env: {
      PATH: `${bin}:/usr/bin:/bin`,
      HOME: directory,
      STATE_DIR: stateDir,
      PROBE_LOG: probeLog,
      FAIL_AT: failAt,
    },
  });
  const probe = existsSync(probeLog) ? readFileSync(probeLog, "utf8") : "";
  return {
    ...(result.error ? { error: result.error } : {}),
    status: result.status,
    stderr: result.stderr,
    output: `${result.stdout}${result.stderr}`,
    probe,
    stateDir,
  };
};

test("setup.ts stops before kubectl when the IdP certificate request fails and shows the openssl error", () => {
  const run = runSetup("req", false);

  assertExited(run);
  assert.notEqual(run.status, 0);
  assert.match(run.output, /openssl: req failed \(stub\)/);
  assert.doesNotMatch(run.probe, /^kubectl /m);
});

test("setup.ts stops before kubectl when one password segment fails to generate and writes no half-empty secrets", () => {
  const run = runSetup("rand4", true);

  assertExited(run);
  assert.notEqual(run.status, 0);
  assert.doesNotMatch(run.probe, /^kubectl /m);
  assert.equal(existsSync(join(run.stateDir, "secrets.env")), false);
  assert.doesNotMatch(run.output, new RegExp(fixtureRandomHex));
});

test("setup.ts stops before kubectl when the IdP certificate DER export fails", () => {
  const run = runSetup("x509", true);

  assertExited(run);
  assert.notEqual(run.status, 0);
  assert.match(run.output, /openssl: x509 failed \(stub\)/);
  assert.doesNotMatch(run.probe, /^kubectl /m);
});

test("setup.ts goes on to Kubernetes with an existing secrets.env in the generated shape", () => {
  const run = runSetup("none", true, secretsFile(shapedSecrets()));

  assertExited(run);
  assert.equal(run.status, 0, run.output);
  assert.match(run.probe, /^kubectl /m);
});

test.each([
  ["PW_LEAD1", "Wr-lead1-"],
  ["DB_PASSWORD", "c0ffee"],
  ["PW_ADMIN", "Wr-admin-zzzzzzzz"],
  ["KC_ADMIN_PASSWORD", "A".repeat(24)],
  ["AUTH_JWT_SECRET", `${"b".repeat(63)}Q`],
] as const)(
  "setup.ts refuses an existing secrets.env with a malformed %s before kubectl and never prints a value",
  (bad, value) => {
    const values = { ...shapedSecrets(), [bad]: value };
    const contents = secretsFile(values);
    const run = runSetup("none", true, contents);

    assertExited(run);
    assert.notEqual(run.status, 0);
    assert.doesNotMatch(run.probe, /^kubectl /m);
    assert.match(
      run.stderr,
      new RegExp(`Invalid secret ${bad} in secrets.env`, "u"),
    );
    assert.equal(
      readFileSync(join(run.stateDir, "secrets.env"), "utf8"),
      contents,
    );
    for (const [name, secret] of Object.entries(values)) {
      // The bare prefix is part of the message itself.
      if (secret === "Wr-lead1-") continue;
      assert.ok(
        !run.output.includes(secret),
        `the value of ${name} was printed`,
      );
    }
  },
);
