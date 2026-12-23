import type { ReportSectionReadModel } from "@weeklyreport/shared";

import * as effects from "../autosave-effects";
import {
  type PersistedIntentOwner,
  persistedResponseMatches,
  reconcileCurrentSave,
} from "../autosave-persisted-intent";
import type { SaveRecoveryHandle } from "../autosave-recovery";
import type { AutosaveRequest, AutosaveSinks, UseLeadFormAutosaveArgs } from "../autosave-types";

export interface CompletedSave {
  readonly saved: ReportSectionReadModel;
  readonly request: AutosaveRequest;
}

// A response for another activation, or one that an unowned request brought
// back for a section or revision the editor has already left.
export function isSupersededSuccess(
  { saved, request }: CompletedSave,
  current: {
    readonly generation: symbol;
    readonly reportSectionId: string | null;
    readonly version: number;
    readonly recovery: SaveRecoveryHandle;
  },
): boolean {
  if (request.generation !== current.generation) return true;
  if (current.recovery.owns(request)) return false;
  return saved.reportSectionId !== current.reportSectionId || saved.version < current.version;
}

/** False when the reply does not confirm the recovery-owned original. */
export function releaseOwnedRecovery(
  current: {
    readonly recovery: SaveRecoveryHandle;
    readonly inFlight: Set<AutosaveRequest>;
    readonly version: number;
  },
  sinks: AutosaveSinks,
  { saved, request }: CompletedSave,
): boolean {
  if (!current.recovery.owns(request)) return true;
  if (!persistedResponseMatches(request, saved) || saved.version < current.version) {
    current.recovery.mismatch(request);
    sinks.setState("error");
    return false;
  }
  current.recovery.clear();
  // Exact competitors cannot commit after the acknowledged CAS winner.
  current.inFlight.clear();
  return true;
}

export function adoptSavedRevision(
  { saved, request }: CompletedSave,
  current: {
    readonly persisted: PersistedIntentOwner;
    readonly args: UseLeadFormAutosaveArgs;
    readonly sinks: AutosaveSinks;
    readonly confirmVersion: (version: number) => void;
    readonly recordSaved: (savedKey: string | null) => void;
  },
): void {
  const { persisted, args, sinks } = current;
  // Bump version before the drain so a queued save rebases instead of
  // self-409ing on the writer's own previous save.
  current.confirmVersion(saved.version);
  args.onVersionChange(saved.version);

  const savedKey = reconcileCurrentSave(persisted, args.onSaved, { saved, request });
  current.recordSaved(savedKey);
  effects.reportAdoptedBaseline(sinks, savedKey, "write");
  const accepted = persisted.accept(request, saved);
  if (accepted) sinks.rearmRetry();
  if (accepted === false) sinks.setState("error");
}
