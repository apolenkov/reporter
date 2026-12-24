import type {
  MyHistoryEntry,
  PublishedLineage,
  ReopenBlockedReason,
  ReportSectionReadModel,
} from "@weeklyreport/shared";

import type { AppLocale } from "../../../../../../i18n/config";
import type { CrossAuthorEntry } from "../../../../../period";
import type {
  CrossAuthorContentRow,
  CrossAuthorRow,
  LeadFormLoadedContext,
  LeadFormLoadedInput,
} from "../../../../../report-sections";
import { leadFormGenerationOf } from "../../../../../report-sections";
import type { RecordVisibility } from "../../../../../report-sections/client";

// Declared data-loading seam — not the hook's raw return type.
export interface LeadFormLoadedData {
  readonly byPeriodData: { readonly section: ReportSectionReadModel } | undefined;
  readonly toolbarVisibility: RecordVisibility;
  readonly onRecordVisibilityChange: (next: RecordVisibility) => void;
  readonly isForeignSlidesDeck: boolean;
  readonly targetReportId: string | null;
  readonly activeReportId: string | null;
  readonly visibilityHydrated: boolean;
  readonly unifiedView: boolean;
  readonly recordVisibility: RecordVisibility;
  readonly crossAuthors: CrossAuthorEntry[];
  readonly foreignContent: readonly CrossAuthorContentRow[] | undefined;
  readonly foreignContentPending: boolean;
}

interface LeadFormByPeriodLoaded {
  readonly section: ReportSectionReadModel;
  readonly readOnly: boolean;
  readonly canRequestReopen: boolean;
  readonly reopenBlockedReason?: ReopenBlockedReason | null | undefined;
  readonly publishedLineage: PublishedLineage;
}

const PENDING_REOPEN_REASON = "pending_request_exists" satisfies ReopenBlockedReason;

export interface LeadFormLoadingState {
  readonly isLoading: boolean;
  readonly awaitingRoleRedirect: boolean;
  readonly awaitingCanonicalRedirect: boolean;
  readonly activeData: ReportSectionReadModel | null | undefined;
  readonly byPeriodData: LeadFormByPeriodLoaded | undefined;
  readonly historyData: readonly MyHistoryEntry[] | undefined;
}

export interface LeadFormLoadedBundle {
  readonly active: ReportSectionReadModel;
  readonly draftSection: ReportSectionReadModel;
  readonly byPeriodData: LeadFormByPeriodLoaded;
  readonly historyData: readonly MyHistoryEntry[];
}

export interface LeadFormViewModelData {
  readonly crossAuthors: readonly CrossAuthorRow[];
  readonly foreignContent: readonly CrossAuthorContentRow[] | undefined;
  readonly isEveryone: boolean;
  readonly visibilityHydrated: boolean;
  readonly isForeignSlidesDeck: boolean;
  readonly organizationTimeZone?: string | undefined;
}

interface LeadFormPresentationState {
  readonly isSubmitted: boolean;
  readonly selectedPeriodId: string | null;
  readonly showArchivePeriods: boolean;
}

// Called after required reads are ready; the mirrored draft must still match
// the server generation before it can enter the loaded editor.
export function resolveLeadFormLoaded(
  data: LeadFormLoadingState,
  draftSection: ReportSectionReadModel | null,
): LeadFormLoadedBundle | null {
  if (
    data.isLoading ||
    data.awaitingRoleRedirect ||
    data.awaitingCanonicalRedirect ||
    data.activeData === undefined ||
    data.activeData === null ||
    !data.byPeriodData ||
    !data.historyData ||
    !draftSection ||
    leadFormGenerationOf(data.byPeriodData.section) !== leadFormGenerationOf(draftSection)
  ) {
    return null;
  }
  return {
    active: data.activeData,
    draftSection,
    byPeriodData: data.byPeriodData,
    historyData: data.historyData,
  };
}

interface LeadFormViewModelInputOptions {
  readonly presentation: LeadFormPresentationState;
  readonly locale?: AppLocale | undefined;
}

export function leadFormViewModelInput(
  data: LeadFormViewModelData,
  loaded: LeadFormLoadedBundle,
  { presentation, locale = "en" }: LeadFormViewModelInputOptions,
): LeadFormLoadedInput {
  return {
    active: loaded.active,
    draftSection: loaded.draftSection,
    serverReadOnly: loaded.byPeriodData.readOnly,
    canRequestReopen: loaded.byPeriodData.canRequestReopen,
    hasPendingReopen: loaded.byPeriodData.reopenBlockedReason === PENDING_REOPEN_REASON,
    publishedLineage: loaded.byPeriodData.publishedLineage,
    history: loaded.historyData,
    organizationTimeZone: data.organizationTimeZone,
    crossAuthors: data.crossAuthors,
    foreignContent: data.foreignContent,
    isEveryone: data.isEveryone,
    visibilityHydrated: data.visibilityHydrated,
    isForeignSlidesDeck: data.isForeignSlidesDeck,
    isSubmitted: presentation.isSubmitted,
    selectedPeriodId: presentation.selectedPeriodId,
    showArchivePeriods: presentation.showArchivePeriods,
    locale,
  };
}

// The declared slice LeadFormLoaded and its children read — narrower than the
// shell data, which also carries LeadForm's own draft/chrome inputs.
export function buildLeadFormLoadedData(
  data: Omit<LeadFormLoadedData, "onRecordVisibilityChange"> & {
    readonly setRecordVisibility: LeadFormLoadedData["onRecordVisibilityChange"];
  },
): LeadFormLoadedData {
  return {
    byPeriodData: data.byPeriodData,
    toolbarVisibility: data.toolbarVisibility,
    onRecordVisibilityChange: data.setRecordVisibility,
    isForeignSlidesDeck: data.isForeignSlidesDeck,
    targetReportId: data.targetReportId,
    activeReportId: data.activeReportId,
    visibilityHydrated: data.visibilityHydrated,
    unifiedView: data.unifiedView,
    recordVisibility: data.recordVisibility,
    crossAuthors: data.crossAuthors,
    foreignContent: data.foreignContent,
    foreignContentPending: data.foreignContentPending,
  };
}

// Only VALUES flow into the draft module — no ref protocol crosses the file
// boundary, so the module owns its own refresh ordering.
export function loadedContextOf(viewModel: {
  readonly products: LeadFormLoadedContext["products"];
  readonly currentWeekItems: LeadFormLoadedContext["currentWeekItems"];
  readonly nextWeekItems: LeadFormLoadedContext["nextWeekItems"];
}): LeadFormLoadedContext {
  return {
    products: viewModel.products,
    currentWeekItems: viewModel.currentWeekItems,
    nextWeekItems: viewModel.nextWeekItems,
  };
}
