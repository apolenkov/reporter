import type { ReportSectionReadModel } from "@weeklyreport/shared";
import type { Dispatch, SetStateAction } from "react";

import type { AppLocale } from "../../../../i18n/config";
import type { LeadFormGeneration } from "../lead-form/lead-form-generation";
import type { LeadFormWritePort } from "../lead-form/lead-form-write-port/lead-form-write-port";
import type { DraftSaveContent } from "../lead-form-2/lead-section-draft-payload";

export type { DraftSaveContent } from "../lead-form-2/lead-section-draft-payload";

export type AutosaveState = "idle" | "pending" | "saving" | "saved" | "error";

// One save attempt: the comparison key it was scheduled under, the content to
// persist, and the optimistic-lock version plus activation it belongs to.
export type PersistedSaveResult =
  | {
      readonly status: "accepted";
      readonly token: string;
      readonly payload: DraftSaveContent;
      readonly reportSectionId: string;
      readonly version: number;
    }
  | {
      readonly status: "failed" | "superseded" | "obsolete";
      readonly token: string;
    };

export interface PersistedSaveAttempt {
  readonly token: string;
  readonly settle: (result: PersistedSaveResult) => void;
}

export interface AutosaveRequest {
  readonly persistedAttempt?: PersistedSaveAttempt | undefined;
  readonly key: string;
  readonly payload: DraftSaveContent;
  readonly version: number;
  readonly generation: symbol;
}

export interface AutosaveSnapshot {
  /** Uncertainty lasts until a confirmed baseline replaces it. */
  readonly lastFailureKind?: "rejected" | "uncertain" | undefined;
  readonly state: AutosaveState;
  readonly lastSavedAt: Date | null;
  readonly dirty: boolean;
  /** Exact payload/baseline equality, independent of whether saves are enabled. */
  readonly currentPayloadMatchesSavedBaseline: boolean;
  readonly isInFlight: boolean;
  // Cancel the debounce timer and trigger an immediate save.
  readonly forceSave: () => Promise<void>;
}

export interface SavedDraftRecordIdentity {
  readonly clientId: string;
  readonly serverId: string;
  readonly stableId: string | null;
  /** Exact next-step value carried by the persisted item payload, when present. */
  readonly persistedNextStepText?: string | null | undefined;
}

export interface AutosaveSaveReceipt {
  readonly sequence: number;
  /** Unique to one report-section editor activation. */
  readonly scope?: string | undefined;
  readonly generation: LeadFormGeneration;
  readonly reportSectionId: string;
  readonly version: number;
  readonly itemIdentities: readonly SavedDraftRecordIdentity[];
  readonly expectedVersion?: number | undefined;
  readonly submittedPayload?: DraftSaveContent | undefined;
  readonly persistedRisks?: ReportSectionReadModel["risks"] | undefined;
  readonly persistedDecisions?: ReportSectionReadModel["decisions"] | undefined;
  readonly persistedItems?: ReportSectionReadModel["items"] | undefined;
  readonly attemptToken?: string | undefined;
}

// Internal write-coordinator controls. The public Lead Form exposes only the
// snapshot above; authoritative non-autosave commands use these controls to
// replace the saved baseline without scheduling a redundant draft save.
export interface AutosaveController extends AutosaveSnapshot {
  readonly recovery?: AutosaveRecovery | null;
  readonly retrySameAttempt?: (token: string) => boolean;
  readonly isRecoveryBlocked?: () => boolean;
  /** Explicit, guarded write even when the payload equals the saved baseline. */
  readonly savePersisted: (token: string) => Promise<PersistedSaveResult>;
  readonly abandonPersisted: (token: string) => void;
  readonly primeBaseline: (savedKey: string) => void;
  readonly adoptBaseline: (savedKey: string, source: "read" | "write") => void;
}

export interface UseLeadFormAutosaveArgs {
  readonly writePort: LeadFormWritePort;
  readonly reportSectionId: string | null;
  readonly payload: DraftSaveContent | null;
  readonly enabled: boolean;
  readonly debounceMs?: number;
  // An exact baseline key keeps a fresh server load clean until the user edits;
  // callers own stable serialization.
  readonly initialSavedKey?: string | null;
  // Next save compares against this revision; refetches re-sync the live value.
  readonly version: number;
  // Propagate each server-confirmed version so submit/fillFrom use the current lock.
  readonly onVersionChange: (version: number) => void;
  // Reconcile confirmed identities in both the visible draft and queued write.
  readonly onSaved?: (
    section: ReportSectionReadModel,
    payload: DraftSaveContent,
    context: SavedDraftContext,
  ) => SavedDraftReconciliation;
  readonly onUncertainWrite?: (request: AutosaveRequest) => void;
  // Conflict handler lets the caller refetch and suppress the generic toast.
  readonly onConflict?: (contextualAttempt?: boolean, failed?: AutosaveRequest) => void;
  // A draft equal to this key holds conflict-retained text: it is unsaved and
  // must wait for the Lead instead of autosaving over the newer revision.
  readonly heldKey?: string | null;
  // Partially typed rows the payload cannot carry yet. They arm the unload
  // guard without scheduling a save, because that save would send the same
  // payload and mint a new version for nothing.
  readonly localOnlyRows?: number;
  readonly locale?: AppLocale | undefined;
}

interface SavedDraftContext {
  readonly queuedPayload: DraftSaveContent | null;
  readonly attempt?: {
    readonly token: string | undefined;
    readonly expectedVersion: number;
  };
}

interface SavedDraftReconciliation {
  readonly savedKey: string;
  readonly queuedPayload: DraftSaveContent | null;
}

// Internal engine types; the live object stays private to its owning module.
export interface AutosaveSinks {
  readonly setFailureKind?: (kind: "rejected" | "uncertain" | undefined) => void;
  readonly setRecovery?: (state: AutosaveRecovery | null) => void;
  readonly setState: Dispatch<SetStateAction<AutosaveState>>;
  readonly setLastSavedAt: (savedAt: Date | null) => void;
  readonly setLastSavedKey: (savedKey: string) => void;
  readonly rearmRetry: () => void;
}

export interface AutosaveRecovery {
  /** Every dispatched copy was rejected by the version check. */
  readonly versionConflict?: boolean;
  readonly token: string;
  readonly reportSectionId: string;
  readonly expectedVersion: number;
  readonly phase: "pending" | "ambiguous" | "reconciliation";
  readonly pendingTransports: number;
}
