"use client";

export type {
  AutosaveRecovery,
  AutosaveSaveReceipt,
  AutosaveSnapshot,
  AutosaveState,
  PersistedSaveResult,
} from "./model/autosave/autosave-types";
export type { UnsavedEditsHandle } from "./model/autosave/unsaved-edits/use-unsaved-edits";
export type {
  LeadFormOutcomeResult,
  LeadFormWritePort,
} from "./model/lead-form/lead-form-write-port/lead-form-write-port";
export { isLeadFormWriteConflict } from "./model/lead-form/lead-form-write-port/lead-form-write-port";
export { useLeadFormWritePort } from "./model/lead-form/lead-form-write-port/lead-form-write-port.trpc-adapter";
export { useStoredDraftLedger } from "./model/lead-form/lead-form-write-port/stored-draft-ledger";
export { useGenerationState } from "./model/lead-form/lead-form-write-port/use-generation-state";
export type { LeadFormOutcomeActions } from "./model/lead-form/outcome-coordinator/use-lead-form-outcome-coordinator";
export { useLeadFormDraft } from "./model/lead-form/use-lead-form-draft-core/use-lead-form-draft";
export type { QuickAddItem } from "./model/lead-form/use-lead-form-draft-core/use-lead-form-quick-add";
export { useLeadFormQuickAdd } from "./model/lead-form/use-lead-form-draft-core/use-lead-form-quick-add";
export { useLeadFormRevoke } from "./model/lead-form/use-lead-form-revoke/use-lead-form-revoke";
export type { DraftSaveContent } from "./model/lead-form-2/lead-section-draft-payload";
export { useStatusRiskSync } from "./model/status-risk/use-status-risk";
export type { RecordVisibility } from "./model/visibility/use-record-visibility";
export { useRecordVisibility } from "./model/visibility/use-record-visibility";
export { PhoneWindowHeading } from "./ui/phone/phone-window";
export { useInlineEditUnloadGuard } from "./ui/status-overview/use-inline-edit-unload-guard";
export { StatusOverviewInlineDecisionForm } from "./ui/status-overview-activity-draft/status-overview-inline-decision-form";
export { StatusOverviewInlineRiskForm } from "./ui/status-overview-inline-risk-form/status-overview-inline-risk-form";
