"use client";

import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { FormDialog } from "../../../../shared/ui/dialogs/form-dialog";
import { RecordDialogFooter } from "../../../../shared/ui/forms/record-dialog-footer";
import type { ParentActivityOption } from "../../model/lead-submit-readiness/record-parent";
import type { KanbanItem, Product, RiskEntry } from "../../model/status-overview-next-step/types";
import { ItemEditDialogFields } from "../item-card-status-icons/item-edit-dialog-fields";
import { choicesForWeek } from "../item-inline-editor/item-status-choices";
import { useItemEditDialog } from "../status-overview/use-item-edit-dialog";

const EMPTY_ACTIVITIES: readonly ParentActivityOption[] = [];

export interface ItemEditDialogProps {
  readonly isPending?: boolean | undefined;
  readonly open: boolean;
  // null = create (append); non-null = edit (upsert by id).
  readonly item: KanbanItem | null;
  readonly products: readonly Product[];
  // When set, parent picker offers activities; activity parent hides stage step.
  readonly activities?: readonly ParentActivityOption[] | undefined;
  readonly week: "current" | "next";
  readonly currentUserName?: string | undefined;
  // Requested product seed; a missing or stale ID leaves the parent unresolved.
  readonly defaultProductId?: string | undefined;
  // Activity seed takes precedence when both parent seeds are supplied.
  readonly defaultActivityId?: string | undefined;
  readonly stagesForProduct?: ((productId: string) => readonly string[]) | undefined;
  // Ranks in use this period; duplicate values violate the input contract.
  readonly ownPeriodRanks?: readonly number[] | undefined;
  // Covering risk floors status chips to a locked message (alarm is risk-derived).
  readonly risks?: readonly RiskEntry[] | undefined;
  readonly onSave: (next: KanbanItem) => void;
  readonly onSaveAndAddAnother?: ((next: KanbanItem) => void) | undefined;
  readonly onCancel: () => void;
  readonly onDelete?: (() => void) | undefined;
}

// One mounted dialog owns one draft store; remounting seeds a fresh draft.
export function ItemEditDialog({ open, ...rest }: ItemEditDialogProps): JSX.Element | null {
  if (!open) return null;
  return <ItemEditDialogContent {...rest} />;
}

type ItemEditDialogContentProps = Omit<ItemEditDialogProps, "open">;

function ItemEditDialogContent(props: ItemEditDialogContentProps) {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const { activities = EMPTY_ACTIVITIES, products, week, onDelete } = props;
  const {
    dialogSurfaceRef,
    handleSave,
    headerVerb,
    requestClose,
    discardDialog,
    unloadGuardDialog,
    ...fields
  } = useItemEditDialog({ ...props, activities });

  return (
    <>
      <FormDialog
        title={
          <>
            {headerVerb}{" "}
            {fields.parentName ? (
              <span className="text-muted-foreground">— {fields.parentName}</span>
            ) : null}
          </>
        }
        size="xl"
        pending={props.isPending}
        surfaceRef={dialogSurfaceRef}
        onRequestClose={requestClose}
        onSubmitShortcut={handleSave}
        footer={
          <RecordDialogFooter
            saveLabel={t("ed.si")}
            onCancel={requestClose}
            onSave={handleSave}
            onSaveAndAddAnother={fields.handleSaveAndAddAnother}
            onDelete={onDelete}
            saveDisabled={fields.isDeadEnd}
            savePending={props.isPending}
          />
        }
      >
        <ItemEditDialogFields
          {...fields}
          week={week}
          products={products}
          activities={activities}
          choices={choicesForWeek(week, locale)}
        />
      </FormDialog>
      {discardDialog}
      {unloadGuardDialog}
    </>
  );
}
