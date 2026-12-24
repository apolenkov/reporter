"use client";

import type { JSX } from "react";

import { useEditableListDialog } from "../../../../shared/hooks/dialogs/use-editable-list-dialog";
import type { UnifiedActivityEntry } from "../../model/activity/unified-activity-entry";
import { useUnifiedActivityEditing } from "../../model/activity/use-unified-activity-editing";
import type { KanbanItem, Product, RiskEntry } from "../../model/status-overview-next-step/types";
import { ItemEditDialog, type ItemEditDialogProps } from "../item-edit-dialog/item-edit-dialog";
import { ActivityBucketList, EmptyActivityPlaceholder } from "./activity-bucket-list";
import { UnifiedActivityDialogs } from "./unified-activity-dialogs";

interface UnifiedActivitySectionProps {
  readonly entries: readonly UnifiedActivityEntry[];
  // Own risks for ItemCard alarm derivation (parity with Current/Next); activity
  // items skip derivation (no product-stage parent).
  readonly risks?: readonly RiskEntry[] | undefined;
  readonly readOnly?: boolean | undefined;
  // Per-week items so the parent reuses existing per-type merge handlers.
  readonly onWeekItemsChange?:
    ((week: "current" | "next", items: KanbanItem[]) => void) | undefined;
  readonly currentUserName?: string | undefined;
  readonly products?: readonly Product[] | undefined;
  readonly activities?: ItemEditDialogProps["activities"];
  readonly stagesForProduct?: ((productId: string) => readonly string[]) | undefined;
  readonly ownPeriodRanks?: readonly number[] | undefined;
  readonly addSignal?: number | undefined;
  readonly publishedLockedIds?: ReadonlySet<string> | undefined;
  readonly onMarkComplete?: ((id: string) => void) | undefined;
  readonly onMoveToNextWeek?: ((id: string) => void) | undefined;
}

type ActivityCreationArgs = Pick<
  UnifiedActivitySectionProps,
  "entries" | "products" | "activities" | "onWeekItemsChange"
> & { readonly readOnly: boolean; readonly addSignal: number };

function useCreationDialog({ readOnly, addSignal, products, activities }: ActivityCreationArgs) {
  const defaultProduct = products?.[0];
  const defaultActivityId = defaultProduct ? undefined : activities?.[0]?.id;
  return useEditableListDialog<KanbanItem>({
    readOnly,
    addSignal,
    seedProductId: defaultProduct?.id,
    seedActivityId: defaultActivityId,
    requireSeed: true,
  });
}

function useActivityCreation(args: ActivityCreationArgs) {
  const { entries, readOnly, onWeekItemsChange } = args;
  const creation = useCreationDialog(args);
  const isCreating = creation.dialogState.open && creation.dialogState.mode === "create";
  const currentItems = entries
    .filter((entry) => entry.week === "current")
    .map((entry) => entry.item);

  function saveCreated(next: KanbanItem): void {
    if (readOnly) return;
    onWeekItemsChange?.("current", [...currentItems, next]);
    creation.close();
  }

  const seed =
    creation.dialogState.open && creation.dialogState.mode === "create"
      ? creation.dialogState
      : undefined;
  return {
    dialogKey: creation.dialogKey,
    close: creation.close,
    isCreating,
    saveCreated,
    defaultProductId: seed?.seedProductId,
    defaultActivityId: seed?.seedActivityId,
  };
}

function ActivityEntries({
  section,
  readOnly,
  editing,
}: {
  readonly section: UnifiedActivitySectionProps;
  readonly readOnly: boolean;
  readonly editing: ReturnType<typeof useUnifiedActivityEditing>;
}): JSX.Element {
  if (section.entries.length === 0) return <EmptyActivityPlaceholder readOnly={readOnly} />;
  return (
    <ActivityBucketList
      entries={section.entries}
      risks={section.risks}
      readOnly={readOnly}
      publishedLockedIds={section.publishedLockedIds}
      onEdit={editing.requestEdit}
      onDelete={editing.requestDelete}
      onMarkComplete={section.onMarkComplete}
      onMoveToNextWeek={section.onMoveToNextWeek}
    />
  );
}

function ActivityChangeDialogs({
  context,
  editing,
}: {
  readonly context: ReturnType<typeof dialogContext>;
  readonly editing: ReturnType<typeof useUnifiedActivityEditing>;
}): JSX.Element {
  return (
    <UnifiedActivityDialogs
      {...context}
      editState={editing.editState}
      pendingDelete={editing.pendingDelete}
      onSave={editing.saveEdited}
      onCancelEdit={editing.cancelEdit}
      onConfirmDelete={editing.confirmDelete}
      onCancelDelete={editing.cancelDelete}
    />
  );
}

// What every item dialog of this section reads from it.
function dialogContext(section: UnifiedActivitySectionProps) {
  return {
    products: section.products ?? [],
    activities: section.activities,
    currentUserName: section.currentUserName,
    stagesForProduct: section.stagesForProduct,
    ownPeriodRanks: section.ownPeriodRanks,
    risks: section.risks,
  };
}

// Opt-in by-state view (AppSettings.unifiedActivityView).
export function UnifiedActivitySection(props: UnifiedActivitySectionProps): JSX.Element {
  const { entries, readOnly = false, onWeekItemsChange, addSignal = 0 } = props;
  const editing = useUnifiedActivityEditing({ entries, readOnly, onWeekItemsChange });
  const creation = useActivityCreation({ ...props, readOnly, addSignal });
  const context = dialogContext(props);

  return (
    <div className="space-y-5" data-testid="unified-activity-section">
      <ActivityEntries section={props} readOnly={readOnly} editing={editing} />
      <ActivityChangeDialogs context={context} editing={editing} />
      <ItemEditDialog
        {...context}
        key={creation.dialogKey}
        open={creation.isCreating}
        item={null}
        week="current"
        defaultProductId={creation.defaultProductId}
        defaultActivityId={creation.defaultActivityId}
        onSave={creation.saveCreated}
        onCancel={creation.close}
      />
    </div>
  );
}
