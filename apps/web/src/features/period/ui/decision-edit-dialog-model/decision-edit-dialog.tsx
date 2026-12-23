"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { FormDialog } from "../../../../shared/ui/dialogs/form-dialog";
import { RecordDialogFooter } from "../../../../shared/ui/forms/record-dialog-footer";
import type { DecisionEntry, ParentActivityOption, Product } from "../../../report-sections";
import { DecisionEditDialogFields } from "../decision-edit-dialog-fields";
import { useDecisionEditDialog } from "../settings-periods-fields-base/use-decision-edit-dialog";

const EMPTY_ACTIVITIES: readonly ParentActivityOption[] = [];

interface DecisionEditDialogProps {
  readonly isPending?: boolean | undefined;
  readonly open: boolean;
  readonly decision: DecisionEntry | null;
  readonly defaultOwner?: string | undefined;
  readonly stagesForProduct?: ((productId: string) => readonly string[]) | undefined;
  readonly products?: readonly Product[] | undefined;
  readonly activities?: readonly ParentActivityOption[] | undefined;
  readonly defaultProductId?: string | undefined;
  readonly defaultActivityId?: string | undefined;
  readonly onSave: (next: DecisionEntry) => void;
  readonly onCancel: () => void;
  readonly onDelete?: (() => void) | undefined;
  /** The author's own form: a decision may be saved before its impact. */
  readonly unfinishedAllowed?: boolean | undefined;
  readonly publishedLocked?: boolean | undefined;
}

// Unmounts when closed; each open remounts fresh from props (no reset effect).
export function DecisionEditDialog(props: DecisionEditDialogProps): JSX.Element | null {
  if (!props.open) return null;
  return <DecisionEditDialogContent {...props} />;
}

function DecisionEditDialogContent({
  isPending,
  decision,
  defaultOwner,
  stagesForProduct,
  products,
  activities = EMPTY_ACTIVITIES,
  defaultProductId,
  defaultActivityId,
  onSave,
  onCancel,
  onDelete,
  unfinishedAllowed,
  publishedLocked,
}: DecisionEditDialogProps) {
  const t = useTranslations("leadPeriod");
  const dialog = useDecisionEditDialog({
    decision,
    defaultOwner,
    stagesForProduct,
    products,
    activities,
    defaultProductId,
    defaultActivityId,
    onSave,
    onCancel,
    isPending,
    unfinishedAllowed,
    publishedLocked,
  });

  return (
    <>
      <FormDialog
        title={decision === null ? t("decision.headerAdd") : t("decision.headerEdit")}
        size="xl"
        pending={isPending}
        surfaceRef={dialog.dialogSurfaceRef}
        onRequestClose={dialog.requestClose}
        onSubmitShortcut={dialog.handleSave}
        footer={
          <RecordDialogFooter
            saveLabel={t("decision.saveDecision")}
            onCancel={dialog.requestClose}
            onSave={dialog.handleSave}
            onDelete={onDelete}
            saveDisabled={dialog.isDeadEnd}
            savePending={isPending}
          />
        }
      >
        {/* The risk-dialog layout keeps prose on the left and product/stage
          classification on the right. Decisions have no status or severity. */}
        <DecisionEditDialogFields {...dialog} products={products ?? []} activities={activities} />
      </FormDialog>
      {dialog.discardDialog}
    </>
  );
}
