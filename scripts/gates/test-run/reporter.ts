// Checks the result of a test run, so a green run means the tests really ran: every test ran
// unless the named list allows its skip, and not fewer tests ran than TEST_MIN_EXECUTED.
// Vitest loads VitestRunReporter from vitest.base.config.ts; node:test loads the default
// export through --test-reporter.
import { relative, resolve } from "node:path";
import process from "node:process";
import type { TestEvent } from "node:test/reporters";

import type { Reporter, TestModule, Vitest } from "vitest/node";

const repositoryRoot = resolve(import.meta.dirname, "../../..");

interface AllowedSkip {
  readonly file: string;
  // Full test names as the runner prints them; a new test of the same file is not covered.
  readonly names: readonly string[];
  readonly reason: string;
  readonly when: () => boolean;
}

const isRoot = (): boolean => process.getuid === undefined || process.getuid() === 0;
const noBrowser = (): boolean => process.env.CRAWL_BROWSER_TESTS !== "1";
const noMailpit = (): boolean => process.env.REQUIRED_INTEGRATION_DEPS !== "true";
const rootReason = "root ignores the file permissions this test relies on";
const browserReason = "needs a real browser; set CRAWL_BROWSER_TESTS=1";
const mailpitReason = "needs Mailpit; REQUIRED_INTEGRATION_DEPS=true makes it required";

export const allowedSkips: readonly AllowedSkip[] = [
  {
    file: "apps/api/src/infrastructure/email/email-dispatch.integration.test.ts",
    names: [
      "email-dispatch integration > deadline reminder in Russian by default: message arrives in Mailpit with correct recipient and subject",
      "email-dispatch integration > deadline reminder in English: message arrives in Mailpit with correct recipient and subject",
      "email-dispatch integration > escalation reminder in Russian by default: message arrives in Mailpit addressed to head with escalation subject",
      "email-dispatch integration > escalation reminder in English: message arrives in Mailpit addressed to head with escalation subject",
    ],
    reason: mailpitReason,
    when: noMailpit,
  },
  {
    file: "apps/api/src/modules/pdf-export/pdf-export.download-handler.test.ts",
    names: [
      "handlePdfDownload > native EACCES artifact open failure > returns 500 after a readable control (EACCES requires a non-root POSIX user)",
    ],
    reason: rootReason,
    when: isRoot,
  },
  {
    file: "scripts/gates/production-deps-prune.fixture.test.ts",
    names: ["an unreadable required subtree aborts before removing package bytes"],
    reason: rootReason,
    when: isRoot,
  },
  {
    file: "scripts/ui-crawl/pairwise/rate.test.ts",
    names: [
      "request ledger > does not reserve when existing history is unreadable but writable",
      "lock failures > surfaces a stale-lock removal failure instead of hiding it",
    ],
    reason: rootReason,
    when: isRoot,
  },
  {
    file: "scripts/ui-crawl/batch.browser.test.ts",
    names: [
      "native browser control identity > never undoes a replacement action sharing the original label prefix",
      "native browser control identity > undoes the same available toggle with full label shared alpha: inspect status",
      "native browser control identity > undoes the same available toggle with full label shared shared shared shared shared shared shared shared shared shared shared shared shared shared shared shared shared shared shared shared shared alpha: inspect status",
      "native browser control identity > does not dispatch events when native tag changes",
      "native browser control identity > does not dispatch events when role changes",
      "native browser control identity > does not dispatch events when disabled state changes",
      "native browser control identity > does not dispatch events when obstruction changes",
      "native browser control identity > does not use an empty original name as permission to press a named action",
      "native browser control identity > does not press zero-area control and reports invisible status",
      "native browser control identity > does not press clipped overflow control and reports invisible status",
      "native browser control identity > does not press translated offscreen control and reports invisible status",
      "native browser control identity > does not press scale(0) control and reports invisible status",
      "native browser control identity > does not treat an opacity:0 overlay as obstructing",
    ],
    reason: browserReason,
    when: noBrowser,
  },
  {
    file: "scripts/ui-crawl/full-probe/observations.browser.test.ts",
    names: [
      "native crawler observations > reports each reused XHR request once (first aborted=false)",
      "native crawler observations > reports each reused XHR request once (first aborted=true)",
      "native crawler observations > preserves request accounting when active open uses GET",
      "native crawler observations > preserves request accounting when active open uses INVALID METHOD",
      "native crawler observations > attributes requests before an onload handler reuses the XHR",
      "native crawler observations > observes requests sent by an OPENED handler (nested open=false)",
      "native crawler observations > observes requests sent by an OPENED handler (nested open=true)",
      "native crawler observations > fingerprints changed live text values",
      "native crawler observations > fingerprints changed live area values",
      "native crawler observations > fingerprints changed live choice values",
      "native crawler observations > omits password values but preserves checked state",
      "native crawler observations > reports implicit input roles while the full walk still guards every input",
      "native crawler observations > keeps offscreen controls without attributing viewport edge obstruction",
      "native crawler observations > reports overflow:clip as clipping while preserving intentional ellipsis",
      "native crawler observations > does not report accessible scrolling as inaccessible clipping",
      "native crawler observations > attributes synchronous main-thread work to the current press only",
      "native crawler observations > records a handled transport failure in press evidence without secrets",
    ],
    reason: browserReason,
    when: noBrowser,
  },
  {
    file: "scripts/ui-crawl/report/select.browser.test.ts",
    names: [
      "native select freshness > does not dispatch events for a stale disabled select",
      "native select freshness > does not dispatch events for a stale aria-disabled select",
      "native select freshness > does not dispatch events for a stale removed option",
      "native select freshness > does not dispatch events for a stale changed tag",
      "native select freshness > does not dispatch events for a stale disabled option",
      "native select freshness > preserves assignment policy when planned value is current (quick)",
      "native select freshness > preserves assignment policy when planned value is current (full)",
      "native select freshness > changes an available option and dispatches both native events",
    ],
    reason: browserReason,
    when: noBrowser,
  },
];

export interface NotRun {
  readonly file: string;
  readonly name: string;
  // A todo test is never on the allowed list.
  readonly todo?: boolean;
}

// The floor is read once and removed, so a test run started by a test does not inherit it.
const takeMinimum = (): number => {
  const minimum = Number(process.env.TEST_MIN_EXECUTED ?? 0);
  delete process.env.TEST_MIN_EXECUTED;
  return minimum;
};

// A package script that passes file filters itself sets this, so its floor still applies.
const takeFloorWithFilters = (): boolean => {
  const flag = process.env.TEST_MIN_WITH_FILTERS === "1";
  delete process.env.TEST_MIN_WITH_FILTERS;
  return flag;
};

interface RunRules {
  readonly minimum: number;
  readonly allowed?: readonly AllowedSkip[];
}

export const judgeRun = (
  executed: number,
  notRun: readonly NotRun[],
  { minimum, allowed = allowedSkips }: RunRules,
): readonly string[] => {
  const unexpected = notRun.filter(
    (test) =>
      test.todo === true ||
      !allowed.some(
        (skip) =>
          test.file === resolve(repositoryRoot, skip.file) &&
          skip.names.includes(test.name) &&
          skip.when(),
      ),
  );
  const problems = unexpected.map(
    ({ file, name }) => `skipped or todo: ${relative(repositoryRoot, file)} > ${name}`,
  );
  // A blank entry names no test: the list itself is wrong.
  const blank = allowed.filter(
    ({ names }) => names.length === 0 || names.some((name) => name.trim() === ""),
  );
  problems.push(...blank.map(({ file }) => `allowed skip without a test name: ${file}`));
  // A floor that is not a number must fail the run rather than pass silently.
  if (Number.isNaN(minimum) || executed < minimum) {
    problems.push(`executed ${String(executed)} tests, expected at least ${String(minimum)}`);
  }
  return problems;
};

const fail = (problems: readonly string[]): string => {
  if (problems.length === 0) return "";
  process.exitCode = 1;
  const lines = problems.map((problem) => `  ${problem}\n`).join("");
  return `\nTest run rejected:\n${lines}`;
};

// Vitest sets the file filters of the command line after onInit and does not type them.
const hasFileFilter = (vitest: Vitest | undefined): boolean => {
  const filters: unknown =
    vitest === undefined ? undefined : Reflect.get(vitest, "filenamePattern");
  return Array.isArray(filters) && filters.length > 0;
};

interface RunTally {
  executed: number;
  readonly notRun: NotRun[];
}

interface RunScope {
  readonly partial: boolean;
  readonly filtered: boolean;
  readonly sharded: boolean;
}

const readRunScope = ({ config }: Vitest): RunScope => ({
  // --changed and related run a part of the suite on purpose, so no floor applies.
  partial: Boolean(config.changed) || Boolean(config.related),
  // -t marks every other test as skipped; such a run is a debugging aid, not a check.
  filtered: Boolean(config.testNamePattern),
  // A shard runs a part of the suite, so only its own floor shows that it ran its tests.
  sharded: Boolean(config.shard),
});

const tallyVitestRun = (modules: readonly TestModule[]): RunTally => {
  const tests = modules.flatMap((module) =>
    [...module.children.allTests()].map((test) => ({
      file: module.moduleId,
      name: test.fullName,
      state: test.result().state,
      todo: test.options.mode === "todo",
    })),
  );
  const executed = tests.filter(({ state }) => state === "passed" || state === "failed").length;
  const notRun = tests.filter(({ state }) => state === "skipped");
  return { executed, notRun };
};

interface VitestVerdictRules {
  readonly minimum: number;
  readonly partialRun: boolean;
  readonly sharded: boolean;
}

const failVitestRun = (
  { executed, notRun }: RunTally,
  { minimum, partialRun, sharded }: VitestVerdictRules,
): string => {
  const problems = judgeRun(executed, notRun, { minimum: partialRun ? 0 : minimum });
  return fail(
    sharded && minimum === 0 ? [...problems, "a sharded run needs TEST_MIN_EXECUTED"] : problems,
  );
};

export const VitestRunReporter = (): Reporter => {
  const minimum = takeMinimum();
  const floorWithFilters = takeFloorWithFilters();
  let vitest: Vitest | undefined;
  let scope: RunScope = { partial: false, filtered: false, sharded: false };

  return {
    onInit(instance: Vitest): void {
      vitest = instance;
      scope = readRunScope(instance);
    },

    onTestRunEnd(modules: readonly TestModule[]): void {
      const { partial, filtered, sharded } = scope;
      if (filtered) return;
      const tally = tallyVitestRun(modules);
      const partialRun = partial || (!floorWithFilters && hasFileFilter(vitest));
      process.stderr.write(failVitestRun(tally, { minimum, partialRun, sharded }));
    },
  };
};

function recordNodeTestEvent(state: RunTally, event: TestEvent): void {
  if (event.type !== "test:pass" && event.type !== "test:fail") return;
  const { data } = event;
  if (data.skip !== undefined || data.todo !== undefined) {
    state.notRun.push({
      file: data.file ?? "",
      name: data.name,
      todo: data.todo !== undefined,
    });
  } else if (data.details.type !== "suite") {
    Object.assign(state, { executed: state.executed + 1 });
  }
}

async function* nodeRunReporter(source: AsyncIterable<TestEvent>): AsyncGenerator<string> {
  const minimum = takeMinimum();
  const state: RunTally = { executed: 0, notRun: [] };
  for await (const event of source) {
    recordNodeTestEvent(state, event);
  }
  const problems = judgeRun(state.executed, state.notRun, { minimum });
  // A shard runs a part of the suite, so only its own floor shows that it ran its tests.
  const sharded = process.execArgv.some((argument) => argument.startsWith("--test-shard"));
  yield fail(
    sharded && minimum === 0 ? [...problems, "a sharded run needs TEST_MIN_EXECUTED"] : problems,
  );
}

// node:test loads the default export of a reporter module.
export { nodeRunReporter as default };
