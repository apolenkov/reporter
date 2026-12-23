import * as effects from "../autosave-effects";
import type { PersistedIntentOwner } from "../autosave-persisted-intent";
import type { SaveRecoveryHandle } from "../autosave-recovery";
import type { AutosaveSinks } from "../autosave-types";
import type { AutosaveEngine } from "./engine-contract";
import type { SaveTimer } from "./save-timer";

interface BaselineOwners {
  readonly recovery: SaveRecoveryHandle;
  readonly persisted: PersistedIntentOwner;
  readonly timer: SaveTimer;
  readonly recordSaved: (savedKey: string | null) => void;
  readonly dropQueuedForActivation: () => void;
}

type BaselineOperations = Pick<
  AutosaveEngine,
  "abandonPersisted" | "primeBaseline" | "adoptBaseline"
>;

export function baselineOperations(
  owners: BaselineOwners,
  sinks: AutosaveSinks,
): BaselineOperations {
  const { recovery, persisted, timer, recordSaved } = owners;
  return {
    abandonPersisted: (token: string) => {
      if (!recovery.admitsAbandon(token)) return;
      if (persisted.abandon(token)) sinks.rearmRetry();
    },
    primeBaseline: (savedKey: string) => {
      if (recovery.blocked()) return;
      recordSaved(savedKey);
      sinks.setFailureKind?.(undefined);
      sinks.setLastSavedKey(savedKey);
    },
    adoptBaseline: (savedKey: string, source: "read" | "write") => {
      if (recovery.blocked()) return;
      timer.cancel();
      persisted.adopt();
      recordSaved(savedKey);
      owners.dropQueuedForActivation();
      effects.reportAdoptedBaseline(sinks, savedKey, source);
    },
  };
}
