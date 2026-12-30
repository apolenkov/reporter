export { hasCompleteRiskDetails } from "./model/alarms/risk-completeness";
export {
  confirmSavedRecord,
  confirmSavedRecordRemoval,
} from "./model/autosave/autosave-record-confirmation";
export type {
  CommentsViewProps,
  DecisionComposerProps,
  DecisionInput,
  ItemComposerProps,
  Parent,
  RiskComposerProps,
  RiskInput,
} from "./model/contextual-entry-contract";
export { crossAuthorContentFetchEnabled } from "./model/cross-author/cross-author-content-gate";
export type { DraftStageMemory } from "./model/draft-stage-memory";
export { createDraftStageMemory } from "./model/draft-stage-memory";
export {
  formSectionOf,
  leadSlidePreview,
  withFormSection,
  withSlideSections,
} from "./model/form-section";
export type { HeadActivityRecords } from "./model/head-activity-records";
export {
  activityHasRecords,
  buildHeadActivityRecords,
  hasActivityEvents,
  isQuietActivity,
} from "./model/head-activity-records";
export { STATUS_BADGE } from "./model/item-card-style";
export { buildItemDialogProps } from "./model/item-dialog-props";
export {
  persistableItemStatusToWorkflow,
  workflowToItemStatus,
} from "./model/item-status/item-status";
export type { CrossAuthorRow } from "./model/item-status/lead-cross-author";
export type { CrossAuthorContentRow } from "./model/item-status/lead-cross-author-content";
export {
  buildConfirmAllCarriedPatch,
  buildConfirmCarriedItemPatch,
  buildMoveItemPatch,
  buildNextWeekPlanAcknowledgementPatch,
  isSavedNextWeekPlan,
  promoteContinuationPatch,
} from "./model/lead-actions/lead-item-actions";
export {
  buildSetItemStatusPatch,
  type ItemStatusInput,
  itemStatusRiskText,
} from "./model/lead-actions/lead-item-status-patch";
export type { DraftPatch } from "./model/lead-form/draft/lead-form-draft-patch";
export { applyDraftPatch } from "./model/lead-form/draft/lead-form-draft-patch";
export { matchesCreatedRecord } from "./model/lead-form/draft/lead-form-draft-record";
export type { LeadFormGeneration } from "./model/lead-form/lead-form-generation";
export { leadFormGenerationOf } from "./model/lead-form/lead-form-generation";
export type {
  LeadFormLoadedInput,
  LeadFormLoadedViewModel,
} from "./model/lead-form/lead-form-loaded-view-model";
export { buildLeadFormLoadedViewModel } from "./model/lead-form/lead-form-loaded-view-model";
export type {
  LeadFormLoadedContext,
  SubmitOutcome,
} from "./model/lead-form/lead-form-submit-context";
export { leadPeriodLabel } from "./model/lead-form/lead-form-write-port/lead-period-label";
export type { RiskPrefillRequest } from "./model/lead-form/lead-form-write-port/risk-prefill";
export type {
  LeadActivityCard,
  LeadDecisionEntry,
  LeadKanbanItem,
  LeadReviewFeedbackRecord,
  LeadRiskEntry,
  MappedLeadForm,
} from "./model/lead-form-2/lead-form";
export {
  mapLeadFormData,
  mapLeadItems,
  mapLeadReviewFeedback,
  ownedStagesForProject,
} from "./model/lead-form-2/lead-form";
export type { HistoryEntry } from "./model/lead-form-2/lead-history";
export { mapCompiledHistoryEntries, mapHistoryEntries } from "./model/lead-form-2/lead-history";
export { sectionToDraftPayload } from "./model/lead-form-2/lead-section-draft-payload";
export type { LeadStatus } from "./model/lead-form-2/lead-status";
export { deriveLeadStatus } from "./model/lead-form-2/lead-status";
export type { LeadSubmitReadiness } from "./model/lead-submit-readiness/lead-submit-readiness";
export { pendingReviewLabel } from "./model/lead-submit-readiness/lead-submit-readiness";
export { isBoardEmpty, splitItemBoard } from "./model/lead-submit-readiness/next-week-columns";
export type {
  ParentActivityOption,
  RecordParent,
} from "./model/lead-submit-readiness/record-parent";
export { resolveRecordParent } from "./model/lead-submit-readiness/record-parent";
export { reportHasContent } from "./model/lead-submit-readiness/report-content";
export {
  previewHealth,
  projectReportHealthPulse,
  type ReportHealthPulse,
} from "./model/lead-submit-readiness/report-health-pulse";
export { toNavigationPeriod } from "./model/lead-submit-readiness/report-period";
export {
  STAGE_CHIP_BOX_HEIGHT,
  STATUS_CONFIG,
} from "./model/lead-submit-readiness/stage-chip-config";
export { sortByPriorityRank } from "./model/priority/priority-sort";
export {
  computeEffectiveStageNames,
  isUnstagedProject,
  isZeroOwnedStageDeadEnd,
  resolveInitialStageNames,
} from "./model/stage-ownership/stage-ownership";
export { canonicalStageNames, riskCoversStage } from "./model/stage-ownership/stage-tags";
export {
  buildStatusOverviewLineage,
  countPendingPlans,
} from "./model/stage-ownership/status-overview-lineage";
export type {
  StatusOverviewCreateTarget,
  StatusOverviewEditTarget,
  StatusOverviewItem,
  StatusOverviewModel,
  StatusOverviewRecordTarget,
  StatusOverviewUnit,
} from "./model/status-overview-next-step/status-overview";
export { projectStatusOverview } from "./model/status-overview-next-step/status-overview";
export type { PlanVerdict } from "./model/status-overview-next-step/status-overview-verdict";
export {
  planVerdictWrite,
  recordedVerdict,
} from "./model/status-overview-next-step/status-overview-verdict";
export { trafficToStageStatus } from "./model/status-overview-next-step/traffic-light";
export type {
  DecisionEntry,
  KanbanItem,
  Product,
  ReportPeriod,
  RiskEntry,
  StageAssignment,
  StageStatus,
} from "./model/status-overview-next-step/types";
export {
  annotateOwnRiskCoverage,
  applyRiskSeverityFloor,
  coveringRisksForStage,
} from "./model/status-risk/lead-form-risk-coverage";
export {
  mapWeeklyReport,
  mapWeeklyReportLeadGroups,
} from "./model/weekly-report-groupers/weekly-report";
export { STAGE_SEPARATOR } from "./model/weekly-report-groupers/weekly-report-groupers";
export type {
  MapWeeklyReportResult,
  WeeklyPortfolioProduct,
  WeeklyProductReport,
  WeeklyProductStatus,
  WeeklyReportDecision,
  WeeklyReportItem,
  WeeklyReportRisk,
} from "./model/weekly-report-groupers/weekly-report-types";
export { ActivityRecordDetails } from "./ui/activity/activity-record-details";
export { UnifiedActivitySection } from "./ui/activity/unified-activity-section";
export { BoardEmptyState } from "./ui/board-empty-state";
export { BoardGrid } from "./ui/board-grid";
export {
  DraftStageMemoryProvider,
  DraftStageMemoryScopeProvider,
  useDraftStageMemory,
} from "./ui/draft-stage-memory-context";
export { PublishedRecordMarker } from "./ui/item-card-actions";
export { ItemCard } from "./ui/item-card-status-icons/item-card";
export { ItemDialogStack } from "./ui/item-card-status-icons/item-dialog-stack";
export { resolveSaveProduct } from "./ui/item-card-status-icons/item-edit-dialog-helpers";
export { ItemEditDialog } from "./ui/item-edit-dialog/item-edit-dialog";
export {
  createItemEditDraftStore,
  type ItemEditDraftStore,
} from "./ui/item-edit-dialog/item-edit-draft-store";
export { ItemInlineEditor } from "./ui/item-inline-editor/item-inline-editor";
export {
  type ItemReplyPort,
  ItemReplyProvider,
  type ItemReplyScope,
} from "./ui/item-inline-editor/item-reply-context";
export { useItemReplyScope } from "./ui/item-inline-editor/item-reply-context";
export { NextWeekSection } from "./ui/next-week/next-week-section";
export {
  duplicateLineIndexes,
  weekEntryTextsKey,
} from "./ui/overview-record-context/overview-duplicate-entry-text";
export {
  OverviewEntryContext,
  type PasteStatus,
  type WeeklyNotes,
} from "./ui/overview-record-context/overview-entry-input";
export {
  type ActiveRecordEditor,
  OverviewRecordContext,
} from "./ui/overview-record-context/overview-record-context";
export { ParentPicker } from "./ui/overview-week-grid/parent-picker";
export { StageChip } from "./ui/overview-week-grid/stage-chip";
export { StageStep } from "./ui/overview-week-grid/stage-step/stage-step";
export {
  DecisionRecordContent,
  ItemRecordContent,
  RiskRecordContent,
} from "./ui/records/report-record-rows";
export {
  StatusOverview,
  StatusOverviewColumnHeadings,
  useHealthInspection,
} from "./ui/status-overview/status-overview";
export { unfinishedRecordLabel } from "./ui/status-overview/unfinished-record-label";
export type {
  StatusOverviewEditorSlot,
  StatusOverviewRecordSlot,
} from "./ui/status-overview-activity-draft/status-overview-editor-slot";
export { StatusOverviewInlineItemEditor } from "./ui/status-overview-inline-item-editor/status-overview-inline-item-editor";
export type {
  SetStatusOptions,
  VerdictHandler,
  VerdictSubject,
} from "./ui/status-overview-inline-item-editor/status-overview-item-handlers";
export { RowOrderNumber } from "./ui/status-overview-item-metadata/status-overview-lineage-row/status-overview-lineage-row";
export { StatusOverviewUnitRow } from "./ui/status-overview-outcome-audit/status-overview-row";
export {
  useVerdictOptions,
  VerdictRail,
} from "./ui/status-overview-status-input/status-overview-verdict-controls";
export { UnsavedEditsPanel } from "./ui/unsaved-edits/unsaved-edits-panel";
export { UnsavedEditsScopeProvider } from "./ui/unsaved-edits/unsaved-edits-scope-provider";
export {
  UnitCollapseAll,
  type UnitCollapseValue,
} from "./ui/week-page/collapse/unit-collapse-context";
export { usePreviewFolds, WeekPageCards } from "./ui/week-page/overview-layout-context";
