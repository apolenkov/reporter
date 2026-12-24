import * as effects from "../autosave-effects";
import type { PersistedIntentOwner } from "../autosave-persisted-intent";
import type { AutosaveRequest, AutosaveSinks, UseLeadFormAutosaveArgs } from "../autosave-types";

export interface FailedSave {
  readonly err: unknown;
  readonly request: AutosaveRequest;
}

/** Reports a failure of the current activation's newest save and drops its queue. */
export function reportCurrentFailure(
  { err, request }: FailedSave,
  current: {
    readonly persisted: PersistedIntentOwner;
    readonly args: UseLeadFormAutosaveArgs;
    readonly sinks: AutosaveSinks;
    readonly uncertain: boolean;
    readonly lastSaved: string | null;
    readonly recordSaved: (savedKey: string | null) => void;
  },
): void {
  const { persisted, args, sinks, uncertain } = current;
  const queuedSectionId = persisted.queued()?.payload.reportSectionId ?? null;
  persisted.replaceQueued(null);
  if (uncertain) {
    current.recordSaved(null);
    args.onUncertainWrite?.(request);
    sinks.setLastSavedAt(null);
  }
  effects.reportSaveFailure(err, {
    args,
    sinks,
    contextual: Boolean(request.persistedAttempt),
    uncertain: uncertain || current.lastSaved === null,
    request,
    retry:
      queuedSectionId !== null && queuedSectionId === args.reportSectionId && !persisted.blocked(),
  });
}
