import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { useMemo } from "react";
import { toast } from "sonner";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { logClientError } from "../../../../shared/lib/errors/client-error-reporting";
import { mutationErrorMessage } from "../../../../shared/lib/errors/mutation-error-message";
import { invalidateLeadForm } from "../../../../shared/lib/query/cache-keys";
import { isConflictError } from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import {
  type MappedLeadForm,
  type ParentActivityOption,
  type Product,
  type RiskEntry,
  sectionToDraftPayload,
} from "../../../report-sections";
import { useStoredDraftLedger } from "../../../report-sections/client";
import type { GridRowEditableRef } from "../../model/slide-grid-authors/slide-grid-rows";
import type { SlideInlineEditRecord } from "../../model/slide-grid-authors/slide-inline-edit";
import {
  ownedStagesForProduct,
  ownPeriodRanks,
  resolveSlideInlineRecord,
  toDialogActivities,
  toDialogProducts,
  toDialogRisks,
} from "../../model/slide-grid-authors/slide-inline-edit";
type SaveOperation = "saved" | "deleted";

interface SlideDraftSaveMutation {
  readonly saveDraftSection: (
    section: ReportSectionReadModel,
    nextSection: ReportSectionReadModel,
    operation: SaveOperation,
  ) => void;
  readonly isPending: boolean;
}

interface SaveCallbacks {
  readonly refetchSection: () => Promise<unknown>;
  readonly onSaved: (sectionId: string) => void;
}

interface SaveContext extends SaveCallbacks {
  readonly ledger: ReturnType<typeof useStoredDraftLedger>;
  readonly qc: ReturnType<typeof useQueryClient>;
  readonly trpc: ReturnType<typeof useTRPC>;
  readonly t: ReturnType<typeof useTranslations<"siteSlides">>;
}

function draftSaveInput(
  ledger: SaveContext["ledger"],
  section: ReportSectionReadModel,
  nextSection: ReportSectionReadModel,
) {
  const payload = sectionToDraftPayload(nextSection);
  const deleted = ledger.deletionsFor({
    ...payload,
    version: section.version,
  });
  return {
    ...payload,
    version: section.version,
    ...(deleted.length > 0 ? { deletedIncompleteRecords: deleted } : {}),
  };
}

function reportSaveFailure(
  err: unknown,
  reportSectionId: string,
  { refetchSection, t }: SaveContext,
): void {
  if (!isConflictError(err)) {
    // Keep the raw failure for diagnostics; the toast shows either the
    // curated domain message or the safe generic copy.
    logClientError("slides.inlineEdit.save_failed", err, {
      component: "useSlideInlineEditor",
      procedure: "reports.saveDraft",
      reportSectionId,
    });
    toast.error(mutationErrorMessage(err, t("inlineEdit.toastSaveFailed")));
    return;
  }
  void refetchSection()
    .then(() => {
      toast.error(t("inlineEdit.toastConflictReloaded"));
    })
    .catch(() => {
      toast.error(t("inlineEdit.toastConflictReloadFailed"));
    });
}

function saveHandlersFor(context: SaveContext, sectionId: string, operation: SaveOperation) {
  const { ledger, qc, trpc, t, refetchSection, onSaved } = context;
  return {
    onSuccess: (saved: Parameters<SaveContext["ledger"]["record"]>[0]) => {
      ledger.record(saved);
      invalidateLeadForm(qc, trpc);
      void refetchSection().catch(() => undefined);
      onSaved(sectionId);
      toast.success(
        operation === "deleted" ? t("inlineEdit.toastDeleted") : t("inlineEdit.toastSaved"),
      );
    },
    onError: (err: unknown) => {
      reportSaveFailure(err, sectionId, context);
    },
  };
}

// Single write path for inline save/delete; conflict reloads rather than toast-retrying.
export function useSlideDraftSaveMutation({
  refetchSection,
  onSaved,
}: SaveCallbacks): SlideDraftSaveMutation {
  const t = useTranslations("siteSlides");
  const trpc = useTRPC();
  const qc = useQueryClient();
  const ledger = useStoredDraftLedger();
  const saveDraftMut = useMutation(trpc.reports.saveDraft.mutationOptions());

  function saveDraftSection(
    section: ReportSectionReadModel,
    nextSection: ReportSectionReadModel,
    operation: SaveOperation,
  ) {
    if (saveDraftMut.isPending) return;
    const context = { ledger, qc, trpc, t, refetchSection, onSaved };
    saveDraftMut.mutate(
      draftSaveInput(ledger, section, nextSection),
      saveHandlersFor(context, section.reportSectionId, operation),
    );
  }

  return { saveDraftSection, isPending: saveDraftMut.isPending };
}

// Resolves one grid row (the open editor's or the pending delete's) back to its
// underlying record; null until section, formData and the row ref all exist.
function useSlideInlineRecord(
  section: ReportSectionReadModel | null,
  formData: MappedLeadForm | null,
  rowRef: GridRowEditableRef | null,
) {
  const locale = useAppLocale();
  return useMemo(
    () =>
      section && formData && rowRef
        ? resolveSlideInlineRecord(section, formData, { ref: rowRef, locale })
        : null,
    [formData, rowRef, section, locale],
  );
}

interface InlineEditDialogData {
  readonly dialogActivities: readonly ParentActivityOption[];
  readonly inlineEditRecord: SlideInlineEditRecord | null;
  readonly pendingDeleteRecord: SlideInlineEditRecord | null;
  readonly stagesForProduct: (productId: string) => readonly string[];
  readonly dialogProducts: Product[];
  readonly dialogRanks: readonly number[];
  readonly dialogRisks: RiskEntry[];
}

interface DialogDataArgs {
  readonly section: ReportSectionReadModel | null;
  readonly formData: MappedLeadForm | null;
  readonly inlineEditRef: GridRowEditableRef | null;
  readonly pendingDeleteRef: GridRowEditableRef | null;
}

// Pure lookups for dialog options and the open/pending-delete records — no local state.
export function useInlineEditDialogData({
  section,
  formData,
  inlineEditRef,
  pendingDeleteRef,
}: DialogDataArgs): InlineEditDialogData {
  const fromFormData = useMemo(
    () => ({
      dialogProducts: formData ? toDialogProducts(formData) : [],
      dialogRanks: formData ? ownPeriodRanks(formData) : [],
      dialogRisks: formData ? toDialogRisks(formData) : [],
    }),
    [formData],
  );
  const dialogActivities = useMemo(() => (section ? toDialogActivities(section) : []), [section]);
  const inlineEditRecord = useSlideInlineRecord(section, formData, inlineEditRef);
  const pendingDeleteRecord = useSlideInlineRecord(section, formData, pendingDeleteRef);
  const stagesForProduct = (productId: string) =>
    section ? ownedStagesForProduct(section, productId) : [];

  return {
    ...fromFormData,
    dialogActivities,
    inlineEditRecord,
    pendingDeleteRecord,
    stagesForProduct,
  };
}
