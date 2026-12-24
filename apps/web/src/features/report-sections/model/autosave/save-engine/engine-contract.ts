import type { ReportSectionReadModel } from "@weeklyreport/shared";

import type { AutosaveMutationHandle } from "../autosave-mutation";
import type {
  AutosaveRequest,
  PersistedSaveResult,
  UseLeadFormAutosaveArgs,
} from "../autosave-types";

export interface AutosaveEngine {
  readonly stamp: (next: UseLeadFormAutosaveArgs, mutation: AutosaveMutationHandle) => void;
  readonly onSaveSuccess: (saved: ReportSectionReadModel, request: AutosaveRequest) => void;
  readonly onSaveError: (err: unknown, request: AutosaveRequest) => void;
  readonly armDebounce: (
    payloadKey: string,
    reportSectionId: string,
    debounceMs: number,
  ) => () => void;
  readonly forceSave: () => Promise<void>;
  readonly savePersisted: (token: string) => Promise<PersistedSaveResult>;
  readonly isRecoveryBlocked: () => boolean;
  readonly retrySameAttempt: (token: string) => boolean;
  readonly abandonPersisted: (token: string) => void;
  readonly primeBaseline: (savedKey: string) => void;
  readonly adoptBaseline: (savedKey: string, source: "read" | "write") => void;
  readonly dispose: () => void;
}
