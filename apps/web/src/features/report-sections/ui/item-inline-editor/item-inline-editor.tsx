"use client";

import {
  type JSX,
  type KeyboardEvent,
  type RefObject,
  type SyntheticEvent,
  useContext,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";

import { useTranslations } from "../../../../i18n/provider";
import { usePhone } from "../../../../shared/hooks/viewport/use-phone";
import { FormKeysContext } from "../../../../shared/lib/keyboard/form-keys";
import type { ParentActivityOption } from "../../model/lead-submit-readiness/record-parent";
import { ItemPriorityField } from "../item-card-status-icons/item-edit-dialog-fields";
import type { ItemEditDialogProps } from "../item-edit-dialog/item-edit-dialog";
import type { ItemEditDraftStore } from "../item-edit-dialog/item-edit-draft-store";
import {
  InlineEditDetails,
  InlineEditPrimaryFields,
} from "../item-edit-dialog/item-inline-editor-subfields";
import { RecordHeaderActions } from "../overview-record-context/overview-record-context";
import { PhoneRecordForm } from "../phone/phone-record-form";
import { useItemEditDialog } from "../status-overview/use-item-edit-dialog";
import type { ItemEditDiscardBaseline } from "../status-overview/use-item-edit-form-state";
import { InlineEditActions, InlineEditHint, overviewWeekLabel } from "./inline-edit-controls";

const EMPTY_ACTIVITIES: readonly ParentActivityOption[] = [];

type ItemInlineEditorProps = Omit<ItemEditDialogProps, "open" | "onDelete"> & {
  readonly requestCloseRef?: RefObject<(() => void) | null> | undefined;
  readonly focusNextStep?: boolean | undefined;
  readonly draftStore?: ItemEditDraftStore | undefined;
  readonly saveDisabled?: boolean | undefined;
  readonly showNextStep?: boolean | undefined;
  readonly confirmationOnly?: boolean | undefined;
  readonly discardBaseline?: ItemEditDiscardBaseline | undefined;
  readonly hideNextStatus?: boolean | undefined;
};

function useFocusNextStep(focusNextStep: boolean, week: "current" | "next") {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (focusNextStep && week === "current") ref.current?.focus();
  }, [focusNextStep, week]);
  return ref;
}

type DialogForm = Omit<
  ReturnType<typeof useItemEditDialog>,
  "dialogSurfaceRef" | "discardDialog" | "unloadGuardDialog"
>;

interface InlineFormViewProps {
  readonly form: DialogForm;
  readonly week: "current" | "next";
  readonly products: ItemEditDialogProps["products"];
  readonly activities: readonly ParentActivityOption[];
  readonly showNextStep: boolean;
  readonly hideNextStatus: boolean;
  readonly confirmationOnly: boolean;
  readonly saveDisabled: boolean;
  readonly focusNextStep: boolean;
  readonly nextStepTextareaRef: ReturnType<typeof useFocusNextStep>;
}

function InlineFormFields({ form, week, ...view }: InlineFormViewProps) {
  return (
    <fieldset disabled={view.confirmationOnly} className="grid min-w-0 grid-cols-1 gap-4">
      <InlineEditPrimaryFields
        form={form}
        week={week}
        showNextStep={view.showNextStep}
        showStatus={week === "current" || !view.hideNextStatus}
        nextStepTextareaRef={view.nextStepTextareaRef}
      />
      <InlineEditDetails form={form} products={view.products} activities={view.activities} />
    </fieldset>
  );
}

function submitInlineForm(event: SyntheticEvent, form: DialogForm): void {
  event.preventDefault();
  form.handleSave();
}

function handleInlineKey(event: KeyboardEvent, form: DialogForm): void {
  if (event.key !== "Escape") {
    form.handleKeyDown(event);
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  form.requestClose();
}

function InlineFormFooter({
  form,
  confirmationOnly,
  saveDisabled,
}: Pick<InlineFormViewProps, "form" | "confirmationOnly" | "saveDisabled">) {
  return (
    <>
      <InlineEditHint
        confirmationOnly={confirmationOnly}
        hasAddAnother={form.handleSaveAndAddAnother !== undefined}
      />
      <InlineEditActions
        saveBlocked={form.isDeadEnd || saveDisabled}
        onCancel={form.requestClose}
      />
    </>
  );
}

function InlineFormHeading({
  name,
  children,
}: {
  readonly name: string;
  readonly children: JSX.Element;
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <p className="min-w-0 flex-[1_1_8rem] text-sm font-semibold wrap-anywhere">{name}</p>
      {children}
    </div>
  );
}

function InlineFormBody(props: InlineFormViewProps) {
  const phone = usePhone();
  const actions = useContext(RecordHeaderActions);
  const tools = (
    <>
      <fieldset disabled={props.confirmationOnly} className="min-w-0">
        <ItemPriorityField {...props.form} />
      </fieldset>
      {actions}
    </>
  );
  if (phone)
    return (
      <RecordHeaderActions value={tools}>
        <PhoneRecordForm
          {...props}
          showStatus={props.week === "current" || !props.hideNextStatus}
        />
      </RecordHeaderActions>
    );
  return (
    <>
      <InlineFormHeading name={props.form.parentName}>{tools}</InlineFormHeading>
      <InlineFormFields {...props} />
      <InlineFormFooter {...props} />
    </>
  );
}

function InlineFormView(props: InlineFormViewProps) {
  const { form, week } = props;
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const weekLabel = overviewWeekLabel(week, tc);
  return (
    <form
      aria-label={t("ii.uf", { week: weekLabel, name: form.parentName })}
      noValidate
      onSubmit={(event) => {
        submitInlineForm(event, form);
      }}
      className="lead-record-form @container min-w-0 space-y-4"
    >
      <FormKeysContext
        value={(event) => {
          handleInlineKey(event, form);
        }}
      >
        <InlineFormBody {...props} />
      </FormKeysContext>
    </form>
  );
}

type InlineDialogSource = Omit<ItemEditDialogProps, "open" | "onDelete"> &
  Pick<ItemInlineEditorProps, "draftStore" | "discardBaseline">;

// A save that is disabled meanwhile must not reach the owner.
function useInlineItemDialog(
  props: InlineDialogSource & { readonly activities: readonly ParentActivityOption[] },
  {
    saveDisabled,
    requestCloseRef,
  }: { saveDisabled: boolean; requestCloseRef: ItemInlineEditorProps["requestCloseRef"] },
) {
  const dialog = useItemEditDialog({
    ...props,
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
  useImperativeHandle(requestCloseRef, () => dialog.requestClose, [dialog.requestClose]);
  return dialog;
}

export function ItemInlineEditor({
  focusNextStep = false,
  saveDisabled = false,
  showNextStep = true,
  confirmationOnly = false,
  requestCloseRef,
  hideNextStatus = false,
  ...props
}: ItemInlineEditorProps): JSX.Element {
  const nextStepTextareaRef = useFocusNextStep(focusNextStep, props.week);
  const activities = props.activities ?? EMPTY_ACTIVITIES;
  const flags = { showNextStep, confirmationOnly, hideNextStatus, saveDisabled };
  const { dialogSurfaceRef, discardDialog, unloadGuardDialog, ...form } = useInlineItemDialog(
    { ...props, activities },
    { saveDisabled, requestCloseRef },
  );
  const view = { ...flags, activities, form, focusNextStep, nextStepTextareaRef };
  return (
    <div ref={dialogSurfaceRef} className="min-w-0">
      <InlineFormView {...props} {...view} />
      {discardDialog}
      {unloadGuardDialog}
    </div>
  );
}
