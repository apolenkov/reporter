import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { type LocalBootstrapSpawn, runLocalBootstrap } from "./bootstrap-local.js";

const DATABASE_URL = "postgresql://weeklyreport:localdev@127.0.0.1:5432/weeklyreport_e2e";
const environment = {
  DATABASE_URL,
  E2E_DATABASE_URL: DATABASE_URL,
  NODE_ENV: "development",
  PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION: "e2e test database only",
} as const;

const passingSpawn: LocalBootstrapSpawn = () => ({
  status: 0,
  signal: null,
});

describe("local disposable database bootstrap", () => {
  it.each([
    {
      ...environment,
      PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION: "",
    },
    {
      ...environment,
      DATABASE_URL: "postgresql://weeklyreport:localdev@127.0.0.1:5432/weeklyreport_dev",
      E2E_DATABASE_URL: "postgresql://weeklyreport:localdev@127.0.0.1:5432/weeklyreport_dev",
    },
    {
      ...environment,
      E2E_DATABASE_URL:
        "postgresql://weeklyreport:localdev@127.0.0.1:5432/weeklyreport_e2e_lane_a_test",
    },
    {
      ...environment,
      E2E_DATABASE_URL: "postgresql://weeklyreport:localdev@localhost:5432/weeklyreport_e2e",
    },
    {
      ...environment,
      E2E_DATABASE_URL: "postgresql://weeklyreport:localdev@127.0.0.2:5432/weeklyreport_e2e",
    },
  ])("rejects unsafe input before spawning a child", (unsafeEnvironment) => {
    const spawn = vi.fn<LocalBootstrapSpawn>(passingSpawn);
    expect(() => {
      runLocalBootstrap("minimal", unsafeEnvironment, spawn);
    }).toThrow();
    expect(spawn).not.toHaveBeenCalled();
  });

  it("rejects a missing or unknown profile before spawning a child", () => {
    for (const profile of [undefined, "unknown"]) {
      const spawn = vi.fn<LocalBootstrapSpawn>(passingSpawn);
      expect(() => {
        runLocalBootstrap(profile, environment, spawn);
      }).toThrow(/Seed profile/u);
      expect(spawn).not.toHaveBeenCalled();
    }
  });

  it("generates the client, creates, migrates, and seeds in order", () => {
    const spawn = vi.fn<LocalBootstrapSpawn>(passingSpawn);
    runLocalBootstrap("minimal", environment, spawn);
    expect(spawn).toHaveBeenCalledTimes(4);
    expect(spawn.mock.calls[0]?.slice(0, 2)).toEqual([
      "pnpm",
      ["--filter", "@weeklyreport/api", "db:generate"],
    ]);
    expect(
      spawn.mock.calls.slice(1).map(([, args]) => args.find((arg) => arg.endsWith(".ts"))),
    ).toEqual([
      expect.stringMatching(/create-e2e-database\.ts$/u),
      expect.stringMatching(/migrate-deploy\.ts$/u),
      expect.stringMatching(/seed-profile\.ts$/u),
    ]);
    expect(spawn.mock.calls[3]?.[1]).toContain("minimal");
  });

  it("launches every script from an existing path relative to the child working directory", () => {
    const spawn = vi.fn<LocalBootstrapSpawn>(passingSpawn);
    runLocalBootstrap("minimal", environment, spawn);
    const scripts = spawn.mock.calls.flatMap(([, args, options]) =>
      args.filter((arg) => arg.endsWith(".ts")).map((script) => ({ script, cwd: options.cwd })),
    );
    expect(scripts.map(({ script }) => script)).toEqual(
      expect.arrayContaining([expect.stringMatching(/seed-profile\.ts$/u)]),
    );
    for (const { script, cwd } of scripts) {
      expect(existsSync(resolve(cwd, script)), `${script} relative to ${cwd}`).toBe(true);
    }
  });

  it("stops before database work when client generation fails", () => {
    const spawn = vi
      .fn<LocalBootstrapSpawn>(passingSpawn)
      .mockReturnValueOnce({ status: 1, signal: null });
    expect(() => {
      runLocalBootstrap("demo", environment, spawn);
    }).toThrow(/db:generate failed/u);
    expect(spawn).toHaveBeenCalledTimes(1);
  });

  it("stops before seed when migration fails", () => {
    const spawn = vi
      .fn<LocalBootstrapSpawn>(passingSpawn)
      .mockReturnValueOnce({ status: 0, signal: null })
      .mockReturnValueOnce({ status: 0, signal: null })
      .mockReturnValueOnce({ status: 1, signal: null });
    expect(() => {
      runLocalBootstrap("demo", environment, spawn);
    }).toThrow(/migrate-deploy\.ts failed/u);
    expect(spawn).toHaveBeenCalledTimes(3);
  });
});

it("reports a genuine OS spawn failure and stops before another action", () => {
  const result = spawnSync("/f09-no-such-executable", [], {
    shell: false,
    timeout: 1000,
    stdio: "pipe",
  });
  expect(result.status).toBeNull();
  expect(result.signal).toBeNull();
  expect(result.error?.message).toContain("ENOENT");
  console.log("Synthetic OS receipt", {
    status: result.status,
    signal: result.signal,
    error: result.error?.message,
  });
  const spawn = vi.fn(() => result);
  let failure: unknown;
  try {
    runLocalBootstrap("minimal", environment, spawn);
  } catch (error) {
    failure = error;
  }
  expect(spawn).toHaveBeenCalledOnce();
  expect(failure).toBeInstanceOf(Error);
  if (!(failure instanceof Error)) throw new Error("Expected producer failure");
  expect(failure.message).toContain("db:generate");
  expect(failure.message).toContain("ENOENT");
  expect(failure.cause).toBe(result.error);
});

it("keeps context and cause when the spawn boundary itself throws", () => {
  const primary = new Error("Synthetic spawn boundary failure");
  let failure: unknown;
  try {
    runLocalBootstrap("minimal", environment, () => {
      throw primary;
    });
  } catch (error) {
    failure = error;
  }
  expect(failure).toBeInstanceOf(Error);
  if (!(failure instanceof Error)) throw new Error("Expected contextual producer failure");
  expect(failure.message).toContain("db:generate");
  expect(failure.cause).toBe(primary);
});
