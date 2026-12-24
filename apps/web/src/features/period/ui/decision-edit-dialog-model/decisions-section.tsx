"use client";

import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import { Fragment, type JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useEditableListDialog } from "../../../../shared/hooks/dialogs/use-editable-list-dialog";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import { RecordSummary } from "../../../../shared/ui/report-shell/record-summary";
import type { DecisionEntry, ParentActivityOption, Product } from "../../../report-sections";
import { unfinishedRecordLabel } from "../../../report-sections";
import { DecisionCard } from "../decision-card";
import { DecisionEditDialog } from "./decision-edit-dialog";

interface DecisionsSectionProps {
  readonly summaryOnly?: boolean | undefined;
  readonly decisions: readonly DecisionEntry[];
  readonly readOnly?: boolean | undefined;
  readonly onChange?: ((decisions: DecisionEntry[]) => void) | undefined;
  readonly defaultProductName?: string | undefined;
  // Seeds new decision owners; edit/delete uses the id-based `foreign` flag,
  // never a free-text name match.
  readonly currentUserName?: string | undefined;
  // Re-scopes available stages when the selected product changes.
  readonly stagesForProduct?: ((productId: string) => readonly string[]) | undefined;
  readonly products?: readonly Product[] | undefined;
  // Lets a decision use an attached activity rather than a product as parent.
  readonly activities?: readonly ParentActivityOption[] | undefined;
  readonly defaultProductId?: string | undefined;
  // A decision raised from an Activity starts in that Activity.
  readonly defaultActivityId?: string | undefined;
  readonly addSignal?: number | undefined;
  // Published-lineage rows stay resolvable but cannot be deleted.
  readonly publishedLockedIds?: ReadonlySet<string> | undefined;
  /** The author's own form: a decision may be saved before its impact. */
  readonly unfinishedAllowed?: boolean | undefined;
}

// A decision created from this section keeps the parent label the dialog
// actually resolved — an absent product name is never replaced with a
// fabricated catch-all label.
function withCreateDefaults(
  saved: DecisionEntry,
  defaultProductName: string | undefined,
): DecisionEntry {
  const names = [saved.productName, defaultProductName];
  return {
    ...saved,
    productName: names.find((name) => name !== undefined && name !== "") ?? "",
  };
}

function ownsDecisionLineage(row: DecisionEntry, edited: DecisionEntry): boolean {
  return (
    !row.foreign &&
    (row.id === edited.id || Boolean(edited.stableId && row.stableId === edited.stableId))
  );
}

function replaceByLineage(
  decisions: readonly DecisionEntry[],
  saved: DecisionEntry,
): DecisionEntry[] {
  return decisions.map((row) =>
    ownsDecisionLineage(row, saved)
      ? { ...row, ...saved, id: row.id, stableId: row.stableId ?? saved.stableId }
      : row,
  );
}

type DecisionListDialog = ReturnType<typeof useEditableListDialog<DecisionEntry>>;

interface DecisionDeletion {
  readonly requestDeleteById: (id: string) => void;
  readonly confirmDelete: () => void;
}

function deletionActions(props: DecisionsSectionProps, list: DecisionListDialog): DecisionDeletion {
  const { decisions, readOnly = false, onChange, publishedLockedIds } = props;
  const { pendingDelete, requestDelete, clearPendingDelete } = list;

  const requestDeleteById = (id: string) => {
    const decision = decisions.find((d) => d.id === id);
    if (!decision || publishedLockedIds?.has(id)) return;
    requestDelete(decision);
  };

  const confirmDelete = () => {
    if (!pendingDelete) return;
    if (readOnly || publishedLockedIds?.has(pendingDelete.id)) {
      clearPendingDelete();
      return;
    }
    onChange?.(decisions.filter((d) => d.id !== pendingDelete.id));
    clearPendingDelete();
  };

  return { requestDeleteById, confirmDelete };
}

interface DecisionsEditing extends DecisionDeletion {
  readonly dialogState: DecisionListDialog["dialogState"];
  readonly dialogKey: string;
  readonly pendingDelete: DecisionEntry | null;
  readonly clearPendingDelete: () => void;
  readonly openEdit: (decision: DecisionEntry) => void;
  readonly saveDecision: (saved: DecisionEntry) => void;
  readonly cancelDialog: () => void;
}

// Owns the create/edit dialog and the confirm-delete flow; every write rebuilds
// the list and hands it back through `onChange`.
function useDecisionsEditing(props: DecisionsSectionProps): DecisionsEditing {
  const { decisions, readOnly = false, onChange, addSignal = 0 } = props;
  const list = useEditableListDialog<DecisionEntry>({ readOnly, addSignal });
  const { dialogState, close } = list;

  const saveDecision = (saved: DecisionEntry) => {
    if (readOnly) return;
    const creating = dialogState.open && dialogState.mode === "create";
    onChange?.(
      creating
        ? [...decisions, withCreateDefaults(saved, props.defaultProductName)]
        : replaceByLineage(decisions, saved),
    );
    close();
  };

  return {
    dialogState,
    dialogKey: list.dialogKey,
    pendingDelete: list.pendingDelete,
    clearPendingDelete: list.clearPendingDelete,
    openEdit: list.openEdit,
    ...deletionActions(props, list),
    saveDecision,
    cancelDialog: close,
  };
}

interface DecisionsListProps {
  readonly decisions: readonly DecisionEntry[];
  readonly readOnly: boolean;
  readonly publishedLockedIds: ReadonlySet<string> | undefined;
  readonly onEdit: (decision: DecisionEntry) => void;
  readonly onDelete: (id: string) => void;
}

function DecisionsList(props: DecisionsListProps) {
  const { decisions, readOnly } = props;
  const t = useTranslations("leadPeriod");
  if (decisions.length === 0) {
    return (
      <EmptyState
        size="compact"
        title={readOnly ? t("decision.emptyReadOnly") : t("decision.emptyEditable")}
      />
    );
  }

  return (
    <>
      {decisions.map((decision) => (
        <Fragment key={decision.id}>
          <DecisionCard
            decision={decision}
            readOnly={readOnly}
            publishedLocked={props.publishedLockedIds?.has(decision.id) === true}
            onEdit={props.onEdit}
            onDelete={props.onDelete}
          />
        </Fragment>
      ))}
    </>
  );
}

interface DecisionPartProps {
  readonly section: DecisionsSectionProps;
  readonly editing: DecisionsEditing;
}

function DecisionRecords({ section, editing }: DecisionPartProps) {
  const locale = useAppLocale();
  const { summaryOnly, decisions } = section;
  return (
    <>
      {summaryOnly && (
        <RecordSummary
          records={decisions.filter((record) => !record.foreign)}
          incompleteLabel={(record) => unfinishedRecordLabel(record.draftSaveState, locale)}
          kind="decision"
          onEdit={section.readOnly ? undefined : editing.openEdit}
        />
      )}
      {(!summaryOnly || decisions.some((record) => record.foreign)) && (
        <DecisionsList
          decisions={summaryOnly ? decisions.filter((record) => record.foreign) : decisions}
          readOnly={section.readOnly ?? false}
          publishedLockedIds={section.publishedLockedIds}
          onEdit={editing.openEdit}
          onDelete={editing.requestDeleteById}
        />
      )}
    </>
  );
}

function isLockedLineageEdit({ section, editing }: DecisionPartProps): boolean {
  const { dialogState } = editing;
  if (!dialogState.open || dialogState.mode !== "edit") return false;
  return section.decisions.some(
    (row) =>
      ownsDecisionLineage(row, dialogState.entity) && section.publishedLockedIds?.has(row.id),
  );
}

function DecisionDialogHost({ section, editing }: DecisionPartProps) {
  const { dialogState } = editing;
  return (
    <DecisionEditDialog
      key={editing.dialogKey}
      open={dialogState.open}
      decision={dialogState.open && dialogState.mode === "edit" ? dialogState.entity : null}
      defaultOwner={section.currentUserName}
      stagesForProduct={section.stagesForProduct}
      products={section.products}
      activities={section.activities}
      defaultProductId={section.defaultProductId}
      defaultActivityId={section.defaultActivityId}
      unfinishedAllowed={section.unfinishedAllowed}
      publishedLocked={isLockedLineageEdit({ section, editing })}
      onSave={editing.saveDecision}
      onCancel={editing.cancelDialog}
    />
  );
}

function DecisionDeleteDialog({ editing }: { readonly editing: DecisionsEditing }) {
  const t = useTranslations("leadPeriod");
  const { pendingDelete } = editing;
  const text = pendingDelete?.text;
  return (
    <ConfirmDeleteDialog
      open={pendingDelete !== null}
      title={t("decision.deleteTitle")}
      preview={text === undefined || text === "" ? t("decision.noDescription") : text}
      subtitle={pendingDelete ? t("decision.owner", { owner: pendingDelete.owner }) : undefined}
      onConfirm={editing.confirmDelete}
      onCancel={editing.clearPendingDelete}
    />
  );
}

export function DecisionsSection(props: DecisionsSectionProps): JSX.Element {
  const editing = useDecisionsEditing(props);
  return (
    <div className="space-y-3">
      <DecisionRecords section={props} editing={editing} />
      <DecisionDialogHost section={props} editing={editing} />
      <DecisionDeleteDialog editing={editing} />
    </div>
  );
}
