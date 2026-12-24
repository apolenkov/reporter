"use client";

import { type ComponentProps, type JSX, useId } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { stageDisplayName } from "../../../../shared/lib/format/stage/stage-label";
import { FormDialog } from "../../../../shared/ui/dialogs/form-dialog";
import { RecordDialogFooter } from "../../../../shared/ui/forms/record-dialog-footer";
import type { ParentActivityOption, Product, RiskEntry } from "../../../report-sections";
import { RiskEditDialogFields } from "../review-acknowledge-bar/risk-edit-dialog-fields";
import type { RiskSeverity } from "../review-acknowledge-bar/risk-edit-dialog-helpers";
import { useRiskEditDialog } from "../section-verdict-control/use-risk-edit-dialog";

interface RiskEditDialogProps {
  readonly isPending?: boolean | undefined;
  readonly open: boolean;
  // null = create mode, RiskEntry = edit mode.
  readonly risk: RiskEntry | null;
  readonly products: readonly Product[];
  // When set, parent picker offers activities; activity parent hides stages.
  readonly activities?: readonly ParentActivityOption[] | undefined;
  readonly onSave: (next: RiskEntry & { impact: string; mitigation: string }) => void;
  readonly onCancel: () => void;
  readonly defaultProductId?: string | undefined;
  // Create-mode activity parent seed (XOR with product); activity pill raise.
  readonly defaultActivityId?: string | undefined;
  // Chip-raise create prefill; ignored in edit mode (risk values win).
  readonly initialStageNames?: readonly string[] | undefined;
  readonly initialSeverity?: RiskSeverity | undefined;
  // Owned stages for the stage select; [] disables Save with a dead-end notice.
  readonly stagesForProduct?: ((productId: string) => readonly string[]) | undefined;
  readonly onDelete?: (() => void) | undefined;
  // The author's own form: a named risk may be saved before its impact and
  // mitigation are written (openspec: lead-incomplete-record-drafts).
  readonly unfinishedAllowed?: boolean | undefined;
}

// Unmount closed dialogs so each open starts from the supplied seed values.
export function RiskEditDialog(props: RiskEditDialogProps): JSX.Element | null {
  if (!props.open) return null;
  return <RiskEditDialogContent {...props} />;
}

interface FlaggedStage {
  readonly name: string;
  readonly severity: RiskSeverity;
}

function preCheckedSummary(
  stages: readonly FlaggedStage[],
  locale: AppLocale,
  t: AppTranslator<"leadRecords">,
): string {
  return stages
    .map((s) =>
      t("review.riskDialog.preCheckedFlagged", {
        name: stageDisplayName(s.name, locale),
        severity:
          s.severity === "blocked" ? t("review.riskCard.blocked") : t("review.riskCard.atRisk"),
      }),
    )
    .join(" · ");
}

// Flagged owned stages for product parents only (activities own no stage).
function PreCheckedStagesBanner({
  parentName,
  preCheckedStages,
}: {
  readonly parentName: string;
  readonly preCheckedStages: readonly FlaggedStage[];
}) {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  return (
    <div className="mb-4 rounded-md border border-[var(--color-status-at-risk-border)] bg-[var(--color-status-at-risk-bg)] px-3 py-2 text-compact">
      <div className="font-medium text-[var(--color-status-at-risk-fg)]">
        {parentName} → {preCheckedSummary(preCheckedStages, locale, t)}
      </div>
      <div className="mt-0.5 text-compact text-[var(--color-status-at-risk-fg)]">
        {t("review.riskDialog.preCheckedNote")}
      </div>
    </div>
  );
}

type RiskDialog = ReturnType<typeof useRiskEditDialog>;
type RiskFieldRefs = Pick<RiskDialog, "textRef" | "impactRef" | "mitigationRef">;
// Refs travel as their own props: a presentational part that received them
// inside a bag would be reading a ref during render.
type RiskDialogState = Omit<RiskDialog, keyof RiskFieldRefs | "dialogSurfaceRef">;

interface RiskDialogBodyProps extends RiskFieldRefs {
  readonly dialog: RiskDialogState;
  readonly idPrefix: string;
  readonly products: readonly Product[];
  readonly activities: readonly ParentActivityOption[];
}

type RiskFieldsProps = ComponentProps<typeof RiskEditDialogFields>;

function proseFieldProps(dialog: RiskDialogState) {
  return {
    text: dialog.text,
    onTextChange: dialog.onTextChange,
    textError: dialog.textError,
    impact: dialog.impact,
    onImpactChange: dialog.onImpactChange,
    impactError: dialog.impactError,
    mitigation: dialog.mitigation,
    onMitigationChange: dialog.onMitigationChange,
    mitigationError: dialog.mitigationError,
    detailsOptional: dialog.detailsOptional,
  } satisfies Partial<RiskFieldsProps>;
}

function classificationFieldProps(dialog: RiskDialogState) {
  return {
    parent: dialog.parent,
    parentError: dialog.parentError,
    onParentChange: dialog.onParentChange,
    isActivityParent: dialog.isActivityParent,
    stageNames: dialog.stageNames,
    availableStages: dialog.availableStages,
    severity: dialog.severity,
    isZeroOwnedStageDeadEnd: dialog.isDeadEnd,
    stageError: dialog.stageError,
    onStageChange: dialog.onStageChange,
    onSeveritySelect: dialog.onSeveritySelect,
  } satisfies Partial<RiskFieldsProps>;
}

function RiskDialogBody({
  dialog,
  idPrefix,
  products,
  activities,
  textRef,
  impactRef,
  mitigationRef,
}: RiskDialogBodyProps) {
  return (
    <>
      {!dialog.isActivityParent && dialog.preCheckedStages.length > 0 && (
        <PreCheckedStagesBanner
          parentName={dialog.parentName}
          preCheckedStages={dialog.preCheckedStages}
        />
      )}
      <RiskEditDialogFields
        idPrefix={idPrefix}
        textRef={textRef}
        impactRef={impactRef}
        mitigationRef={mitigationRef}
        products={products}
        activities={activities}
        {...proseFieldProps(dialog)}
        {...classificationFieldProps(dialog)}
      />
    </>
  );
}

interface RiskDialogWindowProps {
  readonly isPending?: boolean | undefined;
  readonly dialog: RiskDialogState;
  readonly surfaceRef: RiskDialog["dialogSurfaceRef"];
  readonly onDelete?: (() => void) | undefined;
  readonly children: React.ReactNode;
}

function RiskDialogTitle({ dialog }: { readonly dialog: RiskDialogState }) {
  return (
    <>
      {dialog.headerVerb}{" "}
      {dialog.parentName ? (
        <span className="text-muted-foreground">— {dialog.parentName}</span>
      ) : null}
    </>
  );
}

function RiskDialogFooter({
  isPending,
  dialog,
  onDelete,
}: Pick<RiskDialogWindowProps, "isPending" | "dialog" | "onDelete">) {
  const t = useTranslations("leadRecords");
  return (
    <RecordDialogFooter
      saveLabel={t("review.riskDialog.saveRisk")}
      onCancel={dialog.requestClose}
      onSave={dialog.handleSave}
      onDelete={onDelete}
      saveDisabled={dialog.isDeadEnd}
      savePending={isPending}
    />
  );
}

function RiskDialogWindow({
  isPending,
  dialog,
  surfaceRef,
  onDelete,
  children,
}: RiskDialogWindowProps) {
  return (
    <FormDialog
      title={<RiskDialogTitle dialog={dialog} />}
      size="xl"
      pending={isPending}
      surfaceRef={surfaceRef}
      onRequestClose={dialog.requestClose}
      onSubmitShortcut={dialog.handleSave}
      footer={<RiskDialogFooter isPending={isPending} dialog={dialog} onDelete={onDelete} />}
    >
      {children}
    </FormDialog>
  );
}

function useDialogFromProps(
  props: RiskEditDialogProps,
  idPrefix: string,
  activities: readonly ParentActivityOption[],
) {
  return useRiskEditDialog({
    idPrefix,
    risk: props.risk,
    products: props.products,
    activities,
    onSave: props.onSave,
    onCancel: props.onCancel,
    isPending: props.isPending,
    defaultProductId: props.defaultProductId,
    defaultActivityId: props.defaultActivityId,
    initialStageNames: props.initialStageNames,
    initialSeverity: props.initialSeverity,
    stagesForProduct: props.stagesForProduct,
    unfinishedAllowed: props.unfinishedAllowed,
  });
}

function RiskEditDialogContent(props: RiskEditDialogProps) {
  const activities = props.activities ?? [];
  // One id scope per open dialog instance: field ids and their derived
  // -error/-limit/-hint nodes stay unique when two editors co-mount.
  const idPrefix = useId();
  const state = useDialogFromProps(props, idPrefix, activities);
  const { dialogSurfaceRef, textRef, impactRef, mitigationRef, ...dialog } = state;

  return (
    <>
      <RiskDialogWindow
        isPending={props.isPending}
        dialog={dialog}
        surfaceRef={dialogSurfaceRef}
        onDelete={props.onDelete}
      >
        <RiskDialogBody
          dialog={dialog}
          idPrefix={idPrefix}
          products={props.products}
          activities={activities}
          textRef={textRef}
          impactRef={impactRef}
          mitigationRef={mitigationRef}
        />
      </RiskDialogWindow>
      {dialog.discardDialog}
    </>
  );
}
