"use client";

import { type JSX, type RefObject, useEffect, useLayoutEffect, useRef } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import type { ParentActivityOption } from "../../model/lead-submit-readiness/record-parent";
import type { ItemEditDialogProps } from "../item-edit-dialog/item-edit-dialog";
import type { ItemEditDraftStore } from "../item-edit-dialog/item-edit-draft-store";
import {
  InlineEditDetails,
  InlineEditPrimaryFields,
} from "../item-edit-dialog/item-inline-editor-subfields";
import { useFocusCancelWhenLocked } from "../status-overview/use-focus-cancel-when-locked";
import { useItemEditDialog } from "../status-overview/use-item-edit-dialog";
import type { ItemEditDiscardBaseline } from "../status-overview/use-item-edit-form-state";

const EMPTY_ACTIVITIES: readonly ParentActivityOption[] = [];

type CommonT = AppTranslator<"common">;

function overviewWeekLabel(week: "current" | "next", tc: CommonT): string {
  return week === "current" ? tc("weeks.current") : tc("weeks.next");
}

function ActiveWeekFieldset({
  week: activeWeek,
  onWeekChange,
  disabled,
}: {
  readonly week: "current" | "next";
  readonly onWeekChange: ((week: "current" | "next") => void) | undefined;
  readonly disabled: boolean;
}) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  if (!onWeekChange) return null;
  return (
    <fieldset>
      <legend className="text-compact font-semibold text-[var(--color-muted-foreground)]">
        {t("ii.aw")}
      </legend>
      <div role="radiogroup" aria-label={t("ii.aw")} className="mt-1 flex gap-2">
        {(["current", "next"] as const).map((week) => (
          <label
            key={week}
            className={`inline-flex min-h-[var(--touch-target-min)] flex-1 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border px-3 text-sm font-semibold focus-within:ring-2 focus-within:ring-[var(--color-ring)] has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 ${activeWeek === week ? "border-[var(--color-toggle-active)] bg-[var(--color-toggle-active)] text-[var(--color-primary-foreground)]" : "border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-foreground)]"}`}
          >
            <input
              type="radio"
              name="overview-active-week"
              value={week}
              checked={activeWeek === week}
              disabled={disabled}
              onChange={() => onWeekChange(week)}
              className="sr-only"
            />
            {overviewWeekLabel(week, tc)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function InlineEditActions({
  saveBlocked,
  onCancel,
  onSaveAndAddAnother,
}: {
  readonly saveBlocked: boolean;
  readonly onCancel: () => void;
  readonly onSaveAndAddAnother?: (() => void) | undefined;
}) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const cancelRef = useFocusCancelWhenLocked(saveBlocked);
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="submit"
        disabled={saveBlocked}
        className="min-h-[var(--touch-target-min)] rounded-[var(--radius-sm)] bg-[var(--color-primary)] px-3 text-sm font-semibold text-[var(--color-primary-foreground)] hover:bg-[var(--color-brand-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] disabled:opacity-50"
      >
        {tc("actions.save")}
      </button>
      {onSaveAndAddAnother ? (
        <button
          type="button"
          onClick={onSaveAndAddAnother}
          disabled={saveBlocked}
          className="min-h-[var(--touch-target-min)] rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-transparent px-3 text-sm font-semibold text-[var(--color-foreground)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] disabled:opacity-50"
        >
          {t("sh.sa")}
        </button>
      ) : null}
      <button
        ref={cancelRef}
        type="button"
        onClick={onCancel}
        className="min-h-[var(--touch-target-min)] rounded-[var(--radius-sm)] px-3 text-sm text-[var(--color-foreground)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
      >
        {tc("actions.cancel")}
      </button>
    </div>
  );
}

type ItemInlineEditorProps = Omit<ItemEditDialogProps, "open" | "onDelete"> & {
  readonly requestCloseRef?: RefObject<(() => void) | null> | undefined;
  readonly focusNextStep?: boolean | undefined;
  readonly draftStore?: ItemEditDraftStore | undefined;
  readonly saveDisabled?: boolean | undefined;
  readonly showNextStep?: boolean | undefined;
  readonly showPriority?: boolean | undefined;
  readonly confirmationOnly?: boolean | undefined;
  readonly onWeekChange?: ((week: "current" | "next") => void) | undefined;
  readonly weekChangeDisabled?: boolean | undefined;
  readonly discardBaseline?: ItemEditDiscardBaseline | undefined;
  readonly hideNextStatus?: boolean | undefined;
};

function inlineEditHint(
  confirmationOnly: boolean,
  hasAddAnother: boolean,
  t: AppTranslator<"leadOverview">,
): string {
  if (confirmationOnly) return t("ii.hn");
  if (hasAddAnother) return t("ii.ha");
  return t("ii.hs");
}

function InlineEditHint({
  confirmationOnly,
  hasAddAnother,
}: {
  readonly confirmationOnly: boolean;
  readonly hasAddAnother: boolean;
}) {
  const t = useTranslations("leadOverview");
  return (
    <p
      className={`text-compact text-[var(--color-muted-foreground)] ${confirmationOnly ? "" : "hidden [@media(hover:hover)_and_(pointer:fine)]:block"}`}
    >
      {inlineEditHint(confirmationOnly, hasAddAnother, t)}
    </p>
  );
}

function useFocusNextStep(focusNextStep: boolean, week: "current" | "next") {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (focusNextStep && week === "current") ref.current?.focus();
  }, [focusNextStep, week]);
  return ref;
}

type DialogForm = Omit<ReturnType<typeof useItemEditDialog>, "dialogSurfaceRef" | "discardDialog">;

interface InlineFormViewProps {
  readonly form: DialogForm;
  readonly week: "current" | "next";
  readonly products: ItemEditDialogProps["products"];
  readonly activities: readonly ParentActivityOption[];
  readonly showNextStep: boolean;
  readonly hideNextStatus: boolean;
  readonly showPriority: boolean;
  readonly confirmationOnly: boolean;
  readonly saveDisabled: boolean;
  readonly onWeekChange?: ((week: "current" | "next") => void) | undefined;
  readonly weekChangeDisabled?: boolean | undefined;
  readonly nextStepTextareaRef: ReturnType<typeof useFocusNextStep>;
}

function InlineFormView({
  form,
  week,
  products,
  activities,
  showNextStep,
  hideNextStatus,
  showPriority,
  confirmationOnly,
  saveDisabled,
  onWeekChange,
  weekChangeDisabled,
  nextStepTextareaRef,
}: InlineFormViewProps) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const weekLabel = overviewWeekLabel(week, tc);
  return (
    <form
      aria-label={t("ii.uf", { week: weekLabel, name: form.parentName })}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSave();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          form.requestClose();
        } else form.handleKeyDown(event);
      }}
      className="min-w-0 space-y-3"
    >
      <p className="break-words text-xs font-semibold text-[var(--color-muted-foreground)]">
        {form.parentName} · {weekLabel}
      </p>
      <fieldset disabled={confirmationOnly} className="min-w-0 space-y-3 border-0 p-0">
        <ActiveWeekFieldset
          week={week}
          onWeekChange={onWeekChange}
          disabled={weekChangeDisabled ?? false}
        />
        <InlineEditPrimaryFields
          form={form}
          week={week}
          showNextStep={showNextStep}
          showStatus={week === "current" || !hideNextStatus}
          nextStepTextareaRef={nextStepTextareaRef}
        />
      </fieldset>
      <InlineEditDetails
        form={form}
        products={products}
        activities={activities}
        showPriority={showPriority}
        disabled={confirmationOnly}
      />
      <InlineEditActions
        saveBlocked={form.isDeadEnd || saveDisabled}
        onCancel={form.requestClose}
        onSaveAndAddAnother={form.handleSaveAndAddAnother}
      />
      <InlineEditHint
        confirmationOnly={confirmationOnly}
        hasAddAnother={form.handleSaveAndAddAnother !== undefined}
      />
    </form>
  );
}

export function ItemInlineEditor({
  focusNextStep = false,
  saveDisabled = false,
  showNextStep = true,
  showPriority = true,
  confirmationOnly = false,
  onWeekChange,
  requestCloseRef,
  hideNextStatus = false,
  ...props
}: ItemInlineEditorProps): JSX.Element {
  const nextStepTextareaRef = useFocusNextStep(focusNextStep, props.week);
  const activities = props.activities ?? EMPTY_ACTIVITIES;
  const { dialogSurfaceRef, discardDialog, ...dialogForm } = useItemEditDialog({
    ...props,
    activities,
    presentation: "inline",
    onSave: (item) => {
      if (!saveDisabled) props.onSave(item);
    },
    onSaveAndAddAnother: props.onSaveAndAddAnother
      ? (item) => {
          if (!saveDisabled && props.onSaveAndAddAnother) {
            props.onSaveAndAddAnother(item);
          }
        }
      : undefined,
  });
  useLayoutEffect(() => {
    if (!requestCloseRef) return;
    requestCloseRef.current = dialogForm.requestClose;
    return () => {
      requestCloseRef.current = null;
    };
  }, [requestCloseRef, dialogForm.requestClose]);
  return (
    <div ref={dialogSurfaceRef} className="min-w-0">
      <InlineFormView
        form={dialogForm}
        week={props.week}
        products={props.products}
        activities={activities}
        showNextStep={showNextStep}
        hideNextStatus={hideNextStatus}
        showPriority={showPriority}
        confirmationOnly={confirmationOnly}
        saveDisabled={saveDisabled}
        onWeekChange={onWeekChange}
        weekChangeDisabled={props.weekChangeDisabled}
        nextStepTextareaRef={nextStepTextareaRef}
      />
      {discardDialog}
    </div>
  );
}
