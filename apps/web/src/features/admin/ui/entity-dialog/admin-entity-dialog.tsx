"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@weeklyreport/ui/components/ui/dialog";
import { createContext, type JSX, type ReactNode, useContext, useState } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";
import { Form } from "../../../../shared/ui/forms/form/form";
import { WholeWords } from "../../../../shared/ui/layout/whole-words";
import {
  type AdminFieldRefusalField,
  adminRefusedField,
} from "../../model/mutation-reasons/admin-field-refusal";
import { useAdminFormGuard } from "./use-admin-form-guard";
import { type LatestSelection, useLatestSelection } from "./use-latest-selection";

interface AdminFieldError {
  readonly field: AdminFieldRefusalField;
  readonly message: string;
}

const AdminFieldErrorContext = createContext<AdminFieldError | undefined>(undefined);

/** Error of a known server refusal for one field, when the dialog holds one. */
export function useAdminFieldError(field: AdminFieldRefusalField): string | undefined {
  const fieldError = useContext(AdminFieldErrorContext);
  return fieldError?.field === field ? fieldError.message : undefined;
}

interface AdminEntityDialogProps {
  readonly title: string;
  readonly saveLabel: string;
  readonly shortLabel?: string | undefined;
  readonly saveBlocked?: boolean | undefined;
  readonly fieldsLabel?: string | undefined;
  /** Current values; once they differ from the opened ones, every way out asks first. */
  readonly form: object;
  readonly canSave: boolean;
  readonly isSaving: boolean;
  /** Why the server refused the last save; stays until the next attempt. */
  readonly failure?: string | undefined;
  /** True while the last save failed because another administrator changed the row. */
  readonly recordChanged?: boolean | undefined;
  /** Loads the fresh server row into the form; rejects when that read fails. */
  readonly onShowLatest?: (() => Promise<void> | void) | undefined;
  readonly onSave: () => void;
  readonly onClose: () => void;
  /** Fields of the form; they show what is missing only after a save attempt. */
  readonly children: (showErrors: boolean) => ReactNode;
}

interface ConflictBannerProps {
  readonly loading: boolean;
  readonly failure: string | undefined;
  readonly onShowLatest: () => void;
  readonly onCancel: () => void;
}

function ConflictBanner({
  loading,
  failure,
  onShowLatest,
  onCancel,
}: ConflictBannerProps): JSX.Element {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  return (
    <div
      role="alert"
      className="mb-4 space-y-3 rounded-[var(--radius-sm)] border border-[var(--color-status-at-risk-border)] bg-[var(--color-status-at-risk-bg)] p-3 text-[var(--color-status-at-risk-fg)]"
    >
      <p className="text-sm font-medium">{t("shell.recordChanged")}</p>
      {failure ? <p className="text-compact">{failure}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" busy={loading} onClick={onShowLatest}>
          {t("shell.showLatest")}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={loading}>
          {common("actions.cancel")}
        </Button>
      </div>
    </div>
  );
}

function fieldErrorOf(failure: string | undefined, locale: AppLocale): AdminFieldError | undefined {
  const field = adminRefusedField(failure, locale);
  return field && failure ? { field, message: failure } : undefined;
}

interface SubmitInput {
  readonly canSave: boolean;
  readonly isSaving: boolean;
  readonly failure?: string | undefined;
  readonly recordChanged: boolean;
  readonly onSave: () => void;
}

interface AdminEntityFormProps {
  readonly saveLabel: string;
  readonly shortLabel?: string | undefined;
  readonly saveBlocked?: boolean | undefined;
  readonly fieldsLabel?: string | undefined;
  readonly canSave: boolean;
  readonly isSaving: boolean;
  readonly failure?: string | undefined;
  readonly recordChanged: boolean;
  readonly latest: LatestSelection;
  readonly onRequestClose: () => void;
  readonly onSave: () => void;
  readonly children: (showErrors: boolean) => ReactNode;
}

function useAdminSubmit({ canSave, isSaving, failure, recordChanged, onSave }: SubmitInput) {
  const locale = useAppLocale();
  const [showErrors, setShowErrors] = useState(false);
  // The mutation outlives this window, so an old refusal must not greet a new form.
  const [sent, setSent] = useState(false);
  const fieldError = sent && !recordChanged ? fieldErrorOf(failure, locale) : undefined;
  return {
    showErrors,
    fieldError,
    footerFailure: sent && !fieldError ? failure : undefined,
    submit: () => {
      setShowErrors(!canSave);
      if (!canSave || isSaving) return;
      setSent(true);
      onSave();
    },
  };
}

interface AdminEntityFooterProps {
  readonly failure: string | undefined;
  readonly saveLabel: string;
  readonly shortLabel?: string | undefined;
  readonly saveBlocked?: boolean | undefined;
  readonly isSaving: boolean;
  readonly onRequestClose: () => void;
}

function AdminSaveButton({ saveLabel, shortLabel, saveBlocked, isSaving }: AdminEntityFooterProps) {
  const t = useTranslations("adminCore");
  return (
    <Button
      type="submit"
      disabled={saveBlocked}
      aria-label={shortLabel && !isSaving ? saveLabel : undefined}
      busy={isSaving}
      pendingLabel={t("shell.saving")}
      data-interaction-effect="mutation-required"
    >
      {shortLabel ? (
        <>
          <span className="sm:hidden">{shortLabel}</span>
          <span className="hidden sm:inline">{saveLabel}</span>
        </>
      ) : (
        saveLabel
      )}
    </Button>
  );
}

function AdminEntityFooter(props: AdminEntityFooterProps) {
  const { failure, isSaving, onRequestClose } = props;
  const common = useTranslations("common");
  return (
    <DialogFooter>
      {failure ? (
        <p role="alert" className="w-full text-sm text-destructive">
          {failure}
        </p>
      ) : null}
      <Button type="button" variant="outline" onClick={onRequestClose} disabled={isSaving}>
        {common("actions.cancel")}
      </Button>
      <AdminSaveButton {...props} />
    </DialogFooter>
  );
}

function LatestConflict({
  latest,
  onCancel,
}: {
  readonly latest: LatestSelection;
  readonly onCancel: () => void;
}) {
  return (
    <ConflictBanner
      loading={latest.loading}
      failure={latest.failure}
      onShowLatest={latest.choose}
      onCancel={onCancel}
    />
  );
}

function AdminEntityForm(props: AdminEntityFormProps): JSX.Element {
  const { isSaving, recordChanged, onRequestClose } = props;
  const { showErrors, fieldError, footerFailure, submit } = useAdminSubmit(props);
  return (
    <Form className="contents" onSubmit={submit}>
      <DialogBody>
        {recordChanged ? <LatestConflict latest={props.latest} onCancel={onRequestClose} /> : null}
        <fieldset disabled={isSaving} aria-label={props.fieldsLabel} className="min-w-0 space-y-4">
          <AdminFieldErrorContext value={fieldError}>
            {props.children(showErrors)}
          </AdminFieldErrorContext>
        </fieldset>
      </DialogBody>
      {recordChanged ? null : (
        <AdminEntityFooter
          failure={footerFailure}
          saveLabel={props.saveLabel}
          shortLabel={props.shortLabel}
          saveBlocked={props.saveBlocked}
          isSaving={isSaving}
          onRequestClose={onRequestClose}
        />
      )}
    </Form>
  );
}

function ShowLatestConfirmation({ latest }: { readonly latest: LatestSelection }) {
  const t = useTranslations("adminCore");
  return (
    <ConfirmationDialog
      open={latest.asking}
      title={t("shell.showLatestConfirmTitle")}
      description={t("shell.showLatestConfirmDescription")}
      confirmLabel={t("shell.showLatest")}
      cancelLabel={t("shell.keepEditing")}
      isPending={latest.loading}
      onConfirm={latest.confirm}
      onClose={latest.cancel}
    />
  );
}

type EntityWindowProps = Omit<AdminEntityFormProps, "onRequestClose"> & {
  readonly title: string;
  readonly requestClose: () => void;
};

function AdminEntityWindow({ title, requestClose, ...formProps }: EntityWindowProps) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) requestClose();
      }}
    >
      <DialogContent
        size="sm"
        pending={formProps.isSaving}
        overlayTestId="crud-sheet"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle>
            <WholeWords text={title} />
          </DialogTitle>
        </DialogHeader>
        <AdminEntityForm {...formProps} onRequestClose={requestClose} />
      </DialogContent>
    </Dialog>
  );
}

/** Shared window of the admin catalogue: one form with Cancel and Save. */
export function AdminEntityDialog({
  form,
  recordChanged = false,
  onShowLatest,
  onClose,
  ...shown
}: AdminEntityDialogProps): JSX.Element {
  const { isSaving } = shown;
  const { requestClose, discardDialog, isDirty } = useAdminFormGuard({ form, isSaving, onClose });
  const latest = useLatestSelection(isDirty, onShowLatest);

  return (
    <>
      <AdminEntityWindow
        {...shown}
        recordChanged={recordChanged}
        latest={latest}
        requestClose={requestClose}
      />
      {discardDialog}
      <ShowLatestConfirmation latest={latest} />
    </>
  );
}

/** Text for a required field that is still empty after a save attempt. */
export function useMissingValue(showErrors: boolean): (value: string | null) => string | undefined {
  const t = useTranslations("common");
  return (value) => (showErrors && !value?.trim() ? t("requiredField") : undefined);
}
