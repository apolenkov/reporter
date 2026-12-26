import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, onTestFinished, test } from "vitest";

import { AGENT_BROWSER_VERSION } from "../../../e2e/setup/environment/agent-browser-version.js";

// Control for the CI `dependency-scan` gate: `pnpm audit --audit-level high`
// must exit nonzero for a high/critical advisory and for an unreachable
// endpoint, and zero for a clean answer, against a synthetic registry.
const LOCKFILE = `lockfileVersion: '9.0'

settings:
  autoInstallPeers: true
  excludeLinksFromLockfile: false

importers:

  .:
    dependencies:
      left-pad:
        specifier: 1.3.0
        version: 1.3.0

packages:

  left-pad@1.3.0:
    resolution: {integrity: sha512-XI5MPzVNApjAyhQzphX8BkmKsKUxD4LdyK24iZeQGinBN9yTQT3bFlCBy/aVx2HrNcqQGsdot8ghrjyrvMCoEA==}

snapshots:

  left-pad@1.3.0: {}
`;

// Asynchronous on purpose: the stub registry shares this event loop.
const pnpmBinary = process.env.npm_execpath;

const audit = (project: string, url: string): Promise<number | null> =>
  new Promise((done) => {
    assert.ok(pnpmBinary, "run through pnpm so npm_execpath names the CLI");
    const child = spawn(
      pnpmBinary,
      [
        "audit",
        "--audit-level",
        "high",
        "--registry",
        url,
        "--config.fetch-retries=0",
        "--config.fetch-timeout=5000",
      ],
      { cwd: project, stdio: "ignore" },
    );
    child.on("close", done);
  });

interface AuditStand {
  readonly audit: (url: string) => Promise<number | null>;
  readonly registry: string;
  readonly setAnswer: (answer: unknown) => void;
}

const createAuditStand = async (): Promise<AuditStand> => {
  const project = mkdtempSync(join(tmpdir(), "audit-control-"));
  writeFileSync(
    join(project, "package.json"),
    '{"name":"audit-control","version":"1.0.0","private":true,"dependencies":{"left-pad":"1.3.0"}}',
  );
  writeFileSync(join(project, "pnpm-lock.yaml"), LOCKFILE);
  let answer: unknown = {};
  const server = createServer((request, response) => {
    request.resume();
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify(answer));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  onTestFinished(() => {
    server.close();
    rmSync(project, { recursive: true, force: true });
  });
  const registry = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    audit: (url) => audit(project, url),
    registry,
    setAnswer: (next) => {
      answer = next;
    },
  };
};

const advisory = (severity: string): unknown => ({
  "left-pad": [
    {
      id: 1,
      url: "https://github.com/advisories/GHSA-synthetic-control",
      title: "synthetic control advisory",
      severity,
      vulnerable_versions: "<=1.3.0",
    },
  ],
});

test.each(["high", "critical"])("a %s advisory fails the audit", async (severity) => {
  const stand = await createAuditStand();
  stand.setAnswer(advisory(severity));
  assert.notEqual(await stand.audit(stand.registry), 0);
});

test("an unreachable audit endpoint fails the audit", async () => {
  const stand = await createAuditStand();
  assert.notEqual(await stand.audit("http://127.0.0.1:9"), 0);
});

test("a clean answer passes the audit", async () => {
  const stand = await createAuditStand();
  stand.setAnswer({});
  assert.equal(await stand.audit(stand.registry), 0);
});

const read = (file: string): string => readFileSync(file, "utf8");

test.each(["Dockerfile.api", "Dockerfile.web"])("%s installs the locked build tools", (file) => {
  const source = read(file);
  expect(source).toContain("COPY scripts/tools/docker/ /opt/build-tools/");
  expect(source).toContain("RUN cd /opt/build-tools && npm ci");
  expect(source).toContain("/opt/build-tools/node_modules/.bin:");
});

test("CI installs the locked browser release", () => {
  const install = "cd scripts/tools/browser && npm ci --ignore-scripts";
  expect(read(".github/workflows/ci.yml")).toContain(install);
  expect(read("docs/operations.md")).toContain(install);
  const manifest = JSON.parse(read("scripts/tools/browser/package.json")) as {
    dependencies: Record<string, string>;
  };
  expect(manifest.dependencies["agent-browser"]).toBe(AGENT_BROWSER_VERSION);
});

test.each(["docker", "browser"])("%s checks every package against SHA-512", (tool) => {
  const lock = JSON.parse(read(`scripts/tools/${tool}/package-lock.json`)) as {
    packages: Record<string, { integrity?: string }>;
  };
  const entries = Object.entries(lock.packages).filter(([path]) => path !== "");
  expect(entries.length).toBeGreaterThan(0);
  for (const [, entry] of entries) expect(entry.integrity).toMatch(/^sha512-[A-Za-z0-9+/]{86}==$/u);
});
