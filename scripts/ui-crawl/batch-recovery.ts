import { type BatchOutcome, recoverResults } from "./batch.ts";
import { add, type Ctx } from "./full-probe/logs.ts";

interface BatchFailure {
  primaryError: unknown;
  restorePage: () => void;
}

interface RecoveryReport {
  hungReason: string;
  failures: readonly string[];
  coverageLost: boolean;
}

type RecordFailure = (source: string, error: unknown) => void;

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

function dismissDialog(ctx: Ctx, record: RecordFailure): void {
  try {
    const [dismissed] = ctx.browser.batch([["dialog", "dismiss"]]);
    if (!dismissed?.ok) record("dismiss", dismissed?.error ?? "no result");
  } catch (error) {
    record("dismiss", error);
  }
}

function tryRestore(restorePage: () => void, record: RecordFailure): boolean {
  try {
    restorePage();
    return true;
  } catch (error) {
    record("restore", error);
    return false;
  }
}

function reportRecovery(ctx: Ctx, page: string, report: RecoveryReport): void {
  const { hungReason, failures, coverageLost } = report;
  const note = (kind: string, detail: string): void => {
    add(ctx, { page, shot: null }, { severity: "medium", kind, detail });
  };
  note("press-batch-failed", hungReason);
  for (const detail of failures) note("recovery-failed", detail);
  if (coverageLost) note("coverage-incomplete", `${hungReason}; ${failures.join("; ")}`);
}

export function recoverBatch(
  ctx: Ctx,
  target: Readonly<{ key: string }>,
  { primaryError, restorePage }: BatchFailure,
): Readonly<{ outcome: BatchOutcome; hungReason: string; restored: boolean }> {
  const hungReason = messageOf(primaryError);
  const saved = recoverResults(ctx.browser);
  const failures: string[] = [];
  const record: RecordFailure = (source, error) => {
    failures.push(`${source}: ${messageOf(error)}`);
  };
  if (saved.error !== null) record("recovery evidence", saved.error);
  dismissDialog(ctx, record);
  const restored = tryRestore(restorePage, record);
  const coverageLost = !restored || saved.error !== null;
  reportRecovery(ctx, target.key, { hungReason, failures, coverageLost });
  return {
    outcome: { results: saved.results, stopped: true, req: null, took: 0 },
    hungReason,
    restored,
  };
}
