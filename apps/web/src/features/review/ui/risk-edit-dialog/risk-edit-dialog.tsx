"use client";

import { type JSX, useId } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { stageDisplayName } from "../../../../shared/lib/format/stage-label";
import { DialogSurface } from "../../../../shared/ui/dialogs/dialog-surface";
import { DocumentBodyPortal } from "../../../../shared/ui/dialogs/document-body-portal";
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

// Flagged owned stages for product parents only (activities own no stage).
function PreCheckedStagesBanner({
  parentName,
  preCheckedStages,
}: {
  readonly parentName: string;
  readonly preCheckedStages: readonly {
    name: string;
    severity: RiskSeverity;
  }[];
}) {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  return (
    <div className="mb-4 rounded-md border border-[var(--color-status-at-risk-border)] bg-[var(--color-status-at-risk-bg)] px-3 py-2 text-xs">
      <div className="font-medium text-[var(--color-status-at-risk-fg)]">
        {parentName} →{" "}
        {preCheckedStages
          .map((s) =>
            t("review.riskDialog.preCheckedFlagged", {
              name: stageDisplayName(s.name, locale),
              severity:
                s.severity === "blocked"
                  ? t("review.riskCard.blocked")
                  : t("review.riskCard.atRisk"),
            }),
          )
          .join(" · ")}
      </div>
      <div className="mt-0.5 text-xs text-[var(--color-status-at-risk-fg)]">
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
        text={dialog.text}
        onTextChange={dialog.onTextChange}
        textError={dialog.textError}
        textRef={textRef}
        impact={dialog.impact}
        onImpactChange={dialog.onImpactChange}
        impactError={dialog.impactError}
        impactRef={impactRef}
        mitigation={dialog.mitigation}
        onMitigationChange={dialog.onMitigationChange}
        mitigationError={dialog.mitigationError}
        mitigationRef={mitigationRef}
        detailsOptional={dialog.detailsOptional}
        parent={dialog.parent}
        parentError={dialog.parentError}
        products={products}
        activities={activities}
        onParentChange={dialog.onParentChange}
        isActivityParent={dialog.isActivityParent}
        stageNames={dialog.stageNames}
        availableStages={dialog.availableStages}
        severity={dialog.severity}
        isZeroOwnedStageDeadEnd={dialog.isDeadEnd}
        stageError={dialog.stageError}
        onStageChange={dialog.onStageChange}
        onSeveritySelect={dialog.onSeveritySelect}
      />
    </>
  );
}

interface RiskDialogSurfaceProps {
  readonly isPending?: boolean | undefined;
  readonly dialog: RiskDialogState;
  readonly surfaceRef: RiskDialog["dialogSurfaceRef"];
  readonly onCancel: () => void;
  readonly onDelete?: (() => void) | undefined;
  readonly children: React.ReactNode;
}

function RiskDialogSurface({
  isPending,
  dialog,
  surfaceRef,
  onCancel,
  onDelete,
  children,
}: RiskDialogSurfaceProps) {
  const t = useTranslations("leadRecords");
  const headingId = useId();
  return (
    <DialogSurface
      isPending={isPending}
      surfaceRef={surfaceRef}
      onDismiss={onCancel}
      onBackdropKeyDown={dialog.handleKeyDown}
      surfaceClassName="mx-4 max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-[var(--radius)] bg-[var(--color-popover)] p-4 md:p-6 shadow-2xl"
      ariaLabelledBy={headingId}
    >
      <h2
        id={headingId}
        className="mb-4 font-[family-name:var(--font-sans)] text-lg font-semibold text-[var(--color-foreground)]"
      >
        {dialog.headerVerb}{" "}
        {dialog.parentName ? (
          <span className="text-[var(--color-muted-foreground)]">— {dialog.parentName}</span>
        ) : null}
      </h2>

      {children}

      <RecordDialogFooter
        sticky
        saveLabel={t("review.riskDialog.saveRisk")}
        onCancel={onCancel}
        onSave={dialog.handleSave}
        onDelete={onDelete}
        saveDisabled={dialog.isDeadEnd}
        savePending={isPending}
      />
    </DialogSurface>
  );
}

function RiskEditDialogContent(props: RiskEditDialogProps) {
  const activities = props.activities ?? [];
  // One id scope per open dialog instance: field ids and their derived
  // -error/-limit/-hint nodes stay unique when two editors co-mount.
  const idPrefix = useId();
  const { dialogSurfaceRef, textRef, impactRef, mitigationRef, ...dialog } = useRiskEditDialog({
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

  return (
    <DocumentBodyPortal>
      <RiskDialogSurface
        isPending={props.isPending}
        dialog={dialog}
        surfaceRef={dialogSurfaceRef}
        onCancel={dialog.requestClose}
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
      </RiskDialogSurface>
      {dialog.discardDialog}
    </DocumentBodyPortal>
  );
}
