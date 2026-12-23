import { rejectWith } from "@weeklyreport/shared/test-utils";
import { afterEach, expect, it, type MockInstance, vi } from "vitest";

const operationError = new Error("Synthetic operation failure");
const constructorError = new Error("Synthetic constructor failure");
const disconnectError = new Error("Synthetic disconnect failure");
const poolError = new Error("Synthetic pool failure");
const scenarios = [
  {
    name: "success",
    primaryFailed: false,
    primary: undefined,
    construct: false,
    disconnect: false,
    pool: false,
  },
  {
    name: "operation failure",
    primaryFailed: true,
    primary: operationError,
    construct: false,
    disconnect: false,
    pool: false,
  },
  {
    name: "throw undefined",
    primaryFailed: true,
    primary: undefined,
    construct: false,
    disconnect: false,
    pool: false,
  },
  {
    name: "non-Error primary",
    primaryFailed: true,
    primary: "Synthetic failure",
    construct: false,
    disconnect: false,
    pool: false,
  },
  {
    name: "constructor failure",
    primaryFailed: false,
    primary: undefined,
    construct: true,
    disconnect: false,
    pool: false,
  },
  {
    name: "disconnect failure",
    primaryFailed: false,
    primary: undefined,
    construct: false,
    disconnect: true,
    pool: false,
  },
  {
    name: "pool failure",
    primaryFailed: false,
    primary: undefined,
    construct: false,
    disconnect: false,
    pool: true,
  },
  {
    name: "all failures",
    primaryFailed: true,
    primary: operationError,
    construct: false,
    disconnect: true,
    pool: true,
  },
];

type Scenario = (typeof scenarios)[number];

interface RunTrace {
  readonly events: readonly string[];
  readonly errors: MockInstance<typeof console.error>;
  readonly exit: MockInstance<typeof process.exit>;
}

interface ExpectedFailure {
  readonly hasPrimary: boolean;
  readonly primary: unknown;
  readonly cleanup: readonly Error[];
}

function expectedFailure(scenario: Scenario): ExpectedFailure {
  return {
    hasPrimary: scenario.construct || scenario.primaryFailed,
    primary: scenario.construct ? constructorError : scenario.primary,
    cleanup: [
      scenario.disconnect ? disconnectError : null,
      scenario.pool ? poolError : null,
    ].filter((error) => error !== null),
  };
}

function expectConnectionsClosed(events: readonly string[], scenario: Scenario): void {
  expect(events).toContain("pool.end");
  expect(events.filter((event) => event === "disconnect")).toHaveLength(scenario.construct ? 0 : 1);
}

function expectAggregatedErrors(
  reported: unknown,
  { hasPrimary, primary, cleanup }: ExpectedFailure,
): void {
  expect(reported).toBeInstanceOf(AggregateError);
  const aggregate = reported as AggregateError;
  expect(aggregate.errors).toEqual(hasPrimary ? [primary, ...cleanup] : cleanup);
  expect(aggregate.cause).toBe(hasPrimary ? primary : undefined);
}

function expectReportedFailure(
  { events, errors, exit }: RunTrace,
  reported: unknown,
  failure: ExpectedFailure,
): void {
  expect(errors).toHaveBeenCalledOnce();
  expect(exit).toHaveBeenCalledWith(1);
  expect(events.indexOf("pool.end")).toBeLessThan(events.length);
  if (failure.cleanup.length > 0) expectAggregatedErrors(reported, failure);
  else expect(reported).toBe(failure.primary);
}

function expectCleanExit({ errors, exit }: RunTrace): void {
  expect(errors).not.toHaveBeenCalled();
  expect(exit).not.toHaveBeenCalled();
}

function expectCompletedSeed(events: readonly string[]): void {
  expect(events.filter((event) => event === "count")).toHaveLength(21);
  expect(events.indexOf("coverage")).toBeLessThan(events.indexOf("readiness"));
  expect(events.indexOf("readiness")).toBeLessThan(events.indexOf("count-summary"));
  expect(events.indexOf("count-summary")).toBeLessThan(events.indexOf("period-summary"));
  expect(events.indexOf("period-summary")).toBeLessThan(events.indexOf("disconnect"));
}

function assertOutcome(run: RunTrace, scenario: Scenario, reported: unknown): void {
  const failure = expectedFailure(scenario);
  expectConnectionsClosed(run.events, scenario);
  if (failure.hasPrimary || failure.cleanup.length > 0) {
    expectReportedFailure(run, reported, failure);
  } else expectCleanExit(run);
  if (!failure.hasPrimary) expectCompletedSeed(run.events);
  else expect(run.events).not.toContain("count-summary");
}

const mockedModules = [
  "pg",
  "@prisma/adapter-pg",
  "@prisma/client",
  "../../../guards/destructive-guard.js",
  "../../support/published-snapshot.js",
  "../../support/seed-assistant-readiness.js",
  "../../support/seed-coverage-check.js",
  "../../support/seed-periods/wipe-seed-data.js",
  "../seed-simple.access-and-policies.js",
  "../seed-simple.activities.js",
  "../seed-simple.activity-records.js",
  "../seed-simple.cross-author-overlay.js",
  "../seed-simple.history.js",
  "./seed-simple.organization.js",
  "./seed-simple.products.js",
  "./seed-simple.reports.js",
  "./seed-simple.sections.js",
  "./seed-simple.stages.js",
  "../seed-simple-2/seed-simple.users.js",
];
afterEach(() => {
  vi.restoreAllMocks();
  vi.resetModules();
  for (const module of mockedModules) vi.doUnmock(module);
});

it.each(scenarios)("finalizes the actual simple seed entrypoint: $name", async (scenario) => {
  vi.resetModules();
  const events: string[] = [];
  const terminal = Promise.withResolvers<unknown>();
  const previousExitCode = process.exitCode;
  process.exitCode = undefined;
  const Pool = function () {
    return {
      end() {
        events.push("pool.end");
        if (scenario.pool) throw poolError;
        if (!scenario.primaryFailed && !scenario.construct && !scenario.disconnect)
          terminal.resolve(undefined);
        return Promise.resolve();
      },
    };
  };
  const PrismaClient = function () {
    if (scenario.construct) throw constructorError;
    const countModel = () => ({
      count: () => {
        events.push("count");
        return Promise.resolve(0);
      },
    });
    return {
      $disconnect() {
        events.push("disconnect");
        return scenario.disconnect ? Promise.reject(disconnectError) : Promise.resolve();
      },
      user: countModel(),
      project: countModel(),
      stage: countModel(),
      stageStatus: countModel(),
      report: countModel(),
      reportSection: countModel(),
      item: countModel(),
      projectStatus: countModel(),
      projectActivity: countModel(),
      activityStatus: countModel(),
      projectActivityProduct: countModel(),
      risk: countModel(),
      decision: countModel(),
      reminderPolicy: countModel(),
      reminderRule: countModel(),
      reopenRequest: countModel(),
      userActionLog: countModel(),
      organization: countModel(),
      appSettings: countModel(),
    };
  };
  vi.doMock("pg", () => ({ default: { Pool } }));
  vi.doMock("@prisma/adapter-pg", () => ({ PrismaPg: vi.fn() }));
  vi.doMock("@prisma/client", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@prisma/client")>()),
    PrismaClient,
  }));
  vi.doMock("../../../guards/destructive-guard.js", () => ({
    assertE2eRuntimeDestructive: () => undefined,
  }));
  vi.doMock("../../support/published-snapshot.js", () => ({
    finalizePublishedSnapshots: () => Promise.resolve(),
  }));
  vi.doMock("../../support/seed-assistant-readiness.js", () => ({
    assertAssistantReadiness: () => events.push("readiness"),
  }));
  vi.doMock("../../support/seed-coverage-check.js", () => ({
    assertSeedCoverage: () => {
      events.push("coverage");
      return Promise.resolve();
    },
  }));
  vi.doMock("../../support/seed-periods/wipe-seed-data.js", () => ({
    wipeSeedData: () => {
      events.push("write");
      return scenario.primaryFailed ? rejectWith(scenario.primary) : Promise.resolve();
    },
  }));
  vi.doMock("../seed-simple.access-and-policies.js", () => ({
    seedActionLog: () => Promise.resolve(),
    seedGroupLeaderAndViewer: () => Promise.resolve(),
    seedReminderPolicies: () => Promise.resolve(),
    seedReopenRequest: () => Promise.resolve(),
  }));
  vi.doMock("../seed-simple.activities.js", () => ({
    seedProjectActivities: () => Promise.resolve(),
  }));
  vi.doMock("../seed-simple.activity-records.js", () => ({
    seedActivityOnlyLead: () => Promise.resolve(),
    seedActivityParentedRecords: () => Promise.resolve(),
  }));
  vi.doMock("../seed-simple.cross-author-overlay.js", () => ({
    seedCrossAuthorOverlay: () => Promise.resolve(),
  }));
  vi.doMock("../seed-simple.history.js", () => ({
    seedArchivedHistory: () => Promise.resolve(),
    seedPublishedWeekSections: () => Promise.resolve(),
  }));
  vi.doMock("./seed-simple.organization.js", () => ({
    seedOrganizationSettings: () => Promise.resolve(),
    seedReportingGroups: () => Promise.resolve(),
  }));
  vi.doMock("./seed-simple.products.js", () => ({
    seedProducts: () => Promise.resolve(),
  }));
  vi.doMock("./seed-simple.reports.js", () => ({
    seedReports: () => Promise.resolve(),
  }));
  vi.doMock("./seed-simple.sections.js", () => ({
    seedActiveSections: () => Promise.resolve(),
  }));
  vi.doMock("./seed-simple.stages.js", () => ({
    seedStageAssignments: () => Promise.resolve(),
    seedStages: () => Promise.resolve(),
  }));
  vi.doMock("../seed-simple-2/seed-simple.users.js", () => ({
    seedUsers: () => Promise.resolve(),
  }));
  vi.spyOn(console, "log").mockImplementation((...values: unknown[]) => {
    const message = String(values[0]);
    if (message.includes("Done:")) events.push("count-summary");
    if (message.includes("Active period:")) events.push("period-summary");
  });
  const errors = vi.spyOn(console, "error").mockImplementation((...values: unknown[]) => {
    terminal.resolve(values[1]);
  });
  const exit = vi.spyOn(process, "exit").mockReturnValue(undefined as never);
  try {
    await import("../seed-simple-2/seed-simple.js");
    assertOutcome({ events, errors, exit }, scenario, await terminal.promise);
  } finally {
    process.exitCode = previousExitCode;
  }
});
