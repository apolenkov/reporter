import type { ReportSectionReadModel } from "@weeklyreport/shared";

// The accepted server section, narrowed to what confirming a choice needs.
export interface PersistedStageRecords {
  readonly items: readonly Pick<
    ReportSectionReadModel["items"][number],
    "id" | "projectId" | "stageNames"
  >[];
  readonly risks: readonly Pick<
    ReportSectionReadModel["risks"][number],
    "id" | "projectId" | "stageNames"
  >[];
  readonly decisions: readonly Pick<
    ReportSectionReadModel["decisions"][number],
    "id" | "productId" | "stageNames"
  >[];
}

// This accepted save's draft-row to server-row mapping. A row absent here was
// not part of the save, so it can confirm nobody's pending choice.
export interface PersistedRecordIdentity {
  readonly clientId: string;
  readonly serverId: string;
}

export interface PendingStage {
  readonly productId: string;
  readonly stageName: string;
}

// The same pending choice, moved from the draft row the save was made for to
// the server row that save created.
interface PendingRekey {
  readonly from: string;
  readonly to: string;
  readonly stage: PendingStage;
}

interface PendingConfirmation {
  readonly recordId: string;
  readonly stage: PendingStage;
}

// What one accepted save does to the pending choices.
interface PendingSettlement {
  readonly confirmed: readonly PendingConfirmation[];
  readonly dropped: readonly string[];
  readonly rekeyed: readonly PendingRekey[];
}

interface ConfirmedTarget {
  readonly serverId: string;
  readonly productId: string;
  readonly stageName: string;
}

function recordConfirms(
  record: {
    readonly id?: string | undefined;
    readonly stageNames: readonly string[];
  },
  parentId: string | null | undefined,
  target: ConfirmedTarget,
): boolean {
  return (
    record.id === target.serverId &&
    parentId === target.productId &&
    record.stageNames.length === 1 &&
    record.stageNames[0] === target.stageName
  );
}

function sectionHasSingleton(section: PersistedStageRecords, target: ConfirmedTarget): boolean {
  return (
    section.items.some((item) => recordConfirms(item, item.projectId, target)) ||
    section.risks.some((risk) => recordConfirms(risk, risk.projectId, target)) ||
    section.decisions.some((decision) => recordConfirms(decision, decision.productId, target))
  );
}

// A newer choice already lives under the server row: remove only the stale
// draft-id entry.
function moveToServerRow(
  pending: ReadonlyMap<string, PendingStage>,
  move: PendingRekey,
  { dropped, rekeyed }: { readonly dropped: string[]; readonly rekeyed: PendingRekey[] },
): void {
  if (pending.has(move.to)) dropped.push(move.from);
  else rekeyed.push(move);
}

// Sorts the pending choices against one accepted save. A choice the server
// stored is confirmed, and a created row's choice moves from its draft id to
// the server row the echo names so the next save can confirm it. A stale entry
// under the draft id is removed when a newer choice already sits under that
// server row; that newer choice itself is left untouched. Anything else stays
// pending.
export function settlePendingChoices(
  section: PersistedStageRecords,
  pending: ReadonlyMap<string, PendingStage>,
  serverIdByClientId: ReadonlyMap<string, string>,
): PendingSettlement {
  const confirmed: PendingConfirmation[] = [];
  const dropped: string[] = [];
  const rekeyed: PendingRekey[] = [];
  for (const [recordId, stage] of pending) {
    const serverId = serverIdByClientId.get(recordId) ?? recordId;
    const target: ConfirmedTarget = {
      serverId,
      productId: stage.productId,
      stageName: stage.stageName,
    };
    if (sectionHasSingleton(section, target)) confirmed.push({ recordId, stage });
    else if (serverId !== recordId)
      moveToServerRow(pending, { from: recordId, to: serverId, stage }, { dropped, rekeyed });
  }
  return { confirmed, dropped, rekeyed };
}
