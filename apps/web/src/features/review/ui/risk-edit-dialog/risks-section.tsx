"use client";

import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { stageDisplayList } from "../../../../shared/lib/format/stage-label";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import { RecordSummary } from "../../../../shared/ui/report-shell/record-summary";
import type { ParentActivityOption, Product, RiskEntry } from "../../../report-sections";
import { unfinishedRecordLabel } from "../../../report-sections";
import { RiskCard } from "../review-acknowledge-bar/risk-card";
import { riskDisplayName } from "../review-acknowledge-bar/risk-card-parts";
import { deriveRiskDialogSeedProps } from "../review-acknowledge-bar/risk-edit-dialog-helpers";
import type {
  RiskAddPrefill,
  RiskListEditing,
} from "../section-verdict-control/use-risk-list-editing";
import { useRiskListEditing } from "../section-verdict-control/use-risk-list-editing";
import { RiskEditDialog } from "./risk-edit-dialog";

interface RisksSectionProps {
  readonly summaryOnly?: boolean | undefined;
  readonly risks: readonly RiskEntry[];
  readonly readOnly?: boolean | undefined;
  readonly onChange?: ((next: readonly RiskEntry[]) => void) | undefined;
  readonly addPrefill?: RiskAddPrefill | undefined;
  // Products provide picker options and the default create parent.
  readonly products?: readonly Product[] | undefined;
  readonly activities?: readonly ParentActivityOption[] | undefined;
  // Owned stages for the dialog stage selector, scoped per project.
  readonly stagesForProduct?: ((productId: string) => readonly string[]) | undefined;
  readonly sectionAuthorName?: string | undefined;
  readonly addSignal?: number | undefined;
  // The author's own form lets a named risk be saved before its details.
  readonly unfinishedAllowed?: boolean | undefined;
}

interface RiskListProps {
  readonly risks: readonly RiskEntry[];
  readonly readOnly: boolean;
  readonly products?: readonly Product[] | undefined;
  readonly sectionAuthorName?: string | undefined;
  readonly onEdit: (risk: RiskEntry) => void;
  readonly onDelete: (id: string) => void;
  readonly onToggleSeverity: (risk: RiskEntry) => void;
}

function RiskList({
  risks,
  readOnly,
  products,
  sectionAuthorName,
  onEdit,
  onDelete,
  onToggleSeverity,
}: RiskListProps) {
  const t = useTranslations("leadRecords");
  if (risks.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface-empty)] p-6 text-center text-sm text-[var(--color-muted-foreground)]">
        {readOnly ? t("review.riskDialog.emptyReadOnly") : t("review.riskDialog.emptyEditable")}
      </div>
    );
  }

  return (
    <>
      {risks.map((risk) => (
        <RiskCard
          key={risk.id}
          risk={risk}
          readOnly={readOnly}
          sectionAuthorName={sectionAuthorName}
          linkedProductStatus={
            products?.find((product) => product.id === risk.productId)?.overallStatus
          }
          onEdit={onEdit}
          onDelete={onDelete}
          onToggleSeverity={onToggleSeverity}
        />
      ))}
    </>
  );
}

interface RisksSectionDialogsProps {
  readonly editing: RiskListEditing;
  readonly products?: readonly Product[] | undefined;
  readonly activities?: readonly ParentActivityOption[] | undefined;
  readonly stagesForProduct?: ((productId: string) => readonly string[]) | undefined;
  readonly unfinishedAllowed?: boolean | undefined;
}

function RisksSectionDialogs({
  editing,
  products,
  activities,
  stagesForProduct,
  unfinishedAllowed,
}: RisksSectionDialogsProps) {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  const { pendingDelete } = editing;

  return (
    <>
      <RiskEditDialog
        key={editing.dialogKey}
        open={editing.dialogState.open}
        products={products ?? []}
        activities={activities}
        stagesForProduct={stagesForProduct}
        unfinishedAllowed={unfinishedAllowed}
        onSave={editing.saveFromDialog}
        onCancel={editing.cancelDialog}
        {...deriveRiskDialogSeedProps(editing.dialogState, editing.createPrefill)}
      />

      <ConfirmDeleteDialog
        open={pendingDelete !== null}
        title={t("review.riskDialog.deleteTitle")}
        preview={pendingDelete?.text || t("review.riskDialog.noDescription")}
        subtitle={
          pendingDelete
            ? `${riskDisplayName(pendingDelete, locale)} · ${
                stageDisplayList(pendingDelete.stageNames, locale) ||
                t("review.riskDialog.noStageSet")
              }`
            : undefined
        }
        onConfirm={editing.confirmDelete}
        onCancel={editing.clearPendingDelete}
      />
    </>
  );
}

export function RisksSection({
  summaryOnly,
  risks,
  readOnly = false,
  onChange,
  addPrefill,
  products,
  activities,
  stagesForProduct,
  sectionAuthorName,
  addSignal = 0,
  unfinishedAllowed,
}: RisksSectionProps): JSX.Element {
  const locale = useAppLocale();
  const editing = useRiskListEditing({
    risks,
    readOnly,
    onChange,
    addSignal,
    addPrefill,
    seedProductId: products?.[0]?.id,
  });

  return (
    <div className="space-y-4">
      {summaryOnly && (
        <RecordSummary
          records={risks.filter((record) => !record.foreign)}
          incompleteLabel={(record) => unfinishedRecordLabel(record.draftSaveState, locale)}
          kind="risk"
          onEdit={readOnly ? undefined : editing.openEdit}
        />
      )}
      {(!summaryOnly || risks.some((record) => record.foreign)) && (
        <RiskList
          risks={summaryOnly ? risks.filter((record) => record.foreign) : risks}
          readOnly={readOnly}
          products={products}
          sectionAuthorName={sectionAuthorName}
          onEdit={editing.openEdit}
          onDelete={editing.requestDeleteById}
          onToggleSeverity={editing.toggleSeverity}
        />
      )}

      <RisksSectionDialogs
        editing={editing}
        products={products}
        activities={activities}
        stagesForProduct={stagesForProduct}
        unfinishedAllowed={unfinishedAllowed}
      />
    </div>
  );
}
