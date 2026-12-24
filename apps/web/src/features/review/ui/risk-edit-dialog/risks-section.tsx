"use client";

import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import type { JSX } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { stageDisplayList } from "../../../../shared/lib/format/stage/stage-label";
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

function RiskListEmpty({ readOnly }: { readonly readOnly: boolean }) {
  const t = useTranslations("leadRecords");
  return (
    <EmptyState
      size="compact"
      title={readOnly ? t("review.riskDialog.emptyReadOnly") : t("review.riskDialog.emptyEditable")}
    />
  );
}

function RiskList(props: RiskListProps) {
  const { risks, readOnly, products } = props;
  if (risks.length === 0) return <RiskListEmpty readOnly={readOnly} />;

  return (
    <>
      {risks.map((risk) => (
        <RiskCard
          key={risk.id}
          risk={risk}
          readOnly={readOnly}
          sectionAuthorName={props.sectionAuthorName}
          linkedProductStatus={
            products?.find((product) => product.id === risk.productId)?.overallStatus
          }
          onEdit={props.onEdit}
          onDelete={props.onDelete}
          onToggleSeverity={props.onToggleSeverity}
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

function deleteSubtitle(
  risk: RiskEntry,
  locale: AppLocale,
  t: AppTranslator<"leadRecords">,
): string {
  const stages = stageDisplayList(risk.stageNames, locale) || t("review.riskDialog.noStageSet");
  return `${riskDisplayName(risk, locale)} · ${stages}`;
}

function RiskDeleteDialog({ editing }: { readonly editing: RiskListEditing }) {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  const { pendingDelete } = editing;
  const preview = pendingDelete?.text ?? "";

  return (
    <ConfirmDeleteDialog
      open={pendingDelete !== null}
      title={t("review.riskDialog.deleteTitle")}
      preview={preview === "" ? t("review.riskDialog.noDescription") : preview}
      subtitle={pendingDelete ? deleteSubtitle(pendingDelete, locale, t) : undefined}
      onConfirm={editing.confirmDelete}
      onCancel={editing.clearPendingDelete}
    />
  );
}

function RisksSectionDialogs({
  editing,
  products,
  activities,
  stagesForProduct,
  unfinishedAllowed,
}: RisksSectionDialogsProps) {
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

      <RiskDeleteDialog editing={editing} />
    </>
  );
}

interface RiskRecordsProps {
  readonly section: RisksSectionProps;
  readonly readOnly: boolean;
  readonly editing: RiskListEditing;
}

// The author's own rows as a summary, everything else as full cards.
function RiskRecords({ section, readOnly, editing }: RiskRecordsProps) {
  const locale = useAppLocale();
  const { summaryOnly, risks } = section;
  return (
    <>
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
          products={section.products}
          sectionAuthorName={section.sectionAuthorName}
          onEdit={editing.openEdit}
          onDelete={editing.requestDeleteById}
          onToggleSeverity={editing.toggleSeverity}
        />
      )}
    </>
  );
}

export function RisksSection(props: RisksSectionProps): JSX.Element {
  const { readOnly = false, addSignal = 0, products } = props;
  const editing = useRiskListEditing({
    risks: props.risks,
    readOnly,
    onChange: props.onChange,
    addSignal,
    addPrefill: props.addPrefill,
    seedProductId: products?.[0]?.id,
  });

  return (
    <div className="space-y-4">
      <RiskRecords section={props} readOnly={readOnly} editing={editing} />
      <RisksSectionDialogs
        editing={editing}
        products={products}
        activities={props.activities}
        stagesForProduct={props.stagesForProduct}
        unfinishedAllowed={props.unfinishedAllowed}
      />
    </div>
  );
}
