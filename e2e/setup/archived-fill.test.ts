import assert from "node:assert/strict";
import { mock, test } from "node:test";

import { rejectWith } from "@weeklyreport/shared/test-utils";

interface Scenario {
  readonly name: string;
  readonly construct?: boolean;
  readonly primaryFailed?: boolean;
  readonly primary?: unknown;
  readonly disconnect?: boolean;
  readonly pool?: boolean;
}

const constructorError = new Error("Synthetic constructor failure");
const operationError = new Error("Synthetic fixture failure");
const disconnectError = new Error("Synthetic disconnect failure");
const poolError = new Error("Synthetic pool failure");
const events: string[] = [];
const fixtureState: { scenario: Scenario } = { scenario: { name: "success" } };

function poolMock() {
  return {
    end() {
      events.push("pool.end");
      if (fixtureState.scenario.pool) throw poolError;
      return Promise.resolve();
    },
  };
}
function prismaClientMock() {
  if (fixtureState.scenario.construct) throw constructorError;
  return {
    user: {
      findUniqueOrThrow: () => Promise.resolve({ id: "head", name: "Head" }),
    },
    report: {
      create: () => {
        events.push("write");
        return fixtureState.scenario.primaryFailed
          ? rejectWith(fixtureState.scenario.primary)
          : Promise.resolve();
      },
    },
    $disconnect() {
      events.push("disconnect");
      return fixtureState.scenario.disconnect ? Promise.reject(disconnectError) : Promise.resolve();
    },
  };
}

mock.module("pg", { exports: { default: { Pool: poolMock } } });
mock.module("@prisma/adapter-pg", {
  exports: {
    PrismaPg: function prismaPg() {
      return {};
    },
  },
});
mock.module("@prisma/client", {
  exports: { ...(await import("@prisma/client")), PrismaClient: prismaClientMock },
});
mock.module(new URL("./running-app-target/runtime-target.ts", import.meta.url).href, {
  exports: {
    validateE2eRuntimeTarget: () => ({
      e2eDatabaseUrl: "postgresql://fixture.invalid/unused",
    }),
  },
});
mock.module(new URL("../../prisma/seeds/support/published-snapshot.ts", import.meta.url).href, {
  exports: {
    provisionalPublishedSnapshot: () => ({}),
    finalizePublishedSnapshots: () => {
      events.push("finalize");
      return Promise.resolve();
    },
  },
});
const { applyArchivedFillFixture } = await import("./archived-fill.js");

const scenarios: readonly Scenario[] = [
  { name: "success" },
  { name: "constructor failure", construct: true },
  { name: "disconnect failure", disconnect: true },
  { name: "pool failure", pool: true },
  { name: "both cleanup failures", disconnect: true, pool: true },
  { name: "fixture failure", primaryFailed: true, primary: operationError },
  { name: "undefined fixture failure", primaryFailed: true },
  {
    name: "fixture failure with pool failure",
    primaryFailed: true,
    primary: operationError,
    pool: true,
  },
  {
    name: "fixture failure with both cleanup failures",
    primaryFailed: true,
    primary: operationError,
    disconnect: true,
    pool: true,
  },
  {
    name: "undefined fixture failure with both cleanup failures",
    primaryFailed: true,
    disconnect: true,
    pool: true,
  },
  { name: "constructor and pool failures", construct: true, pool: true },
];

interface Outcome {
  readonly failed: boolean;
  readonly reported: unknown;
}

async function runFixture(): Promise<Outcome> {
  try {
    await applyArchivedFillFixture();
  } catch (error) {
    return { failed: true, reported: error };
  }
  return { failed: false, reported: undefined };
}

function assertReleased(current: Scenario): void {
  assert.equal(events.filter((event) => event === "pool.end").length, 1);
  assert.equal(events.filter((event) => event === "disconnect").length, current.construct ? 0 : 1);
}

function hasPrimaryFailure(current: Scenario): boolean {
  return current.construct === true || current.primaryFailed === true;
}

function expectedCleanupErrors(current: Scenario): unknown[] {
  return [current.disconnect ? disconnectError : null, current.pool ? poolError : null].filter(
    (error) => error !== null,
  );
}

function assertAggregate(reported: unknown, current: Scenario, cleanup: readonly unknown[]): void {
  const hasPrimary = hasPrimaryFailure(current);
  const primary = current.construct ? constructorError : current.primary;
  assert(reported instanceof AggregateError);
  assert.deepEqual(reported.errors, hasPrimary ? [primary, ...cleanup] : cleanup);
  assert.equal(reported.cause, hasPrimary ? primary : undefined);
}

function assertReported(current: Scenario, { failed, reported }: Outcome): void {
  const primary = current.construct ? constructorError : current.primary;
  const cleanup = expectedCleanupErrors(current);
  assert.equal(failed, hasPrimaryFailure(current) || cleanup.length > 0);
  if (cleanup.length > 0) assertAggregate(reported, current, cleanup);
  else assert.equal(reported, primary);
}

for (const current of scenarios) {
  void test(`archived Fill fixture releases resources: ${current.name}`, async () => {
    fixtureState.scenario = current;
    events.length = 0;
    const outcome = await runFixture();

    assertReleased(current);
    assertReported(current, outcome);
    assert.equal(events.includes("write"), !current.construct);
    assert.equal(events.includes("finalize"), !hasPrimaryFailure(current));
  });
}
