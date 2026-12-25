import assert from "node:assert/strict";
import * as childProcess from "node:child_process";
import { EventEmitter } from "node:events";
import test, { mock } from "node:test";

import { mondayOfWeekUTC } from "../../../prisma/seeds/support/seed-periods/utc-period-dates.js";

const BEFORE_MONDAY = "2026-12-13T23:59:59.000Z";
const AFTER_MONDAY = "2026-12-14T00:00:01.000Z";

const spawnState: { childEnv: NodeJS.ProcessEnv | undefined } = { childEnv: undefined };

mock.module("node:child_process", {
  exports: {
    ...childProcess,
    // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
    spawn: (_command: string, _args: readonly string[], options: childProcess.SpawnOptions) => {
      spawnState.childEnv = options.env;
      const child = new EventEmitter();
      queueMicrotask(() => child.emit("close", 0, null));
      return child;
    },
  },
});
mock.module(new URL("../running-app-target/runtime-target.ts", import.meta.url).href, {
  exports: {
    validateE2eRuntimeTarget: () => ({
      e2eDatabaseUrl: "postgresql://fixture.invalid/unused",
    }),
  },
});

// The suite computes its expected periods when a test file loads, so the clock
// has to be set before these imports.
delete process.env.SEED_REFERENCE_DATE;
mock.timers.enable({ apis: ["Date"], now: Date.parse(BEFORE_MONDAY) });
const { seedReferenceDate } =
  await import("../../../prisma/seeds/support/seed-periods/seed-reference-date.js");
const { SEED_REPORTS } = await import("../../../prisma/seeds/support/seed-periods/seed-periods.js");
const { prepareE2eData } = await import("./reset.js");

void test("a run that crosses Monday 00:00 UTC keeps seeding the weeks it expects", async () => {
  assert.equal(SEED_REPORTS.active.periodStart, "2026-12-07T00:00:00.000Z");
  mock.timers.setTime(Date.parse(AFTER_MONDAY));

  await prepareE2eData("demo", new AbortController().signal);

  // The child picks its weeks as the seed does: from its environment and clock.
  const childEnv = spawnState.childEnv;
  assert.ok(childEnv);
  const reference = childEnv.SEED_REFERENCE_DATE;
  if (reference !== undefined) process.env.SEED_REFERENCE_DATE = reference;
  assert.equal(mondayOfWeekUTC(seedReferenceDate()).toISOString(), SEED_REPORTS.active.periodStart);
});
