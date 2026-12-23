import type { PrismaClient } from "@prisma/client";

import { type LifecycleCasWrite, reportLifecycleCasWhere } from "./report-lifecycle-cas.js";

// Guarded full-lifecycle-and-boundary predicate + zero-row classification for
// reopen. Injected client/data keep the caller's transaction and
// buildTransition lifecycle write.
// Spec: openspec/specs/reopen-compare-and-set/spec.md

// Structural so both a $transaction client and base PrismaService satisfy it.
export interface ReopenCasClient {
  readonly report: Pick<PrismaClient["report"], "updateMany" | "findUnique">;
}

// Non-transitioned outcomes are fail-closed; split only tailors the message.
export type ReopenCasOutcome = "transitioned" | "archived" | "notReopenable" | "stale";

// Why a report in this state cannot be reopened, if its state alone rules it out.
function closedToReopen(state: {
  readonly archived: boolean;
  readonly periodStatus: string;
}): "archived" | "notReopenable" | undefined {
  if (state.archived) return "archived";
  return state.periodStatus === "published" ? undefined : "notReopenable";
}

async function classifyUnmatchedReopen(
  client: ReopenCasClient,
  reportId: string,
): Promise<ReopenCasOutcome> {
  const current = await client.report.findUnique({
    where: { id: reportId },
    select: { archived: true, periodStatus: true },
  });
  if (!current) return "stale";
  return closedToReopen(current) ?? "stale";
}

// Predicate matches the complete expected lifecycle and reporting boundaries;
// zero-row re-read through the SAME client splits archive-won from other stale
// state. data is applied verbatim in updateMany.
export async function reopenCompareAndSet(
  client: ReopenCasClient,
  reportId: string,
  write: LifecycleCasWrite,
): Promise<ReopenCasOutcome> {
  const { expected, data } = write;
  const closed = closedToReopen(expected);
  if (closed) return closed;

  const { count } = await client.report.updateMany({
    where: reportLifecycleCasWhere(reportId, expected),
    data,
  });

  if (count === 0) return classifyUnmatchedReopen(client, reportId);

  return "transitioned";
}
