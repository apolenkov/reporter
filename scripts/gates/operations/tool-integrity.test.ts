import { readFileSync } from "node:fs";

import { expect, test } from "vitest";

import { AGENT_BROWSER_VERSION } from "../../../e2e/setup/agent-browser-version";

const read = (file: string): string => readFileSync(file, "utf8");

test.each(["Dockerfile.api", "Dockerfile.web"])("%s installs the locked build tools", (file) => {
  const source = read(file);
  expect(source).toContain("COPY scripts/tools/docker/ /opt/build-tools/");
  expect(source).toContain("RUN npm ci --prefix /opt/build-tools");
  expect(source).toContain("/opt/build-tools/node_modules/.bin:");
});

test("CI installs the locked browser release", () => {
  expect(read(".github/workflows/ci.yml")).toContain("npm ci --prefix scripts/tools/browser");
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
