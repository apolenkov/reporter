import type { ReportSectionReadModel } from "@weeklyreport/shared";

import { sectionToDraftPayload } from "../../lead-form-2/lead-section-draft-payload";
import { encodeAutosaveComparisonKey } from "../autosave-stable-stringify";
import type { AutosaveRequest, DraftSaveContent } from "../autosave-types";
import type { SavedDraftRecordIdentity } from "../autosave-types";
import { encodeDraftSaveComparisonKey } from "../conflict-retained-edits/draft-save-comparison-key";

export { reconcileServerRecordMetadata } from "./server-record-metadata";

type DraftRecord = Readonly<{
  id?: string | undefined;
  stableId?: string | undefined;
  nextStepText?: string | null | undefined;
}>;

export type ReseedTrigger = "unchanged" | "save-echo" | "external-clean" | "external-dirty";

export interface PendingSaveEcho {
  readonly persistedPayload: DraftSaveContent;
  readonly savedSection: ReportSectionReadModel;
  readonly serverDraftKey: string;
}

function recordContentKey(record: DraftRecord): string {
  return encodeAutosaveComparisonKey(
    Object.fromEntries(
      Object.entries(record).filter(([key]) => key !== "id" && key !== "stableId"),
    ),
  );
}

// A row the request named by its stable id belongs to that record. A new record
// takes one of the other rows with its words, in whatever order they came back.
function findSavedRecord(
  record: DraftRecord,
  index: number,
  { persisted, saved }: { persisted: readonly DraftRecord[]; saved: readonly DraftRecord[] },
): DraftRecord | undefined {
  if (record.stableId) {
    return saved.find((candidate) => candidate.stableId === record.stableId);
  }
  const contentKey = recordContentKey(record);
  const named = new Set(persisted.map((candidate) => candidate.stableId));
  const isTwin = (candidate: DraftRecord) => recordContentKey(candidate) === contentKey;
  const occurrence = persisted
    .slice(0, index)
    .filter((candidate) => !candidate.stableId && isTwin(candidate)).length;
  return saved.filter(
    (candidate) => !(candidate.stableId && named.has(candidate.stableId)) && isTwin(candidate),
  )[occurrence];
}

export function savedRecordIdentityPairs(
  persisted: readonly DraftRecord[],
  saved: readonly DraftRecord[],
): readonly SavedDraftRecordIdentity[] {
  return persisted.flatMap((record, index) => {
    if (!record.id) return [];
    const confirmed = findSavedRecord(record, index, { persisted, saved });
    if (!confirmed?.id) return [];
    return [
      {
        clientId: record.id,
        serverId: confirmed.id,
        stableId: confirmed.stableId ?? null,
        ...(record.nextStepText === undefined
          ? {}
          : { persistedNextStepText: record.nextStepText }),
      },
    ];
  });
}

function reconcileRecordIdentities<T extends DraftRecord>(
  current: readonly T[],
  persisted: readonly DraftRecord[],
  saved: readonly DraftRecord[],
): T[] {
  const identityByClientId = new Map(
    savedRecordIdentityPairs(persisted, saved).map((identity) => [
      identity.clientId,
      { id: identity.serverId, stableId: identity.stableId ?? undefined },
    ]),
  );
  return current.map((record) => {
    const confirmed = record.id ? identityByClientId.get(record.id) : undefined;
    return confirmed ? { ...record, id: confirmed.id, stableId: confirmed.stableId } : record;
  });
}

export function reconcileSavedIdentities(
  current: ReportSectionReadModel,
  saved: ReportSectionReadModel,
  persisted: DraftSaveContent,
): ReportSectionReadModel {
  const savedPayload = sectionToDraftPayload(saved);
  return {
    ...current,
    items: reconcileRecordIdentities(current.items, persisted.items, savedPayload.items),
    risks: reconcileRecordIdentities(current.risks, persisted.risks, savedPayload.risks),
    decisions: reconcileRecordIdentities(
      current.decisions,
      persisted.decisions,
      savedPayload.decisions,
    ),
  };
}

export function reconcileSavedPayloadIdentities(
  current: DraftSaveContent,
  saved: DraftSaveContent,
  persisted: DraftSaveContent,
): DraftSaveContent {
  if (current.reportSectionId !== saved.reportSectionId) return current;
  return {
    ...current,
    items: reconcileRecordIdentities(current.items, persisted.items, saved.items),
    risks: reconcileRecordIdentities(current.risks, persisted.risks, saved.risks),
    decisions: reconcileRecordIdentities(current.decisions, persisted.decisions, saved.decisions),
  };
}

// Re-keys a queued save against freshly confirmed server identities so the
// drain writes the merged content, not the stale pre-save rows. Returns null
// when the queue no longer belongs to the save's activation.
export function reconcileQueuedRequest(
  queued: AutosaveRequest | null,
  saved: ReportSectionReadModel,
  submitted: { readonly generation: symbol; readonly payload: DraftSaveContent },
): AutosaveRequest | null {
  if (queued?.generation !== submitted.generation) return null;
  return rebaseQueuedRequest(
    queued,
    reconcileSavedPayloadIdentities(
      queued.payload,
      sectionToDraftPayload(saved),
      submitted.payload,
    ),
    saved.version,
  );
}

// Rebuilds a queued request with a rebased payload; a null payload drops the
// queue entry entirely.
export function rebaseQueuedRequest(
  queued: AutosaveRequest,
  next: DraftSaveContent | null,
  savedVersion: number,
): AutosaveRequest | null {
  if (next === null) return null;
  return {
    ...queued,
    payload: next,
    key: encodeDraftSaveComparisonKey(next),
    version: Math.max(queued.version, savedVersion),
  };
}

interface ClassifyReseedOptions {
  readonly dirty: boolean;
  readonly isSaveEcho: boolean;
}

export function classifyReseed(
  serverDraftKey: string,
  lastServerDraftKey: string | null,
  { dirty, isSaveEcho }: ClassifyReseedOptions,
): ReseedTrigger {
  if (serverDraftKey === lastServerDraftKey) return "unchanged";
  if (isSaveEcho) return "save-echo";
  return dirty ? "external-dirty" : "external-clean";
}
