import { createHash } from "node:crypto";

import type { PromotePlanInput, ResolvePlanInput, RestorePlanInput } from "@weeklyreport/shared";

export type OutcomeCommandOperation = "resolve" | "restore" | "promote";

function compareCodeUnits(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}
type OutcomeCommand = ResolvePlanInput | RestorePlanInput | PromotePlanInput;

function sortedStageNames(stageNames: ResolvePlanInput["stageNames"]): string[] | undefined {
  if (stageNames === undefined) return undefined;
  // Code-unit order: the hash must be identical across ICU
  // versions and process locales (localeCompare is not).
  return [...new Set(stageNames)].sort(compareCodeUnits);
}

function sourceIntent(source: ResolvePlanInput["source"]) {
  return source.kind === "current"
    ? { kind: "current", recordId: source.recordId }
    : { kind: "prior", reportId: source.reportId, recordId: source.recordId };
}

function parentIntent(parent: ResolvePlanInput["parent"]) {
  return parent === undefined ? undefined : { kind: parent.kind, id: parent.id };
}

// The key order of both intents is part of the hash.
function resolveIntent(resolve: ResolvePlanInput) {
  return {
    operation: "resolve",
    reportSectionId: resolve.reportSectionId,
    source: sourceIntent(resolve.source),
    outcome: resolve.outcome,
    text: resolve.text,
    nextStepText: resolve.nextStepText,
    stageNames: sortedStageNames(resolve.stageNames),
    priorityRank: resolve.priorityRank,
    parent: parentIntent(resolve.parent),
    reason: resolve.reason,
  };
}

function transitionIntent(
  transition: PromotePlanInput | RestorePlanInput,
  operation: OutcomeCommandOperation,
) {
  return {
    operation,
    reportSectionId: transition.reportSectionId,
    recordId: transition.recordId,
    ...(operation === "promote"
      ? { target: (transition as PromotePlanInput).target ?? "current" }
      : { undoEventId: (transition as RestorePlanInput).undoEventId }),
  };
}

// Version is a concurrency precondition, not command intent: a retry after
// reconciling the latest section must return the original receipt unchanged.
export function outcomeCommandHash(
  command: OutcomeCommand,
  operation: OutcomeCommandOperation,
): string {
  const intent =
    operation === "resolve"
      ? resolveIntent(command as ResolvePlanInput)
      : transitionIntent(command as PromotePlanInput | RestorePlanInput, operation);
  return createHash("sha256").update(JSON.stringify(intent)).digest("hex");
}
