"use client";

import type { JSX, RefObject } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import { DecisionEditDialog } from "../../../period";
import type { DecisionEntry, KanbanItem, RiskEntry } from "../../../report-sections";
import { ItemEditDialog } from "../../../report-sections";
import { RiskEditDialog } from "../../../review";
import type {
  ownPeriodRanks,
  SlideInlineEditRecord,
  toDialogActivities,
  toDialogProducts,
  toDialogRisks,
} from "../../model/slide-grid-authors/slide-inline-edit";

export type SlideInlineItemRecord = Extract<SlideInlineEditRecord, { kind: "item" }>;
export type SlideInlineRiskRecord = Extract<SlideInlineEditRecord, { kind: "risk" }>;
export type SlideInlineDecisionRecord = Extract<SlideInlineEditRecord, { kind: "decision" }>;

interface SlideInlineEditorDialogsProps {
  readonly isPending: boolean;
  readonly inlineEditRecord: SlideInlineEditRecord | null;
  readonly pendingDeleteRecord: SlideInlineEditRecord | null;
  readonly currentUserName?: string | undefined;
  readonly dialogProducts: ReturnType<typeof toDialogProducts>;
  readonly dialogActivities: ReturnType<typeof toDialogActivities>;
  readonly dialogRanks: ReturnType<typeof ownPeriodRanks>;
  readonly dialogRisks: ReturnType<typeof toDialogRisks>;
  readonly stagesForProduct: (productId: string) => readonly string[];
  readonly onItemSave: (next: KanbanItem) => void;
  readonly onRiskSave: (next: RiskEntry) => void;
  readonly onDecisionSave: (next: DecisionEntry) => void;
  readonly onCancelEdit: () => void;
  readonly onRequestDelete: () => void;
  readonly onConfirmDelete: () => void;
  readonly onCancelDelete: () => void;
  readonly restoreFocusFallbackRef?: RefObject<HTMLElement | null> | undefined;
}

export function getActiveItemRecord(
  record: SlideInlineEditRecord | null,
): SlideInlineItemRecord | null {
  return record?.kind === "item" ? record : null;
}

export function getActiveRiskRecord(
  record: SlideInlineEditRecord | null,
): SlideInlineRiskRecord | null {
  return record?.kind === "risk" ? record : null;
}

export function getActiveDecisionRecord(
  record: SlideInlineEditRecord | null,
): SlideInlineDecisionRecord | null {
  return record?.kind === "decision" ? record : null;
}

function SavingStatus({ isPending }: { readonly isPending: boolean }) {
  const t = useTranslations("siteSlides");
  if (!isPending) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="fixed bottom-4 left-1/2 z-[var(--layer-toast)] -translate-x-1/2 rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-compact font-semibold text-[var(--color-foreground)] shadow-lg"
    >
      {t("inlineEdit.savingStatus")}
    </div>
  );
}

// The three edit dialogs differ only in the record they bind; catalogs and
// cancel/delete wiring are identical for all of them.
function sharedDialogProps(props: SlideInlineEditorDialogsProps): SharedDialogProps {
  return {
    isPending: props.isPending,
    products: props.dialogProducts,
    activities: props.dialogActivities,
    stagesForProduct: props.stagesForProduct,
    onCancel: props.onCancelEdit,
    onDelete: props.onRequestDelete,
  };
}

function RecordEditDialogs(props: SlideInlineEditorDialogsProps) {
  const { inlineEditRecord } = props;
  const shared = sharedDialogProps(props);
  return (
    <>
      <InlineItemDialog
        {...shared}
        record={getActiveItemRecord(inlineEditRecord)}
        currentUserName={props.currentUserName}
        ranks={props.dialogRanks}
        risks={props.dialogRisks}
        onSave={props.onItemSave}
      />
      <InlineRiskDialog
        {...shared}
        record={getActiveRiskRecord(inlineEditRecord)}
        onSave={props.onRiskSave}
      />
      <InlineDecisionDialog
        {...shared}
        record={getActiveDecisionRecord(inlineEditRecord)}
        currentUserName={props.currentUserName}
        onSave={props.onDecisionSave}
      />
    </>
  );
}

export function SlideInlineEditorDialogs(props: SlideInlineEditorDialogsProps): JSX.Element {
  const t = useTranslations("siteSlides");
  const { pendingDeleteRecord } = props;
  return (
    <>
      <SavingStatus isPending={props.isPending} />
      <RecordEditDialogs {...props} />
      <ConfirmDeleteDialog
        isPending={props.isPending}
        open={pendingDeleteRecord !== null}
        title={pendingDeleteRecord?.deleteTitle ?? t("inlineEdit.deleteRecordFallback")}
        preview={pendingDeleteRecord?.deletePreview ?? ""}
        subtitle={pendingDeleteRecord?.deleteSubtitle}
        onConfirm={props.onConfirmDelete}
        onCancel={props.onCancelDelete}
        restoreFocusFallbackRef={props.restoreFocusFallbackRef}
      />
    </>
  );
}

interface SharedDialogProps {
  readonly isPending: boolean;
  readonly products: ReturnType<typeof toDialogProducts>;
  readonly activities: ReturnType<typeof toDialogActivities>;
  readonly stagesForProduct: (productId: string) => readonly string[];
  readonly onCancel: () => void;
  readonly onDelete: () => void;
}

interface ItemDialogProps extends SharedDialogProps {
  readonly record: SlideInlineItemRecord | null;
  readonly currentUserName?: string | undefined;
  readonly ranks: ReturnType<typeof ownPeriodRanks>;
  readonly risks: ReturnType<typeof toDialogRisks>;
  readonly onSave: (next: KanbanItem) => void;
}

function InlineItemDialog({ record, ranks, ...passed }: ItemDialogProps) {
  return (
    <ItemEditDialog
      key={record ? `slide-item-${record.ref.stableId}` : "slide-item"}
      {...passed}
      open={record !== null}
      item={record?.item ?? null}
      week={record?.week ?? "current"}
      ownPeriodRanks={ranks}
    />
  );
}

interface RiskDialogProps extends SharedDialogProps {
  readonly record: SlideInlineRiskRecord | null;
  readonly onSave: (next: RiskEntry) => void;
}

function InlineRiskDialog({ record, ...passed }: RiskDialogProps) {
  return (
    <RiskEditDialog
      key={record ? `slide-risk-${record.ref.stableId}` : "slide-risk"}
      {...passed}
      open={record !== null}
      risk={record?.risk ?? null}
    />
  );
}

interface DecisionDialogProps extends SharedDialogProps {
  readonly record: SlideInlineDecisionRecord | null;
  readonly currentUserName?: string | undefined;
  readonly onSave: (next: DecisionEntry) => void;
}

function InlineDecisionDialog({ record, currentUserName, ...passed }: DecisionDialogProps) {
  return (
    <DecisionEditDialog
      key={record ? `slide-decision-${record.ref.stableId}` : "slide-decision"}
      {...passed}
      open={record !== null}
      decision={record?.decision ?? null}
      defaultOwner={currentUserName}
      defaultProductId={passed.products[0]?.id}
    />
  );
}
