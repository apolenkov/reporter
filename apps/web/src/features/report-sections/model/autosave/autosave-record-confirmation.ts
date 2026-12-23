import { hasVisibleText } from "@weeklyreport/shared";

import type { LeadFormGeneration } from "../lead-form/lead-form-generation";
import { encodeAutosaveComparisonKey } from "./autosave-stable-stringify";
import type { AutosaveSaveReceipt } from "./autosave-types";

interface RecordTarget {
  readonly kind: "risk" | "decision";
  readonly stableId: string;
  readonly scope: string;
  readonly generation: LeadFormGeneration;
  readonly reportSectionId: string;
  readonly attemptToken: string;
}

// The save sends a detail not written yet as null and the form holds it as an
// empty field; both mean the same stored value.
const detail = (value: unknown): string | null =>
  typeof value === "string" && hasVisibleText(value) ? value : null;

function scopeMatches(receipt: AutosaveSaveReceipt, target: RecordTarget): boolean {
  return !(
    ![target.stableId, target.scope, target.attemptToken].every(Boolean) ||
    receipt.scope !== target.scope ||
    receipt.generation !== target.generation ||
    receipt.reportSectionId !== target.reportSectionId ||
    receipt.attemptToken !== target.attemptToken ||
    receipt.expectedVersion === undefined ||
    receipt.version <= receipt.expectedVersion ||
    receipt.submittedPayload?.reportSectionId !== target.reportSectionId
  );
}

function riskMatches(receipt: AutosaveSaveReceipt, stableId: string): boolean {
  const submitted = receipt.submittedPayload?.risks.filter((r) => r.stableId === stableId) ?? [];
  const returned = receipt.persistedRisks?.filter((r) => r.stableId === stableId) ?? [];
  const [a] = submitted;
  const [b] = returned;
  if (submitted.length !== 1 || returned.length !== 1 || !a || !b) return false;
  const fields = (r: typeof a | typeof b) => ({
    projectId: r.projectId ?? null,
    activityId: r.activityId ?? null,
    risk: r.risk,
    impact: detail(r.impact),
    mitigation: detail(r.mitigation),
    severity: r.severity,
    stageNames: r.stageNames,
  });
  return encodeAutosaveComparisonKey(fields(a)) === encodeAutosaveComparisonKey(fields(b));
}

function decisionMatches(receipt: AutosaveSaveReceipt, stableId: string): boolean {
  const submitted =
    receipt.submittedPayload?.decisions.filter((d) => d.stableId === stableId) ?? [];
  const returned = receipt.persistedDecisions?.filter((d) => d.stableId === stableId) ?? [];
  const [a] = submitted;
  const [b] = returned;
  if (submitted.length !== 1 || returned.length !== 1 || !a || !b) return false;
  const fields = (d: typeof a | typeof b) => ({
    productId: d.productId ?? null,
    activityId: d.activityId ?? null,
    text: d.text,
    owner: d.owner,
    deadline: d.deadline ?? null,
    impact: detail(d.impact),
    resolvedAt: d.resolvedAt ?? null,
    stageNames: d.stageNames,
  });
  return encodeAutosaveComparisonKey(fields(a)) === encodeAutosaveComparisonKey(fields(b));
}

/** Confirms one record on a direct save response, never the whole payload. */
export function confirmSavedRecord(receipt: AutosaveSaveReceipt, target: RecordTarget): boolean {
  if (!scopeMatches(receipt, target) || !receipt.submittedPayload) return false;
  return target.kind === "risk"
    ? riskMatches(receipt, target.stableId)
    : decisionMatches(receipt, target.stableId);
}

/** A compensation is confirmed only when the exact scoped request and reply omit the lineage. */
export function confirmSavedRecordRemoval(
  receipt: AutosaveSaveReceipt,
  target: RecordTarget,
): boolean {
  if (!scopeMatches(receipt, target) || !receipt.submittedPayload) return false;
  const submitted =
    target.kind === "risk" ? receipt.submittedPayload.risks : receipt.submittedPayload.decisions;
  const returned = target.kind === "risk" ? receipt.persistedRisks : receipt.persistedDecisions;
  return (
    returned !== undefined &&
    !submitted.some((row) => row.stableId === target.stableId) &&
    !returned.some((row) => row.stableId === target.stableId)
  );
}
