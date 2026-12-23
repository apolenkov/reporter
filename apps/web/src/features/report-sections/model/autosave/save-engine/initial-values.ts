import { type AutosaveMutationHandle, unboundAutosaveMutation } from "../autosave-mutation";
import {
  createPersistedIntentOwner,
  type PersistedIntentOwner,
} from "../autosave-persisted-intent";
import { createSaveRecovery, type SaveRecoveryHandle } from "../autosave-recovery";
import type { AutosaveRequest, AutosaveSinks, UseLeadFormAutosaveArgs } from "../autosave-types";
import { createSaveTimer, type SaveTimer } from "./save-timer";

interface AutosaveValues {
  readonly persisted: PersistedIntentOwner;
  readonly recovery: SaveRecoveryHandle;
  readonly inFlight: Set<AutosaveRequest>;
  readonly generation: symbol;
  readonly version: number;
  readonly lastSaved: string;
  readonly timer: SaveTimer;
  readonly args: UseLeadFormAutosaveArgs;
  readonly mutation: AutosaveMutationHandle;
}

export function initialAutosaveValues(
  args: UseLeadFormAutosaveArgs,
  sinks: AutosaveSinks,
): AutosaveValues {
  return {
    persisted: createPersistedIntentOwner(),
    recovery: createSaveRecovery((state) => sinks.setRecovery?.(state)),
    inFlight: new Set<AutosaveRequest>(),
    generation: Symbol("autosave-generation"),
    version: args.version,
    lastSaved: "",
    timer: createSaveTimer(),
    args,
    mutation: unboundAutosaveMutation(),
  };
}
